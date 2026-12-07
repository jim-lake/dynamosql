import { MAX_LONGBLOB_BYTES } from '../../../constants/mysql_type';
import { integerInfo } from '../../helpers/merge_types';

import { getExprMysqlType } from './mysql_type_expression';

import type { EvaluationState } from '../evaluate';
import type { FunctionRule } from './functions';
import type { MysqlTypeInfo } from './mysql_type_expression';

const UUID_CHARS = 36;
const VERSION_CHARS = 23;
const CONV_CHARS = 65;

function aesInfo(args: unknown[], state: EvaluationState): MysqlTypeInfo {
  const info = getExprMysqlType(args[0], state);
  if (info.type === 'NULL') {
    return { type: 'VARBINARY', length: 0 };
  }
  const inputBytes = info.length ?? MAX_LONGBLOB_BYTES;
  return {
    type: 'VARBINARY',
    length: Math.min(inputBytes + 16, MAX_LONGBLOB_BYTES),
  };
}

export const MiscRules: Record<string, FunctionRule> = {
  uuid: (): MysqlTypeInfo => ({ type: 'VARCHAR', length: UUID_CHARS * 4 }),
  uuid_to_bin: (): MysqlTypeInfo => ({ type: 'VARBINARY', length: 16 }),
  bin_to_uuid: (): MysqlTypeInfo => ({
    type: 'VARCHAR',
    length: UUID_CHARS * 4,
  }),
  uuid_short: (): MysqlTypeInfo => integerInfo(21, true),
  default: (args, state): MysqlTypeInfo => getExprMysqlType(args[0], state),
  random_bytes: (): MysqlTypeInfo => ({ type: 'VARBINARY', length: 1024 }),
  compress: (args, state): MysqlTypeInfo => {
    const info = getExprMysqlType(args[0], state);
    if (info.type === 'NULL') {
      return { type: 'VARBINARY', length: 0 };
    }
    const inputBytes = info.length ?? MAX_LONGBLOB_BYTES;
    const overhead = Math.ceil(inputBytes / 1000) + 17;
    return {
      type: 'VARBINARY',
      length: Math.min(inputBytes + overhead, MAX_LONGBLOB_BYTES),
    };
  },
  uncompress: (): MysqlTypeInfo => ({
    type: 'VARBINARY',
    length: MAX_LONGBLOB_BYTES,
  }),
  uncompressed_length: (): MysqlTypeInfo => integerInfo(10),
  aes_encrypt: (args, state): MysqlTypeInfo => aesInfo(args, state),
  aes_decrypt: (args, state): MysqlTypeInfo => aesInfo(args, state),
  version: (): MysqlTypeInfo => ({
    type: 'VARCHAR',
    length: VERSION_CHARS * 4,
  }),
  connection_id: (): MysqlTypeInfo => integerInfo(21, true),
  conv: (): MysqlTypeInfo => ({ type: 'VARCHAR', length: CONV_CHARS * 4 }),
  rand: (): MysqlTypeInfo => ({ type: 'DOUBLE', precision: 23, scale: 31 }),
  format_bytes: (): MysqlTypeInfo => ({ type: 'VARCHAR', length: 11 * 4 }),
  format_pico_time: (): MysqlTypeInfo => ({ type: 'VARCHAR', length: 11 * 4 }),
};
