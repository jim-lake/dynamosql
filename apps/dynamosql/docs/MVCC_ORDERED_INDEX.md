# MVCC ordered index encoding

This document controls ORDERED indexes (`index_type` `BTREE`): secondary index tables whose sort keys are byte-ordered, and the optional ordered PRIMARY index. [MVCC_HASH_INDEX.md](MVCC_HASH_INDEX.md) defines HASH indexes and the data-table partition key.

Character values are encoded with `weightString` from `@dynamosql/mvcc-index-encode`. [String format and supported collations](../../../packages/mvcc-index-encode/STRING_ENCODING.md) defines its output and size bounds.

## Identity

- Resolve index `columns` through schema `column_name` to stable `dynamodb_name`. Apply SQL column coercion and precision rules before key encoding.
- Key equality and ascending byte order follow the SQL equality and order of each column's type. Character columns follow `weightString` under the column's [collation](#character-weights), which is always NO PAD. Types and component counts come from the index definition.
- Primary keys forbid NULL. Secondary keys sort NULL before non-NULL. Only full-column ASC indexes are specified.
- Every secondary index item stores the target PK as attributes, including on tombstones. The PK is never part of the sort key. The sort key is only I, TX_ID and the change ordinal.
- Persist original column values separately. Encoded keys need not recover original spelling or collation-equivalent values. Never truncate or hash a key to make it fit.

## Ordered PRIMARY index

The data-table partition key uses the [hash key encoding](MVCC_HASH_INDEX.md#primary-partition-key) and supports only equality. A PRIMARY key MAY, but is not required to, have a separate ordered index table to support range scans and ordering on the primary key. It uses the secondary sort key layout below with the PK columns as the indexed columns. Whether and when to provide one is left to the implementation.

## Secondary sort key

Let I be the concatenation of the framed values of the declared index columns in index order. Every secondary index uses `INDEX_PARTITION = "ALL"` and `INDEX_TX_ID = I || U64(TX_ID) || U32(change_ordinal)`.

The BTREE encoder takes `(values, txId, changeOrdinal)` and returns the complete `INDEX_TX_ID` as a Buffer. The caller supplies the ordinal as an integer from 0 through 0xffffffff. For example, starting with `let changeId = 0`, two calls to `encode([5], 42, changeId++)` produce distinct physical keys for two rows in the same transaction and index.

Within each index, the logical identity for conflict checks, coalescing, visibility, and vacuum is I for a unique entry with all components non-NULL. For a nonunique entry or an entry with any NULL component, the identity is the pair (I, target PK). The target PK is not in the sort key. Read it from the item's PK attributes, which the item stores as row data.

Coalesce writes to one final mapping or tombstone per logical identity per transaction. A unique non-NULL value reassigned in the same transaction has one final mapping. SQL uniqueness includes snapshot visibility and own writes, with final validation at head publication.

After coalescing, assign a distinct unsigned 32-bit ordinal to each physical entry the transaction writes to that index, including tombstones. Ordinals start at zero and can be reused in another index or transaction. Reject a transaction that needs more than 2^32 entries in one index. Persist each assigned key in the transaction payload or spill and reuse it on retry.

## Key length limits

DynamoDB bounds key sizes, and keys are never truncated or hashed to fit, so the limits are enforced at definition time.

| Key                                | Limit (bytes) | Measured length                                  |
| ---------------------------------- | ------------- | ------------------------------------------------ |
| Secondary sort key (`INDEX_TX_ID`) | 1024          | The framed index tuple I plus the 12-byte suffix |

- A definition is rejected if the maximum encoded length of any key it produces can exceed its limit. The check runs on `CREATE TABLE`, `CREATE INDEX`, and `ALTER TABLE` statements that add or change an ordered index or a column used by one. Rejection is a definition error, not a write-time error.
- For BTREE, `getMaxIndexBytes(spec)` reports the maximum physical key size, including the four ordinal bytes written by the encoder. It equals the sum of the maximum column-frame lengths plus 12.
- Sum the maximum framed lengths from the column definitions. Fixed-width components include their marker. For variable binary columns, charge the marker, two bytes per possible input byte and the two-byte terminator. For a character column of declared width n, charge its collation's M(n). Both ASCII collations cost n + 1 bytes, so a single-column ASCII index admits a declared width of up to 1,011 characters. [Worst-case frame sizes](../../../packages/mvcc-index-encode/STRING_ENCODING.md#worst-case-frame-size)
- Every secondary index reserves eight bytes for TX_ID and four for the ordinal. Reject the definition if the maximum framed length of its declared index columns exceeds 1012 bytes, regardless of uniqueness or nullability.
- A column type with no finite maximum encoded length, such as an unbounded TEXT or BLOB without a declared bound, cannot appear in a key and is rejected.
- Changing a column's length, bound, or collation re-runs the check for every key containing that column.

## Tuple framing

Hex bytes are written without `0x`. `||` concatenates bytes. `U_w(x)` is unsigned big-endian in exactly w bytes. `U64(x)=U_8(x)` and `U32(x)=U_4(x)`.

| Component                                      | Bytes                                            |
| ---------------------------------------------- | ------------------------------------------------ |
| NULL                                           | `00`                                             |
| Non-NULL fixed-width numeric or temporal value | `01` followed by the encoded value               |
| Non-NULL variable binary value                 | `01` followed by the escaped payload and `00 00` |
| Non-NULL character value                       | The complete frame returned by `weightString`    |

For a variable binary payload, escape each `00` as `00 ff`. An ASCII character frame carries one byte per collation weight (`w + 2`) followed by `01`. Concatenate complete components directly. The schema determines their types and widths. [ASCII frame](../../../packages/mvcc-index-encode/STRING_ENCODING.md#ascii-frame)

## Value bytes

| Type                 | Encoding                                                                                                         |
| -------------------- | ---------------------------------------------------------------------------------------------------------------- |
| Signed integer       | `U_w(x + 2^(8*w - 1))`                                                                                           |
| Unsigned integer     | `U_w(x)`                                                                                                         |
| BIT(M)               | `U_w(x)`, unsigned, with `w = ceil(M/8)`                                                                         |
| DECIMAL(p,s), p ≤ 15 | Ordered IEEE binary64 of the unscaled SQL number, as for DOUBLE (8 bytes)                                        |
| DECIMAL(p,s), p ≥ 16 | Write `U_w(n + M)` for the supplied coefficient `n` and `M = 10^p - 1`. Use the smallest `w` with `256^w > 2*M`. |
| FLOAT                | Ordered IEEE binary32, 4 bytes                                                                                   |
| DOUBLE               | Ordered IEEE binary64, 8 bytes                                                                                   |
| Binary               | Escaped stored bytes                                                                                             |
| BLOB                 | Escaped stored bytes                                                                                             |
| Character            | Complete `weightString` frame                                                                                    |
| TEXT                 | Same as Character                                                                                                |
| DATE                 | `U_4(c)`, where `c = year*10000 + month*100 + day`                                                               |
| DATETIME             | `U64(c*86400000000 + microseconds_since_midnight)`                                                               |
| TIMESTAMP            | `U64(stored_microseconds + 2^63)`                                                                                |
| TIME                 | `U64(duration_microseconds + 2^63)`                                                                              |
| YEAR                 | `U_4(year)` for years 1901 through 2155 inclusive                                                                |

Choose integer payload width from the column definition. TINYINT (including BOOL and BOOLEAN), SMALLINT, MEDIUMINT, INT/INTEGER and BIGINT/SERIAL use 1, 2, 3, 4 and 8 bytes respectively. SERIAL is unsigned BIGINT. The sizing function adds the component marker to this width. A non-NULL signed TINYINT contributes two bytes in total and preserves all 256 SQL values. [Integer and DECIMAL inputs](MVCC_STORAGE_SPEC.md#column-values)

Escape and terminate variable binary payloads exactly once, using tuple framing. For a wide DECIMAL use exact integer arithmetic and the same bias for signed and unsigned declarations. Select the width from the declared precision. Re-encode query bounds using the index definition. For a small DECIMAL apply the DOUBLE transform below to the finite, zero-normalized input.

For FLOAT/DOUBLE, apply SQL precision and normalize either zero to positive zero. Interpret IEEE bits as unsigned: complement every bit for negative values; otherwise flip the sign bit. Write the result big-endian. NaN and infinities are invalid. Out-of-N-range DOUBLE row values store these same eight value bytes without the component marker. Index encoding is identical for N-backed and B-backed DOUBLEs; reuse a B-backed value's ordered bytes without transforming them again.

For DATE and DATETIME, recover the UTC calendar fields from the validated epoch count and encode their calendar order. Split negative epoch microseconds using floor division so the time of day is always nonnegative. The DATETIME calendar rank fits a signed int64 through year 9999. TIMESTAMP and TIME use the signed input count biased into unsigned order. Write each value big-endian after the non-NULL marker. [Temporal input domains](MVCC_STORAGE_SPEC.md#column-values)

JSON, spatial, ENUM, SET, prefix, expression, and descending key encodings are unspecified; reject such index definitions until their encodings are specified.

### Character weights

Use `weightString(value, collation)` for character columns in tuples, index entries, lookups and range endpoints. Every collation is NO PAD. Trailing spaces participate in comparison, and the declared width only feeds the [key length check](#key-length-limits). Every non-NULL character frame starts above the NULL marker, including the empty string. Reject unsupported collations.

Two keys compare as their input strings compare under the collation, and strings that compare equal produce identical bytes. For example, `a` and `a` followed by U+0301 have identical frames under `utf8mb4_0900_ai_ci`.

MySQL treats `ascii_bin` and `ascii_general_ci` as PAD SPACE. Ordered indexes do not: `a` and `a` followed by a space are distinct keys, including for unique checks, probes and range endpoints. Evaluate predicates on such columns in SQL where trailing spaces could change the result.

## Reads and updates

- An exact lookup of I uses the inclusive range `[I||U64(0)||U32(0), I||U64(M)||U32(0xffffffff)]`, where M is the snapshot's highest committed TX_ID. Apply visibility at its head H and overlay the transaction's own writes.
- Within each I, select the greatest visible TX_ID per logical identity. In descending key order, the first visible entry resolves that identity, including when it is a tombstone. In ascending order, retain the latest visible entry per identity until I is complete. Carry resolution state across DynamoDB pages and resume with the full physical key. Validate live target rows at the same snapshot before applying predicates or LIMIT.
- When an update changes logical identity, tombstone the old identity and write the new mapping. An unchanged identity produces only its final item.
- For a leading-column probe, Q is the concatenation of the complete framed components supplied by the query. Prefix Q covers `[Q, successor(Q))`. The successor increments the last non-ff byte and drops following bytes. An all-ff prefix has no finite upper bound. Append the transaction and ordinal bounds only after a complete I. For example, a variable binary indexed value `61` frames to `01 61 00 00`, giving the prefix range `[01 61 00 00, 01 61 00 01)`.
- Re-encode predicates using the index column types and collations. Incompatible SQL coercions require SQL evaluation rather than an incorrect byte range.

## Byte fixtures

| Input                                                | Hex                                          |
| ---------------------------------------------------- | -------------------------------------------- |
| NULL component                                       | `00`                                         |
| Empty binary component                               | `010000`                                     |
| Binary `00 ff` component                             | `0100ffff0000`                               |
| Binary `61` component                                | `01610000`                                   |
| `ascii_bin` empty string component                   | `01`                                         |
| `ascii_bin` NUL component                            | `0201`                                       |
| `ascii_bin` `a` component                            | `6301`                                       |
| `ascii_bin` `a` followed by NUL component            | `630201`                                     |
| `ascii_general_ci` `a` or `A` component              | `4301`                                       |
| Binary `61 00` component                             | `016100ff0000`                               |
| Signed BOOL -1 component                             | `017f`                                       |
| Signed TINYINT 2 component                           | `0182`                                       |
| Signed SMALLINT 0 component                          | `018000`                                     |
| Signed MEDIUMINT -1 component                        | `017fffff`                                   |
| Signed INT 1 component                               | `0180000001`                                 |
| BIT(9) 256 component                                 | `010100`                                     |
| Signed BIGINT -1 component                           | `017fffffffffffffff`                         |
| Signed BIGINT 0 component                            | `018000000000000000`                         |
| Signed BIGINT 1 component                            | `018000000000000001`                         |
| Unsigned BIGINT 1 component                          | `010000000000000001`                         |
| DECIMAL(4,2) -1.00 component                         | `01400fffffffffffff`                         |
| DECIMAL(4,2) 0.00 component                          | `018000000000000000`                         |
| DECIMAL(4,2) 1.00 component                          | `01bff0000000000000`                         |
| DECIMAL(16,2) 1.50 component, input 150n             | `012386f26fc10095`                           |
| DOUBLE -1 component                                  | `01400fffffffffffff`                         |
| DOUBLE 0 component                                   | `018000000000000000`                         |
| DOUBLE 1 component                                   | `01bff0000000000000`                         |
| FLOAT -1 component                                   | `01407fffff`                                 |
| FLOAT 0 component                                    | `0180000000`                                 |
| FLOAT 1 component                                    | `01bf800000`                                 |
| DATE 2000-01-01 component                            | `0101312d65`                                 |
| DATETIME 9999-12-31 23:59:59.999999 component        | `0177e4c13b1ac7ffff`                         |
| TIME -00:00:01.5 component                           | `017fffffffffe91ca0`                         |
| TIMESTAMP 1970-01-01 00:00:01.000001 UTC component   | `0180000000000f4241`                         |
| YEAR 2024 component                                  | `01000007e8`                                 |
| TX_ID 42, change ordinal 1 suffix                    | `000000000000002a00000001`                   |
| Unique unsigned BIGINT key 5, TX_ID 42, ordinal 0    | `010000000000000005000000000000002a00000000` |
| Nonunique unsigned BIGINT key 5, TX_ID 42, ordinal 0 | `010000000000000005000000000000002a00000000` |
| Same nonunique key, second row, ordinal 1, TX_ID 42  | `010000000000000005000000000000002a00000001` |
| Unique NULL key, TX_ID 42, ordinal 0                 | `00000000000000002a00000000`                 |
