import { integerInfo } from '../../helpers/merge_types';

import type { FunctionRule } from './functions';
import type { MysqlTypeInfo } from './mysql_type_expression';

const UUID_CHARS = 36;
const VERSION_CHARS = 23;
const CONV_CHARS = 65;

export const MiscRules: Record<string, FunctionRule> = {
  uuid: (): MysqlTypeInfo => ({ type: 'VARCHAR', length: UUID_CHARS * 4 }),
  version: (): MysqlTypeInfo => ({
    type: 'VARCHAR',
    length: VERSION_CHARS * 4,
  }),
  connection_id: (): MysqlTypeInfo => integerInfo(21, true),
  conv: (): MysqlTypeInfo => ({ type: 'VARCHAR', length: CONV_CHARS * 4 }),
  rand: (): MysqlTypeInfo => ({ type: 'DOUBLE', precision: 23, scale: 31 }),
};
