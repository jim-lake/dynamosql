import fs from 'node:fs';
import path from 'node:path';

const dir = process.argv[2];
if (!dir) {
  console.error('usage: node scripts/profile_summary.mjs <profile-dir>');
  process.exit(1);
}

const CATEGORIES = [
  'node-sql-parser',
  'dynamodb / AWS SDK',
  'mysql2',
  'garbage collection / idle',
  'dynamosql src',
  'node internals',
  'other',
];
const GC_IDLE = new Set(['(garbage collector)', '(program)', '(idle)']);

const ms = (us) => (us / 1000).toFixed(1);
const pct = (us, total) =>
  (total === 0 ? '0.0' : ((100 * us) / total).toFixed(1)) + '%';

function categoryOf(callFrame) {
  const fn = callFrame.functionName;
  const url = callFrame.url || '';
  if (GC_IDLE.has(fn)) return 'garbage collection / idle';
  if (url.includes('node-sql-parser')) return 'node-sql-parser';
  if (
    url.includes('@aws-sdk') ||
    url.includes('smithy') ||
    url.includes('node_modules/@smithy')
  ) {
    return 'dynamodb / AWS SDK';
  }
  if (url.includes('node_modules/mysql2')) return 'mysql2';
  if (url.includes('/apps/dynamosql/src/') || url.includes('/.build/'))
    return 'dynamosql src';
  if (url === '' || url.startsWith('node:')) return 'node internals';
  return 'other';
}

function isParserEntry(callFrame) {
  const url = callFrame.url || '';
  const fn = callFrame.functionName || '';
  return (
    url.includes('node-sql-parser') &&
    (fn.includes('astify') || fn.includes('parse'))
  );
}

function keyOf(callFrame) {
  return `${callFrame.functionName}\t${callFrame.url}\t${callFrame.lineNumber}`;
}

const files = fs
  .readdirSync(dir)
  .filter((f) => f.endsWith('.cpuprofile'))
  .sort();

const globalCat = Object.fromEntries(CATEGORIES.map((c) => [c, 0]));
const globalOther = new Map();
const globalGc = new Map();
const globalSelf = new Map();
const globalIncl = new Map();
const keyFrame = new Map();
const parserUrls = new Set();
const perProfile = [];
let totalUs = 0;
let rawDeltaSumUs = 0;
let wallUs = 0;
let boundaryUs = 0;
let totalSamples = 0;

for (const file of files) {
  const p = JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8'));
  if (p.samples.length !== p.timeDeltas.length) {
    throw new Error(`${file}: samples and timeDeltas lengths differ`);
  }
  const byId = new Map(p.nodes.map((n) => [n.id, n]));
  const parent = new Map();
  for (const n of p.nodes) {
    for (const c of n.children ?? []) parent.set(c, n.id);
    const url = n.callFrame.url || '';
    if (url.includes('sql-parser') || url.includes('sql_parser'))
      parserUrls.add(url);
    keyFrame.set(keyOf(n.callFrame), n.callFrame);
  }

  const selfUs = new Map();
  const sampleCount = new Map();
  const last = p.timeDeltas.length - 1;
  for (let i = 0; i < p.samples.length; i++) {
    const id = p.samples[i];
    const dur = i < last ? p.timeDeltas[i + 1] : p.timeDeltas[i];
    selfUs.set(id, (selfUs.get(id) ?? 0) + dur);
    sampleCount.set(id, (sampleCount.get(id) ?? 0) + 1);
  }

  const memo = new Map();
  function stackInfo(id) {
    if (memo.has(id)) return memo.get(id);
    const n = byId.get(id);
    const pid = parent.get(id);
    const up =
      pid === undefined ? { keys: new Set(), parser: false } : stackInfo(pid);
    const keys = new Set(up.keys);
    keys.add(keyOf(n.callFrame));
    const r = { keys, parser: up.parser || isParserEntry(n.callFrame) };
    memo.set(id, r);
    return r;
  }

  let total = 0;
  let parserUs = 0;
  let parserSamples = 0;
  for (const [id, us] of selfUs) {
    const n = byId.get(id);
    const cat = categoryOf(n.callFrame);
    const k = keyOf(n.callFrame);
    total += us;
    globalCat[cat] += us;
    if (cat === 'other')
      globalOther.set(
        n.callFrame.url,
        (globalOther.get(n.callFrame.url) ?? 0) + us
      );
    if (cat === 'garbage collection / idle')
      globalGc.set(
        n.callFrame.functionName,
        (globalGc.get(n.callFrame.functionName) ?? 0) + us
      );
    globalSelf.set(k, (globalSelf.get(k) ?? 0) + us);
    const inf = stackInfo(id);
    if (inf.parser) {
      parserUs += us;
      parserSamples += sampleCount.get(id);
    }
    for (const sk of inf.keys) {
      if (categoryOf(keyFrame.get(sk)) === 'dynamosql src') {
        globalIncl.set(sk, (globalIncl.get(sk) ?? 0) + us);
      }
    }
  }

  const rawSum = p.timeDeltas.reduce((a, b) => a + b, 0);
  const expected = rawSum - p.timeDeltas[0] + p.timeDeltas[last];
  if (expected !== total)
    throw new Error(`${file}: duration sum ${total} != expected ${expected}`);
  totalUs += total;
  rawDeltaSumUs += rawSum;
  wallUs += p.endTime - p.startTime;
  boundaryUs += p.timeDeltas[0] - p.timeDeltas[last];
  totalSamples += p.samples.length;
  perProfile.push({ file, total, parserUs, parserSamples });
}

console.log('A. Total CPU');
console.log(`profiles: ${files.length}`);
console.log(`samples: ${totalSamples}`);
console.log(`total CPU: ${ms(totalUs)} ms`);

console.log('\nB. Self time by category');
for (const c of CATEGORIES) {
  console.log(
    `${c.padEnd(28)} ${ms(globalCat[c]).padStart(12)} ms  ${pct(globalCat[c], totalUs).padStart(7)}`
  );
}
const catSum = Object.values(globalCat).reduce((a, b) => a + b, 0);
console.log(
  `${'sum of categories'.padEnd(28)} ${ms(catSum).padStart(12)} ms  ${pct(catSum, totalUs).padStart(7)}`
);
console.log('garbage collection / idle, split:');
for (const [fn, us] of [...globalGc.entries()].sort((a, b) => b[1] - a[1])) {
  console.log(
    `  ${fn.padEnd(26)} ${ms(us).padStart(12)} ms  ${pct(us, totalUs).padStart(7)}`
  );
}
console.log(
  `CPU excluding garbage collection / idle: ${ms(totalUs - globalCat['garbage collection / idle'])} ms`
);
console.log('other, top 10 urls by self time:');
for (const [u, us] of [...globalOther.entries()]
  .sort((a, b) => b[1] - a[1])
  .slice(0, 10)) {
  console.log(`  ${ms(us).padStart(12)} ms  ${u || '(none)'}`);
}

console.log('\nNode-sql-parser distinct urls:');
for (const u of [...parserUrls].sort()) console.log(`  ${u}`);

console.log(
  '\nC. Parser inclusive (samples with an astify/parse frame under node-sql-parser)'
);
const parserTotal = perProfile.reduce((a, r) => a + r.parserUs, 0);
const parserCount = perProfile.reduce((a, r) => a + r.parserSamples, 0);
console.log(
  `parser inclusive: ${ms(parserTotal)} ms  ${pct(parserTotal, totalUs)} of total CPU`
);
console.log(`distinct parser samples: ${parserCount}`);

const basename = (url) => (url ? path.basename(url) : '(none)');

console.log('\nD. Top 25 functions by self time');
const topSelf = [...globalSelf.entries()]
  .sort((a, b) => b[1] - a[1])
  .slice(0, 25);
for (const [k, us] of topSelf) {
  const f = keyFrame.get(k);
  console.log(
    `${ms(us).padStart(10)} ms ${pct(us, totalUs).padStart(7)}  ${f.functionName || '(anonymous)'}  ${basename(f.url)}:${f.lineNumber}`
  );
}

console.log('\nE. Top 15 dynamosql src functions by inclusive time');
const topIncl = [...globalIncl.entries()]
  .sort((a, b) => b[1] - a[1])
  .slice(0, 15);
for (const [k, us] of topIncl) {
  const f = keyFrame.get(k);
  console.log(
    `${ms(us).padStart(10)} ms ${pct(us, totalUs).padStart(7)}  ${f.functionName || '(anonymous)'}  ${basename(f.url)}:${f.lineNumber}`
  );
}

console.log('\nF. Per profile, sorted by parser inclusive ms');
perProfile.sort((a, b) => b.parserUs - a.parserUs);
for (const r of perProfile) {
  console.log(
    `${r.file}  total ${ms(r.total)} ms  parser ${ms(r.parserUs)} ms  ${pct(r.parserUs, r.total)}`
  );
}

console.log('\nVerification');
console.log(`A total (duration-based): ${ms(totalUs)} ms`);
console.log(
  `sum of B categories: ${ms(catSum)} ms (${catSum === totalUs ? 'matches' : 'MISMATCH'})`
);
console.log(`sum of timeDeltas (raw): ${ms(rawDeltaSumUs)} ms`);
console.log(
  `boundary adjustment (first delta minus last delta): ${ms(boundaryUs)} ms`
);
console.log(`sum of (endTime - startTime): ${ms(wallUs)} ms`);
console.log(
  `sum of per-profile parser ms (F): ${ms(perProfile.reduce((a, r) => a + r.parserUs, 0))} ms`
);
