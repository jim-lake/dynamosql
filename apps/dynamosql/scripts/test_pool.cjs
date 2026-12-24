const fs = require('node:fs');
const path = require('node:path');
const { fork } = require('node:child_process');

const WORKER_PATH = path.join(__dirname, 'test_worker.cjs');
const label = process.env.TEST_RUN_SLOW === '1' ? 'slow' : 'test';
const stamp = new Date()
  .toISOString()
  .replace(/[-:]/g, '')
  .replace('T', '-')
  .slice(0, 15);

const args = process.argv.slice(2);
const jobFile = args[0];
const workerCount = Math.max(1, Math.round(Number(args[1])));
const extra = args.slice(2);
if (extra.length !== 0 && (extra.length !== 2 || extra[0] !== '--grep')) {
  console.error('usage: test_pool.cjs <jobs.tsv> <workers> [--grep <pattern>]');
  process.exit(2);
}
const grep = extra[1];
const outDir = path.dirname(jobFile);

function parseAssignment(pair) {
  const eq = pair.indexOf('=');
  return [pair.slice(0, eq), pair.slice(eq + 1)];
}

function parseJob(line) {
  const [name, deps, envs, hook, specs] = line.split('\t');
  return {
    name,
    deps: deps === '-' || deps === '' ? [] : deps.split(','),
    env: envs === '-' ? [] : envs.split(' ').map(parseAssignment),
    shard: hook === 'shard',
    specs: specs.split(' '),
    logPath: `/tmp/dynamosql-test-${name}-${stamp}-${process.pid}.txt`,
    state: 'waiting',
  };
}

const jobs = fs
  .readFileSync(jobFile, 'utf8')
  .split('\n')
  .filter((line) => line.length > 0)
  .map(parseJob);

const jobNames = new Set(jobs.map((job) => job.name));
for (const job of jobs) {
  for (const dep of job.deps) {
    if (!jobNames.has(dep)) {
      console.error(`job ${job.name} depends on unknown job ${dep}`);
      process.exit(2);
    }
  }
}

const finished = new Set();
const workers = [];
const maxRestarts = jobs.length + workerCount;
let restarts = 0;
let shuttingDown = false;
let anyFailed = false;

function finishJob(job, outcome) {
  job.state = 'done';
  finished.add(job.name);
  let result = outcome;
  if (outcome.error !== undefined) {
    fs.appendFileSync(job.logPath, `\n${outcome.error}\n`);
    result = { passing: 0, failing: 1, pending: 0 };
  }
  const failed = result.failing > 0;
  if (failed) {
    anyFailed = true;
  }
  const total = result.passing + result.failing;
  const summary = failed
    ? `FAIL ${result.failing}/${total}, SKIP: ${result.pending}`
    : `SUCCESS ${result.passing}, SKIP: ${result.pending}`;
  fs.writeFileSync(
    path.join(outDir, `${job.name}.out`),
    `${job.logPath}\n${summary}\n`
  );
}

function startJob(worker, job) {
  job.state = 'running';
  worker.current = job;
  worker.child.send({
    type: 'run',
    job: {
      name: job.name,
      logPath: job.logPath,
      env: job.env,
      shard: job.shard,
      specs: job.specs,
      grep,
    },
  });
}

function nextReadyJob() {
  return jobs.find(
    (job) =>
      job.state === 'waiting' && job.deps.every((dep) => finished.has(dep))
  );
}

function dispatch() {
  for (const worker of workers) {
    if (worker.current !== null) {
      continue;
    }
    const job = nextReadyJob();
    if (job === undefined) {
      break;
    }
    startJob(worker, job);
  }
  if (finished.size === jobs.length) {
    shutdown();
  }
}

function shutdown() {
  if (shuttingDown) {
    return;
  }
  shuttingDown = true;
  for (const worker of workers) {
    worker.child.disconnect();
  }
  process.exitCode = anyFailed ? 1 : 0;
}

function startWorker() {
  const child = fork(WORKER_PATH, [], {
    execArgv: ['--env-file-if-exists=.env'],
    stdio: ['ignore', 'inherit', 'inherit', 'ipc'],
  });
  const worker = { child, current: null, retired: false };
  workers.push(worker);
  child.on('message', (message) => {
    onMessage(worker, message);
  });
  child.on('exit', (code, signal) => {
    retire(worker, `test worker exited (code ${code}, signal ${signal})`);
  });
  child.on('error', (err) => {
    retire(worker, `test worker error: ${err.message}`);
  });
}

function onMessage(worker, message) {
  if (message.type !== 'result') {
    return;
  }
  const job = worker.current;
  worker.current = null;
  finishJob(job, message.outcome);
  dispatch();
}

function retire(worker, reason) {
  if (worker.retired) {
    return;
  }
  worker.retired = true;
  workers.splice(workers.indexOf(worker), 1);
  if (shuttingDown) {
    return;
  }
  if (worker.current !== null) {
    finishJob(worker.current, { error: `${reason} during job` });
    worker.current = null;
  }
  replaceWorker(reason);
  dispatch();
}

function replaceWorker(reason) {
  const waiting = jobs.filter((job) => job.state === 'waiting');
  if (waiting.length === 0 || workers.length >= workerCount) {
    return;
  }
  if (restarts < maxRestarts) {
    restarts++;
    startWorker();
    return;
  }
  if (workers.length === 0) {
    for (const job of waiting) {
      finishJob(job, { error: `${reason}; worker restart limit reached` });
    }
  }
}

for (let i = 0; i < Math.min(workerCount, jobs.length); i++) {
  startWorker();
}
dispatch();
