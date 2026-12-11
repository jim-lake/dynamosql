import { createHash, hash } from 'node:crypto';

const SIZES = [5, 9, 17, 33, 65, 129, 513, 1024];
const ITERATIONS = 200_000;
const RUNS = 5;
const WARMUP = 20_000;
const WORKSPACE_BYTES = 1024;
const POOL_SIZE = 10_000;
const POOL_REPS = 20;
const SEED = 0x5eed;

if (typeof hash !== 'function') {
  throw new Error('crypto.hash is not available on this Node version');
}

console.log(`process.version ${process.version}`);
console.log(`typeof crypto.hash ${typeof hash}`);

function prng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const rnd = prng(SEED);
const ws = Buffer.allocUnsafe(WORKSPACE_BYTES);

function refill(): void {
  for (let i = 0; i < WORKSPACE_BYTES; i++) {
    ws[i] = Math.floor(rnd() * 256);
  }
}

refill();

type Cell = (view: Buffer, n: number) => number;

const micro: Record<string, Cell> = {
  a_createHash_update: (view, n) => {
    let acc = 0;
    for (let i = 0; i < n; i++) {
      const d = createHash('sha256').update(view).digest();
      acc += d[0] + d[31];
    }
    return acc;
  },
  b_oneshot_buffer: (view, n) => {
    let acc = 0;
    for (let i = 0; i < n; i++) {
      const d = hash('sha256', view, 'buffer');
      acc += d[0] + d[31];
    }
    return acc;
  },
  c_oneshot_hex: (view, n) => {
    let acc = 0;
    for (let i = 0; i < n; i++) {
      const h = hash('sha256', view);
      acc += parseInt(h.slice(0, 2), 16) + parseInt(h.slice(62), 16);
    }
    return acc;
  },
  e_copy_then_oneshot: (view, n) => {
    let acc = 0;
    for (let i = 0; i < n; i++) {
      const d = hash('sha256', Buffer.from(view), 'buffer');
      acc += d[0] + d[31];
    }
    return acc;
  },
};

const names = Object.keys(micro);

function median(xs: number[]): number {
  return [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];
}

function summary(xs: number[]): string {
  const s = [...xs].sort((a, b) => a - b);
  return `min ${s[0].toFixed(1)}  median ${s[Math.floor(s.length / 2)].toFixed(1)}  max ${s[s.length - 1].toFixed(1)}`;
}

function verifyEquality(): void {
  for (const size of SIZES) {
    const view = ws.subarray(0, size);
    for (let k = 0; k < 10_000; k++) {
      refill();
      const a = createHash('sha256').update(view).digest();
      const b = hash('sha256', view, 'buffer');
      const c = hash('sha256', view);
      if (!a.equals(b) || a.toString('hex') !== c) {
        throw new Error(
          `digest mismatch at size ${String(size)} iteration ${String(k)}`
        );
      }
    }
  }
  console.log('verified (a) == (b) == hex(c) for 10000 random inputs per size');
}

verifyEquality();
refill();

console.log('');
console.log(
  `micro: ns per call, ${String(ITERATIONS)} iterations per cell, ${String(RUNS)} runs, rotated order`
);

for (const size of SIZES) {
  const view = ws.subarray(0, size);
  const samples: Record<string, number[]> = {};
  for (const name of names) {
    samples[name] = [];
    micro[name](view, WARMUP);
  }
  const checks: Record<string, number> = {};
  for (let r = 0; r < RUNS; r++) {
    for (let j = 0; j < names.length; j++) {
      const name = names[(j + r) % names.length];
      const t0 = process.hrtime.bigint();
      const sum = micro[name](view, ITERATIONS);
      const t1 = process.hrtime.bigint();
      samples[name].push(Number(t1 - t0) / ITERATIONS);
      checks[name] = (checks[name] ?? 0) + sum;
    }
  }
  console.log(`\nsize ${String(size)} bytes`);
  for (const name of names) {
    console.log(
      `  ${name.padEnd(22)} ${summary(samples[name])}  checksum ${String(checks[name])}`
    );
  }
  const ratio =
    median(samples.b_oneshot_buffer) / median(samples.a_createHash_update);
  console.log(`  median ratio b/a ${ratio.toFixed(3)}`);
}

type Row = readonly [number | null, string | null, number | null];

function frameInt(v: number | null, pk: number): number {
  if (v === null) {
    ws[0] = 0;
    ws.writeDoubleLE(pk, 1);
    return 9;
  }
  ws[0] = 1;
  ws.writeInt32LE(v, 1);
  return 5;
}

function frameComposite(r: Row, pk: number): number {
  const [i, s, d] = r;
  let at = 0;
  let sawNull = false;
  if (i === null) {
    ws[at++] = 0;
    sawNull = true;
  } else {
    ws[at++] = 1;
    ws.writeInt32LE(i, at);
    at += 4;
  }
  if (s === null) {
    ws[at++] = 0;
    sawNull = true;
  } else {
    ws[at++] = 1;
    ws.writeUInt32LE(s.length, at);
    at += 4;
    at += ws.write(s, at, 'utf8');
  }
  if (d === null) {
    ws[at++] = 0;
    sawNull = true;
  } else {
    ws[at++] = 1;
    ws.writeDoubleLE(d, at);
    at += 8;
  }
  if (sawNull) {
    ws.writeDoubleLE(pk, at);
    at += 8;
  }
  return at;
}

const ASCII =
  ' !"#$%&\'()*+,-./0123456789:;<=>?@ABCDEFGHIJKLMNOPQRSTUVWXYZ[\\]^_`abcdefghijklmnopqrstuvwxyz{|}~';

function randomInt32(): number {
  return Math.floor(rnd() * 2 ** 32) - 2 ** 31;
}

function randomString(): string {
  const n = Math.floor(rnd() * 17);
  let out = '';
  for (let i = 0; i < n; i++) {
    out += ASCII[Math.floor(rnd() * ASCII.length)];
  }
  return out;
}

function randomDouble(): number {
  const sign = rnd() < 0.5 ? -1 : 1;
  return sign * rnd() * 10 ** (Math.floor(rnd() * 26) - 8);
}

const intRows: (number | null)[] = [];
const intPks: number[] = [];
const compRows: Row[] = [];
const compPks: number[] = [];
for (let i = 0; i < POOL_SIZE; i++) {
  intRows.push(rnd() < 0.1 ? null : randomInt32());
  intPks.push(Math.floor(rnd() * 1e9));
  compRows.push([
    rnd() < 0.1 ? null : randomInt32(),
    rnd() < 0.1 ? null : randomString(),
    rnd() < 0.1 ? null : randomDouble(),
  ]);
  compPks.push(Math.floor(rnd() * 1e9));
}

type Frame = (idx: number) => number;
type Hasher = (len: number) => Buffer;

const hashA: Hasher = (len) =>
  createHash('sha256').update(ws.subarray(0, len)).digest();
const hashB: Hasher = (len) => hash('sha256', ws.subarray(0, len), 'buffer');
const hashNone: Hasher = (len) => {
  ws.subarray(0, len);
  return ws;
};

function keyLoop(
  frame: Frame,
  hasher: Hasher,
  count: number,
  reps: number
): number {
  let acc = 0;
  for (let r = 0; r < reps; r++) {
    for (let i = 0; i < count; i++) {
      const d = hasher(frame(i));
      acc += d[0] + d[1];
    }
  }
  return acc;
}

function verifyPool(frame: Frame, count: number): void {
  for (let i = 0; i < count; i++) {
    const len = frame(i);
    const a = hashA(len);
    const b = hashB(len);
    if (!a.equals(b)) {
      throw new Error(`pool digest mismatch at tuple ${String(i)}`);
    }
  }
}

const shapes: {
  name: string;
  frame: (idx: number) => number;
  count: number;
}[] = [
  {
    name: 'nullable INT',
    frame: (i) => frameInt(intRows[i], intPks[i]),
    count: POOL_SIZE,
  },
  {
    name: 'nullable INT,VARCHAR,DOUBLE',
    frame: (i) => frameComposite(compRows[i], compPks[i]),
    count: POOL_SIZE,
  },
];

console.log('');
console.log(
  `pool: ${String(POOL_SIZE)} seeded tuples per shape, ${String(POOL_REPS)} passes per run (${String(POOL_SIZE * POOL_REPS)} keys per run), ${String(RUNS)} runs`
);

for (const shape of shapes) {
  verifyPool(shape.frame, shape.count);
  const variants: [string, Hasher][] = [
    ['framing only (no hash)', hashNone],
    ['a createHash update digest', hashA],
    ['b crypto.hash buffer', hashB],
  ];
  for (const [, h] of variants) {
    keyLoop(shape.frame, h, shape.count, 2);
  }
  const samples: number[][] = variants.map(() => []);
  const checks: number[] = variants.map(() => 0);
  for (let r = 0; r < RUNS; r++) {
    for (let j = 0; j < variants.length; j++) {
      const v = (j + r) % variants.length;
      const t0 = process.hrtime.bigint();
      const sum = keyLoop(shape.frame, variants[v][1], shape.count, POOL_REPS);
      const t1 = process.hrtime.bigint();
      samples[v].push(Number(t1 - t0) / (shape.count * POOL_REPS));
      checks[v] += sum;
    }
  }
  console.log(`\n${shape.name}, ns per key`);
  variants.forEach(([label], v) => {
    console.log(
      `  ${label.padEnd(28)} ${summary(samples[v])}  checksum ${String(checks[v])}`
    );
  });
  const ratio = median(samples[2]) / median(samples[1]);
  console.log(`  median ratio b/a ${ratio.toFixed(3)}`);
}
