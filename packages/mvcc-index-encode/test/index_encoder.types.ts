import type { createIndexEncoder } from '../src/index';

declare function expectType<T>(value: T): T;

export function checkIndexEncoderTypes(
  factory: typeof createIndexEncoder,
  length: number
) {
  const ordered = factory({
    indexType: 'BTREE',
    columns: [{ mysqlType: 'INT', nullable: true }],
  });
  let changeId = 0;
  expectType<Buffer>(ordered([null], 123n, changeId++));
  expectType<Buffer>(ordered([42], 123, changeId));
  // @ts-expect-error Ordered keys require the change ordinal after the transaction ID.
  ordered([42], 123);
  // @ts-expect-error The change ordinal is a number.
  ordered([42], 123, 0n);
  // @ts-expect-error An encoded string key cannot serve as a transaction ID.
  ordered([42], 'pk', 0);

  const temporalColumns = [
    { mysqlType: 'DATE' },
    { mysqlType: 'TIME' },
    { mysqlType: 'DATETIME' },
    { mysqlType: 'TIMESTAMP' },
  ] as const;
  const orderedTemporal = factory({
    indexType: 'BTREE',
    columns: temporalColumns,
  });
  const hashTemporal = factory({ indexType: 'HASH', columns: temporalColumns });
  const temporalValues = [
    -1,
    -3020399000000,
    253402300799999999n,
    1000001n,
  ] as const;
  expectType<Buffer>(orderedTemporal(temporalValues, 123, 0));
  expectType<Buffer>(hashTemporal(temporalValues));
  // @ts-expect-error DATE takes an integral day count.
  hashTemporal([new Date(), 0, 0n, 0n]);
  // @ts-expect-error TIME takes a number of microseconds.
  hashTemporal([0, 0n, 0n, 0n]);
  // @ts-expect-error DATETIME takes bigint microseconds.
  hashTemporal([0, 0, 1, 0n]);
  // @ts-expect-error TIMESTAMP takes bigint microseconds.
  hashTemporal([0, 0, 0n, new Date()]);

  const integer = factory({
    indexType: 'HASH',
    columns: [{ mysqlType: 'BIGINT' }],
  });
  expectType<bigint>(integer([9223372036854775807n]));
  // @ts-expect-error BIGINT takes a bigint.
  integer([42]);
  // @ts-expect-error A nonnullable hash encoder takes only the index values.
  integer([42n], 10);
  const float = factory({
    indexType: 'HASH',
    columns: [{ mysqlType: 'FLOAT' }],
  });
  expectType<number>(float([0.5]));
  const serial = factory({
    indexType: 'HASH',
    columns: [{ mysqlType: 'SERIAL' }],
  });
  expectType<bigint>(serial([18446744073709551615n]));
  const bool = factory({
    indexType: 'HASH',
    columns: [{ mysqlType: 'BOOLEAN' }],
  });
  expectType<number>(bool([2]));
  // @ts-expect-error SQL BOOLEAN takes a TINYINT value.
  bool([true]);

  const bits53 = factory({
    indexType: 'HASH',
    columns: [{ mysqlType: 'BIT', length: 53 }],
  });
  const bits54 = factory({
    indexType: 'HASH',
    columns: [{ mysqlType: 'BIT', length: 54 }],
  });
  expectType<number>(bits53([Number.MAX_SAFE_INTEGER]));
  expectType<bigint>(bits54([1n << 53n]));
  // @ts-expect-error The declared bit width requires bigint even for zero.
  bits54([0]);

  const small = { mysqlType: 'DECIMAL', precision: 15, scale: 2 } as const;
  const wide = { mysqlType: 'NUMERIC', precision: 16, scale: 2 } as const;
  const smallDecimal = factory({ indexType: 'HASH', columns: [small] });
  const wideDecimal = factory({ indexType: 'HASH', columns: [wide] });
  expectType<number>(smallDecimal([1.5]));
  expectType<Buffer>(wideDecimal([150n]));
  // @ts-expect-error Wide DECIMAL takes a scaled bigint.
  wideDecimal([1.5]);
  const orderedDecimals = factory({
    indexType: 'BTREE',
    columns: [small, wide],
  });
  expectType<Buffer>(orderedDecimals([1.5, -150n], 1, 0));
  // @ts-expect-error DECIMAL inputs follow the declared column order.
  orderedDecimals([150n, -1.5], 1, 0);
  const decimal = factory({
    indexType: 'HASH',
    columns: [{ ...small, precision: length }],
  });
  expectType<number | Buffer>(decimal([150n]));

  const compound = factory({
    indexType: 'HASH',
    columns: [{ mysqlType: 'INT' }, { mysqlType: 'DOUBLE', nullable: false }],
  });
  expectType<Buffer>(compound([42, 0.5]));
  // @ts-expect-error A nonnullable compound key takes no primary key.
  compound([42, 0.5], 10);

  const nullable = factory({
    indexType: 'HASH',
    columns: [{ mysqlType: 'INT' }, { mysqlType: 'DOUBLE', nullable: true }],
  });
  expectType<Buffer>(nullable([42, null], 10));
  expectType<Buffer>(nullable([42, null], serial([18446744073709551615n])));
  expectType<Buffer>(nullable([42, 0.5], 'pk'));
  expectType<Buffer>(nullable([42, null], Buffer.from([1])));
  // @ts-expect-error The schema requires an encoded primary key even for non-NULL values.
  nullable([42, 0.5]);
  // @ts-expect-error A raw primary-key tuple is not an encoded key.
  nullable([42, null], [10]);
  // @ts-expect-error Only the second column permits NULL.
  nullable([null, 0.5], 10);
  const nullableInt = factory({
    indexType: 'HASH',
    columns: [{ mysqlType: 'INT', nullable: true }],
  });
  expectType<Buffer>(nullableInt([42], 10));

  const ascii = { mysqlType: 'VARCHAR', collation: 'ascii_bin' } as const;
  const utf8 = { mysqlType: 'TEXT', collation: 'utf8mb4_0900_ai_ci' } as const;
  expectType<string>(
    factory({ indexType: 'HASH', columns: [{ ...ascii, length: 31 }] })(['x'])
  );
  expectType<Buffer>(
    factory({ indexType: 'HASH', columns: [{ ...ascii, length: 32 }] })(['x'])
  );
  expectType<string>(
    factory({ indexType: 'HASH', columns: [{ ...utf8, length: 7 }] })(['x'])
  );
  expectType<Buffer>(
    factory({ indexType: 'HASH', columns: [{ ...utf8, length: 8 }] })(['x'])
  );
  const dynamic = factory({
    indexType: 'HASH',
    columns: [{ ...ascii, length }],
  });
  expectType<string | Buffer>(dynamic(['x']));
  // @ts-expect-error A dynamic width may produce a hashed key.
  expectType<string>(dynamic(['x']));
  // @ts-expect-error A dynamic width may produce a direct string key.
  expectType<Buffer>(dynamic(['x']));

  const binary = factory({
    indexType: 'HASH',
    columns: [{ mysqlType: 'VARBINARY', length }],
  });
  expectType<Buffer>(binary([Buffer.from([1])]));
}
