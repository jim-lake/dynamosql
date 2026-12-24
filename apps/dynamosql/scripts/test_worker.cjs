const fs = require('node:fs');
const path = require('node:path');
const util = require('node:util');

process.env.FORCE_COLOR = '0';
process.env.NO_COLOR = '1';
process.env.TEST_POOL_WORKER = '1';

const Mocha = require('mocha');

const baseEnv = { ...process.env };
const buildDir = baseEnv.TEST_BUILD_DIR;
const testDir = path.join(buildDir, 'test');
let currentErrors = null;

process.on('uncaughtException', (err) => {
  recordError('uncaughtException', err);
});
process.on('unhandledRejection', (err) => {
  recordError('unhandledRejection', err);
});
process.on('disconnect', () => {
  process.exit(0);
});
process.on('message', (message) => {
  if (message.type === 'run') {
    runJob(message.job)
      .catch((err) => ({
        passing: 0,
        failing: 0,
        pending: 0,
        error: err?.stack ?? String(err),
      }))
      .then((outcome) => {
        process.send({ type: 'result', outcome });
      });
  }
});

function recordError(origin, err) {
  const text = `${origin}: ${err?.stack ?? err}`;
  if (currentErrors === null) {
    console.error(text);
  } else {
    currentErrors.push(text);
  }
}

function restoreEnv() {
  for (const key of Object.keys(process.env)) {
    if (!(key in baseEnv)) {
      delete process.env[key];
    }
  }
  Object.assign(process.env, baseEnv);
}

function purgeTestModules() {
  const prefix = testDir + path.sep;
  for (const key of Object.keys(require.cache)) {
    if (key.startsWith(prefix)) {
      delete require.cache[key];
    }
  }
}

function expandSpec(spec) {
  const target = spec.endsWith('.ts') ? `${spec.slice(0, -3)}.js` : spec;
  const matches = fs.globSync(target, { cwd: buildDir }).sort();
  if (matches.length === 0) {
    throw new Error(`no spec file matches ${spec}`);
  }
  return matches.map((match) => path.join(buildDir, match));
}

function redirectConsole(fd) {
  const saved = {
    log: console.log,
    info: console.info,
    debug: console.debug,
    warn: console.warn,
    error: console.error,
    baseLog: Mocha.reporters.Base.consoleLog,
  };
  const write = (...args) => {
    fs.writeSync(fd, `${util.format(...args)}\n`);
  };
  console.log = write;
  console.info = write;
  console.debug = write;
  console.warn = write;
  console.error = write;
  Mocha.reporters.Base.consoleLog = write;
  return saved;
}

function restoreConsole(saved) {
  console.log = saved.log;
  console.info = saved.info;
  console.debug = saved.debug;
  console.warn = saved.warn;
  console.error = saved.error;
  Mocha.reporters.Base.consoleLog = saved.baseLog;
}

function splitTests(suite, counter, shardCount, shardIndex, sqlSuites) {
  if (!sqlSuites.has(suite)) {
    suite.tests = suite.tests.filter(
      () => counter.position++ % shardCount === shardIndex
    );
  }
  suite.suites.forEach((child) => {
    splitTests(child, counter, shardCount, shardIndex, sqlSuites);
  });
}

async function shardBeforeAll() {
  this.timeout(120000);
  const shardCount = parseInt(process.env.TEST_SHARD_COUNT ?? '1');
  const shardIndex = parseInt(process.env.TEST_SHARD_INDEX ?? '0');
  const root = this.test?.parent;
  if (shardCount > 1 && root) {
    const { g_sqlSuites } = require(path.join(testDir, 'test_sql_helper.js'));
    splitTests(root, { position: 0 }, shardCount, shardIndex, g_sqlSuites);
  }
  if (process.env.TEST_MVCC_BOOTSTRAP) {
    const { testNamespace } = require(path.join(testDir, 'test_namespace.js'));
    const DynamoSQL = require(path.join(buildDir, 'src', 'callbacks.js'));
    const { createDynamoDB } = require(
      path.join(buildDir, 'src', 'lib', 'dynamodb', 'index.js')
    );
    const { bootstrap } = require(
      path.join(buildDir, 'src', 'lib', 'engine', 'mvcc', 'storage.js')
    );
    const namespace = testNamespace();
    const session = DynamoSQL.createConnection({ namespace });
    try {
      await bootstrap({
        dynamodb: createDynamoDB({ namespace, region: process.env.AWS_REGION }),
        session,
        signal: new AbortController().signal,
      });
    } finally {
      session.destroy();
    }
  }
}

async function runJob(job) {
  restoreEnv();
  for (const [key, value] of job.env) {
    process.env[key] = value;
  }
  currentErrors = [];
  const fd = fs.openSync(job.logPath, 'w');
  const saved = redirectConsole(fd);
  let outcome;
  try {
    purgeTestModules();
    const mocha = new Mocha({
      timeout: parseInt(process.env.TEST_TIMEOUT ?? '15000'),
    });
    if (job.grep !== undefined) {
      mocha.grep(job.grep);
    }
    if (job.shard) {
      mocha.rootHooks({ beforeAll: shardBeforeAll });
    }
    job.specs.flatMap(expandSpec).forEach((file) => {
      mocha.addFile(file);
    });
    let runner;
    await new Promise((resolve) => {
      runner = mocha.run(resolve);
    });
    outcome = {
      passing: runner.stats.passes,
      failing: runner.stats.failures,
      pending: runner.stats.pending,
    };
  } catch (err) {
    outcome = {
      passing: 0,
      failing: 0,
      pending: 0,
      error: err?.stack ?? String(err),
    };
  } finally {
    restoreConsole(saved);
    fs.closeSync(fd);
  }
  if (currentErrors.length > 0) {
    outcome.error = [outcome.error, ...currentErrors]
      .filter(Boolean)
      .join('\n');
  }
  currentErrors = null;
  return outcome;
}
