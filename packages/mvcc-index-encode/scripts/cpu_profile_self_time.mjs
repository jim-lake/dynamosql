import { readFileSync } from 'node:fs';

const path = process.argv[2];
if (path === undefined) {
  throw new Error(
    'usage: node scripts/cpu_profile_self_time.mjs <file.cpuprofile> [topN]'
  );
}
const topN = Number(process.argv[3] ?? 25);
const profile = JSON.parse(readFileSync(path, 'utf8'));
const byId = new Map(profile.nodes.map((n) => [n.id, n]));
const dt = profile.timeDeltas;
const self = new Map();
for (let i = 0; i < profile.samples.length; i++) {
  const node = byId.get(profile.samples[i]);
  const cf = node.callFrame;
  const key = `${cf.functionName || '(anonymous)'} ${cf.url.split('/').slice(-2).join('/')}:${String(cf.lineNumber + 1)}`;
  self.set(key, (self.get(key) ?? 0) + (dt[i] ?? 0));
}
const total = [...self.values()].reduce((a, b) => a + b, 0);
const rows = [...self.entries()].sort((a, b) => b[1] - a[1]).slice(0, topN);
for (const [key, us] of rows) {
  console.log(
    `${((us / total) * 100).toFixed(1).padStart(5)}%  ${(us / 1000).toFixed(1).padStart(10)} ms  ${key}`
  );
}
