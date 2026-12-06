import { writeFileSync } from 'fs';
import { join } from 'path';
import { format, resolveConfig } from 'prettier';

import type { HashUniqueKeyType } from '../src/lib/helpers/hash_unique_index';
import type { MysqlType } from '../src/lib/types/value_type';

type Conversion = [MysqlType, HashUniqueKeyType, string];
type LabeledConversion = [string, string];

const HARDCODED_MAX_KEYS = 2;
const HELPERS_DIR = join(__dirname, '..', 'src', 'lib', 'helpers');
const GENERATOR_PATH = 'scripts/make_convert_key_ts.ts';

const STRING_KEY = 'foldString($v as string, $c)';
const NUMBER_KEY = '$v as number';
const CONVERSIONS: Conversion[] = [
  ['NULL', 'string', 'null'],
  ...(
    ['CHAR', 'VARCHAR', 'TINYTEXT', 'TEXT', 'MEDIUMTEXT', 'LONGTEXT'] as const
  ).map((type): Conversion => [type, 'string', STRING_KEY]),
  ['JSON', 'string', 'SQLJson.canonicalKey($v)'],
  ['BOOL', 'number', 'Number($v)'],
  ['BOOLEAN', 'number', 'Number($v)'],
  ...(
    [
      'TINYINT',
      'SMALLINT',
      'MEDIUMINT',
      'INT',
      'INTEGER',
      'YEAR',
      'DOUBLE',
      'FLOAT',
      'REAL',
    ] as const
  ).map((type): Conversion => [type, 'number', NUMBER_KEY]),
  ...(['DECIMAL', 'NUMERIC'] as const).map((type): Conversion => [
    type,
    'number',
    '$s === null ? $v as number : Number(($v as number).toFixed($s as number))',
  ]),
  ['BIGINT', 'bigint', 'BigInt($v as number | bigint)'],
  ['DATETIME', 'number', '($v as SQLDateTime).toNumber()'],
  ['TIMESTAMP', 'number', '($v as SQLDateTime).toNumber()'],
  ['DATE', 'number', '($v as SQLDate).toNumber()'],
  ['TIME', 'number', '($v as SQLTime).toNumber()'],
  ...(
    [
      'BINARY',
      'VARBINARY',
      'TINYBLOB',
      'BLOB',
      'MEDIUMBLOB',
      'LONGBLOB',
    ] as const
  ).map((type): Conversion => [type, 'buffer', '$v as Buffer']),
];

const VARIANTS: {
  file: string;
  nullable: boolean;
  conversions: Conversion[];
}[] = [
  {
    file: 'convert_key.ts',
    nullable: false,
    conversions: CONVERSIONS.filter(([mysqlType]) => mysqlType !== 'NULL'),
  },
  { file: 'convert_key_nullable.ts', nullable: true, conversions: CONVERSIONS },
];

function combinations(
  singles: LabeledConversion[],
  length: number
): LabeledConversion[][] {
  if (length === 0) {
    return [[]];
  }
  return combinations(singles, length - 1).flatMap((prefix) =>
    singles.map((single) => [...prefix, single])
  );
}

function groupCases(entries: [string, string][]): string[] {
  const labelsByBody = new Map<string, string[]>();
  for (const [label, body] of entries) {
    labelsByBody.set(body, [...(labelsByBody.get(body) ?? []), label]);
  }
  return [...labelsByBody].flatMap(([body, labels]) => [
    ...labels.map((label) => `case '${label}':`),
    body,
  ]);
}

async function main(): Promise<void> {
  for (const { file, nullable, conversions } of VARIANTS) {
    const outputPath = join(HELPERS_DIR, file);
    const singles: LabeledConversion[] = conversions.map(
      ([mysqlType, keyType, expression]): LabeledConversion => [
        `${mysqlType}:${keyType}`,
        expression,
      ]
    );
    const keyValue = nullable
      ? 'OrderedNullableKeyValue'
      : 'HashUniqueKeyValue';
    const convertKeyFunction = nullable
      ? 'ConvertKeyNullableFunction'
      : 'ConvertKeyFunction';

    const guard = (value: string, expression: string): string =>
      nullable && expression !== 'null'
        ? `${value} === null ? null : ${expression}`
        : expression;

    const genericCases = groupCases(
      singles.map(([label, expression]): [string, string] => {
        const param = expression.includes('$v') ? '(value: unknown)' : '()';
        return [
          label,
          `return ${param} => ${guard('value', expression.replaceAll('$v', 'value').replaceAll('$c', 'collations[i] ?? COLLATIONS.BINARY').replaceAll('$s', 'scales[i]'))};`,
        ];
      })
    );

    const hardcodedCases = groupCases(
      Array.from({ length: HARDCODED_MAX_KEYS }, (_, i) => i + 1).flatMap(
        (length) =>
          combinations(singles, length).map((combo): [string, string] => {
            const expressions = combo.map(([, expression], i) =>
              guard(
                `values[${i}]`,
                expression
                  .replaceAll('$v', `values[${i}]`)
                  .replaceAll('$c', `collations[${i}] ?? COLLATIONS.BINARY`)
                  .replaceAll('$s', `scales[${i}]`)
              )
            );
            const body = combo.some(([, expression]) =>
              expression.includes('$v')
            )
              ? `return ((values: [${combo.map(() => 'unknown').join(', ')}]) => [${expressions.join(', ')}]) as ${convertKeyFunction};`
              : `return () => [${expressions.join(', ')}];`;
            return [combo.map(([label]) => label).join(','), body];
          })
      )
    );

    const keyImports = nullable
      ? [
          "import type { HashUniqueKeyType } from './hash_unique_index';",
          "import type { OrderedNullableKeyValue } from './ordered_nullable_index';",
        ]
      : [
          "import type { HashUniqueKeyType, HashUniqueKeyValue } from './hash_unique_index';",
        ];
    const nonNullAssumption = nullable
      ? []
      : [
          '// Untested assumption: key values are never null. A null column type throws here.',
        ];

    const lines = [
      `// Generated by ${GENERATOR_PATH}. Do not edit.`,
      "import type { ColumnDef } from '../engine';",
      "import { foldString } from './collation';",
      "import { SQLJson } from '../types/sql_json';",
      "import { COLLATIONS } from '../../constants/mysql';",
      ...keyImports,
      "import type { SQLDate } from '../types/sql_date';",
      "import type { SQLDateTime } from '../types/sql_datetime';",
      "import type { SQLTime } from '../types/sql_time';",
      '',
      `type Converter = (value: unknown) => ${keyValue};`,
      `export type ${convertKeyFunction} = (values: unknown[]) => ${keyValue}[];`,
      '',
      ...nonNullAssumption,
      `export function ${nullable ? 'createConvertKeyNullable' : 'createConvertKey'}(columns: ColumnDef[], types: HashUniqueKeyType[]): ${convertKeyFunction} {`,
      'const collations = columns.map((column): COLLATIONS => column.collation ?? COLLATIONS.BINARY);',
      'const scales = columns.map((column): number | null => column.scale ?? null);',
      `if (types.length > ${HARDCODED_MAX_KEYS}) {`,
      'const kinds = types.slice();',
      'const converters = columns.map((column, i): Converter => {',
      'switch (`${column.mysqlType}:${kinds[i]}`) {',
      ...genericCases,
      '}',
      'throw new Error(`Unsupported key conversion: ${column.mysqlType}:${kinds[i]}`);',
      '});',
      'return (values) => values.map((value, i) => (converters[i] as Converter)(value));',
      '}',
      "switch (columns.map((column, i) => `${column.mysqlType}:${types[i]}`).join(',')) {",
      ...hardcodedCases,
      '}',
      "throw new Error(`Unsupported key conversion: ${types.join(',')}`);",
      '}',
    ].join('\n');

    const config = await resolveConfig(outputPath);
    const formatted = await format(lines + '\n', {
      ...config,
      filepath: outputPath,
    });
    writeFileSync(outputPath, formatted);
    console.log(`Wrote ${outputPath}`);
  }
}

main();
