import { MysqlType } from 'node-sql-parser/build/mysql';

declare const COLLATION_NAMES: readonly ["ascii_bin", "ascii_general_ci", "utf8mb4_0900_bin", "utf8mb4_0900_ai_ci", "utf8mb4_0900_as_ci", "utf8mb4_0900_as_cs"];
type CollationName = (typeof COLLATION_NAMES)[number];

declare function canonicalString(value: string, collation: CollationName): string;

declare function getWeightStringBytes(collation: CollationName, length: number): number;
declare function getCanonicalBytes(collation: CollationName, length: number): number;

declare function weightString(value: string, collation: CollationName): Uint8Array;

declare const STORAGE_VERSION = 2;
type CharacterType = 'CHAR' | 'VARCHAR' | 'NCHAR' | 'NVARCHAR' | 'CHARACTER VARYING' | 'TINYTEXT' | 'TEXT' | 'MEDIUMTEXT' | 'LONGTEXT';
type BinaryType = 'BINARY' | 'VARBINARY' | 'TINYBLOB' | 'BLOB' | 'MEDIUMBLOB' | 'LONGBLOB';
type IntegerType = 'TINYINT' | 'SMALLINT' | 'MEDIUMINT' | 'INT' | 'INTEGER' | 'BIGINT' | 'BOOL' | 'BOOLEAN';
type DecimalType = 'DECIMAL' | 'DEC' | 'NUMERIC';
type FloatingType = 'FLOAT' | 'REAL' | 'DOUBLE' | 'DOUBLE PRECISION';
type ValuesFor<T extends MysqlType, V> = Record<T, V>;
type MysqlValueMap = ValuesFor<Exclude<IntegerType, 'BIGINT'> | FloatingType | 'DATE' | 'TIME' | 'YEAR', number> & ValuesFor<'BIGINT' | 'SERIAL' | 'DATETIME' | 'TIMESTAMP', bigint> & ValuesFor<DecimalType | 'BIT', number | bigint> & ValuesFor<CharacterType, string> & ValuesFor<BinaryType, Buffer>;
type ColumnFormat<T extends keyof MysqlValueMap> = (T extends CharacterType ? {
    readonly collation: CollationName;
} : {
    readonly collation?: never;
}) & (T extends CharacterType | BinaryType | 'BIT' ? {
    readonly length: number;
} : {
    readonly length?: never;
}) & (T extends DecimalType ? {
    readonly precision: number;
    readonly scale: number;
} : {
    readonly precision?: never;
    readonly scale?: never;
}) & {
    readonly unsigned?: T extends IntegerType ? boolean : never;
};
type IndexColumn = {
    [T in keyof MysqlValueMap]: {
        readonly mysqlType: T;
        readonly nullable?: boolean;
    } & ColumnFormat<T>;
}[keyof MysqlValueMap];
type Columns = readonly [IndexColumn, ...IndexColumn[]];
interface IndexSpec {
    readonly indexType: 'BTREE' | 'HASH';
    readonly columns: Columns;
}
type NullableValue<C extends IndexColumn> = C extends {
    readonly nullable?: infer N;
} ? true extends N ? null : never : never;
type EncodedPrimaryKey = number | bigint | string | Buffer;
type LengthsBelow<Limit extends number, Seen extends number[] = []> = Seen['length'] extends Limit ? Seen[number] : LengthsBelow<Limit, [...Seen, Seen['length']]>;
type NumberOrWide<N extends number, Small extends number, Wide> = number extends N ? number | Wide : N extends Small ? number : Wide;
type DecimalValue<C extends IndexColumn, Wide> = C extends {
    readonly precision: infer P extends number;
} ? NumberOrWide<P, LengthsBelow<16>, Wide> : never;
type ColumnInput<C extends IndexColumn, T extends keyof MysqlValueMap = C['mysqlType']> = T extends DecimalType ? DecimalValue<C, bigint> : T extends 'BIT' ? C extends {
    readonly length: infer M extends number;
} ? NumberOrWide<M, LengthsBelow<54>, bigint> : never : MysqlValueMap[T];
type ColumnValues<C extends Columns> = {
    readonly [K in keyof C]: ColumnInput<C[K]> | NullableValue<C[K]>;
};
type KeyForLength<L extends number, Short extends number> = number extends L ? string | Buffer : L extends Short ? string : Buffer;
type CharacterKey<L extends number, C extends CollationName> = C extends `ascii_${string}` ? KeyForLength<L, LengthsBelow<32>> : KeyForLength<L, LengthsBelow<8>>;
type NumericHashType = IntegerType | FloatingType | 'SERIAL' | 'BIT';
type SingleHashKey<C extends IndexColumn, T extends MysqlType = C['mysqlType']> = T extends NumericHashType ? ColumnInput<C, T> : T extends DecimalType ? DecimalValue<C, Buffer> : T extends CharacterType ? C extends {
    readonly collation: infer Name extends CollationName;
    readonly length: infer L extends number;
} ? CharacterKey<L, Name> : never : Buffer;
type NonNullHashKey<C extends Columns> = C extends readonly [
    IndexColumn,
    IndexColumn,
    ...IndexColumn[]
] ? Buffer : SingleHashKey<C[0]> | (number extends C['length'] ? Buffer : never);
type HasNullableColumn<C extends readonly IndexColumn[]> = C extends readonly [
    infer First extends IndexColumn,
    ...infer Rest extends IndexColumn[]
] ? First extends {
    readonly nullable: true;
} ? true : (null extends NullableValue<First> ? true : never) | HasNullableColumn<Rest> : null extends NullableValue<C[number]> ? boolean : false;
type HashEncoder<C extends Columns, Nullable extends boolean = HasNullableColumn<C>> = Nullable extends true ? (values: ColumnValues<C>, encodedPrimaryKey: EncodedPrimaryKey) => Buffer : (values: ColumnValues<C>) => NonNullHashKey<C>;
interface Encoders<C extends Columns> {
    BTREE: (values: ColumnValues<C>, txId: number | bigint, changeOrdinal: number) => Buffer;
    HASH: HashEncoder<C>;
}
type IndexEncoder<S extends IndexSpec> = S extends IndexSpec ? Encoders<S['columns']>[S['indexType']] : never;
declare function getMaxIndexBytes(spec: IndexSpec): number;
declare function createIndexEncoder<const S extends IndexSpec>(spec: S): IndexEncoder<S>;

export { COLLATION_NAMES, STORAGE_VERSION, canonicalString, createIndexEncoder, getCanonicalBytes, getMaxIndexBytes, getWeightStringBytes, weightString };
export type { CollationName, EncodedPrimaryKey, IndexColumn, IndexSpec };
