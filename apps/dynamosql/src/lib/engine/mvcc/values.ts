import { zstdCompressSync } from 'node:zlib';

import { SQLError } from '../../../error';
import { offsetAtTime } from '../../helpers/timezone';
import { SQLDate } from '../../types/sql_date';
import { SQLDateTime } from '../../types/sql_datetime';
import { SQLTime } from '../../types/sql_time';

import type { ItemRecord } from '../../../tools/dynamodb_helper';
import type { CellRow, CellValue } from '../index';
import type { ColumnDef, TableDef } from '@dynamodb/mvcc-types';

const ZERO_TEMPORAL_MS = -9000000000000000;
const MS_PER_DAY = 86400000;
const MIN_DOUBLE_N = 1e-130;
const MAX_DOUBLE_N = 9.999999999999999248677616e125;
const DATETIME_RE =
  /^(\d{4})-(\d{2})-(\d{2})(?: (\d{2}):(\d{2}):(\d{2})(?:\.(\d+))?)?$/;

export function encodeRow(
  table: TableDef,
  row: CellRow,
  timeZone: string
): ItemRecord {
  const item: ItemRecord = {};
  for (const column of table.columns) {
    const value = row[column.column_name] ?? null;
    const name = column.dynamodb_name;
    const fsp = column.fsp ?? 0;
    if (value === null) {
      item[name] = { NULL: true };
      continue;
    }
    switch (column.mysql_type) {
      case 'TINYINT':
      case 'SMALLINT':
      case 'MEDIUMINT':
      case 'INT':
      case 'BIGINT':
      case 'BIT': {
        let text: string;
        if (Buffer.isBuffer(value)) {
          text = BigInt('0x' + (value.toString('hex') || '0')).toString();
        } else if (typeof value === 'number' && Number.isSafeInteger(value)) {
          text = String(value);
        } else if (typeof value === 'bigint') {
          text = String(value);
        } else if (typeof value === 'string' && /^-?\d+$/.test(value)) {
          text = value;
        } else {
          throw outOfRange(column);
        }
        item[name] = { N: text };
        break;
      }
      case 'DECIMAL':
        item[name] = { N: exactDecimal(column, value) };
        break;
      case 'FLOAT': {
        const float = Math.fround(Number(value));
        if (!Number.isFinite(float)) {
          throw outOfRange(column);
        }
        item[name] = { N: String(float) };
        break;
      }
      case 'DOUBLE': {
        const double = Number(value);
        if (!Number.isFinite(double)) {
          throw outOfRange(column);
        }
        const magnitude = Math.abs(double);
        if (
          double === 0 ||
          (magnitude >= MIN_DOUBLE_N && magnitude <= MAX_DOUBLE_N)
        ) {
          item[name] = { N: String(double) };
          break;
        }
        const bytes = Buffer.alloc(8);
        bytes.writeDoubleBE(double);
        const negative = (bytes.readUInt8(0) & 0x80) !== 0;
        item[name] = {
          B: negative
            ? bytes.map((byte) => ~byte & 0xff)
            : bytes.map((byte, index) => (index === 0 ? byte ^ 0x80 : byte)),
        };
        break;
      }
      case 'CHAR':
      case 'VARCHAR':
      case 'TINYTEXT':
      case 'TEXT':
      case 'MEDIUMTEXT':
      case 'LONGTEXT':
        item[name] = { S: String(value) };
        break;
      case 'BINARY':
      case 'VARBINARY':
      case 'TINYBLOB':
      case 'BLOB':
      case 'MEDIUMBLOB':
      case 'LONGBLOB':
        item[name] = {
          B: Buffer.isBuffer(value)
            ? value
            : Buffer.from(String(value), 'utf8'),
        };
        break;
      case 'JSON':
        item[name] = {
          B: zstdCompressSync(Buffer.from(String(value), 'utf8')),
        };
        break;
      case 'DATE': {
        if (value instanceof SQLDate) {
          const seconds = value.getTime();
          item[name] = {
            N: String(
              (seconds + (offsetAtTime(timeZone, seconds) ?? 0)) * 1000
            ),
          };
        } else {
          item[name] = { N: String(fromDateTimeText(column, value, 0)) };
        }
        break;
      }
      case 'DATETIME':
        item[name] = { N: dateTimeMs(column, value, fsp, timeZone) };
        break;
      case 'TIMESTAMP':
        item[name] = { N: dateTimeMs(column, value, fsp, null) };
        break;
      case 'TIME': {
        if (!(value instanceof SQLTime)) {
          throw outOfRange(column);
        }
        item[name] = { N: String(roundMs(value.getTime() * 1000, fsp)) };
        break;
      }
      case 'YEAR': {
        const year = Number(value);
        if (!Number.isInteger(year) || year < 0 || year > 2155) {
          throw outOfRange(column);
        }
        item[name] = {
          N: String(year === 0 ? ZERO_TEMPORAL_MS : Date.UTC(year, 0, 1)),
        };
        break;
      }
    }
  }
  return item;
}

export function payloadJson(item: ItemRecord): string {
  const parts = Object.entries(item).map(([name, attr]) => {
    let text = 'null';
    if (attr.N !== undefined) {
      text = attr.N;
    } else if (attr.S !== undefined) {
      text = JSON.stringify(attr.S);
    } else if (attr.BOOL !== undefined) {
      text = String(attr.BOOL);
    } else if (attr.B !== undefined) {
      text = JSON.stringify({ base64: Buffer.from(attr.B).toString('base64') });
    }
    return `${JSON.stringify(name)}:${text}`;
  });
  return `{${parts.join(',')}}`;
}

export function fitsDecimalExactly(
  column: ColumnDef,
  value: CellValue
): boolean {
  try {
    exactDecimal(column, value);
    return true;
  } catch {
    return false;
  }
}

function exactDecimal(column: ColumnDef, value: CellValue): string {
  const precision = column.precision ?? 10;
  const scale = column.scale ?? 0;
  const plain = /^(-?)(\d*)\.?(\d*)(?:e([+-]?\d+))?$/i.exec(String(value));
  if (!plain || !/\d/.test(`${plain[2] ?? ''}${plain[3] ?? ''}`)) {
    throw outOfRange(column);
  }
  const [, sign = '', whole = '', fractionText = '', exponentText] = plain;
  const exponent = Number(exponentText ?? 0);
  const digits = whole + fractionText;
  const point = whole.length + exponent;
  const padded =
    point < 0 ? '0'.repeat(-point) + digits : digits.padEnd(point, '0');
  const integerPart = padded.slice(0, point < 0 ? 0 : point) || '0';
  const fraction = padded.slice(point < 0 ? 0 : point).replace(/0+$/, '');
  const integer = integerPart.replace(/^0+(?=\d)/, '');
  if (fraction.length > scale || integer.length > precision - scale) {
    throw outOfRange(column);
  }
  const negative = sign === '-' && (integer !== '0' || fraction !== '');
  const body = fraction === '' ? integer : `${integer}.${fraction}`;
  return (negative ? '-' : '') + body;
}

function dateTimeMs(
  column: ColumnDef,
  value: CellValue,
  fsp: number,
  timeZone: string | null
): string {
  if (value instanceof SQLDateTime) {
    const seconds = Math.floor(value.getTime());
    const offset =
      timeZone === null ? 0 : (offsetAtTime(timeZone, seconds) ?? 0);
    return String(
      roundMs((seconds + offset) * 1000 + value.getFraction() * 1000, fsp)
    );
  }
  return String(fromDateTimeText(column, value, fsp));
}

function fromDateTimeText(
  column: ColumnDef,
  value: CellValue,
  fsp: number
): number {
  const match = typeof value === 'string' ? DATETIME_RE.exec(value) : null;
  if (!match) {
    throw outOfRange(column);
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const parts: (string | undefined)[] = match.slice(4);
  const [hh, mm, ss, frac] = parts;
  const wholeSeconds =
    Number(hh ?? 0) * 3600 + Number(mm ?? 0) * 60 + Number(ss ?? 0);
  const fraction = frac ? Number('0.' + frac) * 1000 : 0;
  const clock = roundMs(wholeSeconds * 1000 + fraction, fsp);
  if (year === 0 && month === 0 && day === 0 && clock === 0) {
    return ZERO_TEMPORAL_MS;
  }
  const calendar =
    year !== 0 &&
    month >= 1 &&
    month <= 12 &&
    day >= 1 &&
    day <= new Date(Date.UTC(year, month, 0)).getUTCDate();
  if (!calendar) {
    return (
      ZERO_TEMPORAL_MS + (year * 10000 + month * 100 + day) * MS_PER_DAY + clock
    );
  }
  return Date.UTC(year, month - 1, day) + clock;
}

function roundMs(ms: number, fsp: number): number {
  const precision = 10 ** (3 - fsp);
  return Math.round(ms / precision) * precision;
}

function outOfRange(column: ColumnDef): SQLError {
  return new SQLError({
    err: 'ER_DATA_OUT_OF_RANGE',
    args: [column.column_name],
  });
}
