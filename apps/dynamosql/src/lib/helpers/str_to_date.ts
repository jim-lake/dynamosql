const SUPPORTED_SPECIFIERS = new Set([
  'Y',
  'y',
  'm',
  'c',
  'M',
  'b',
  'd',
  'e',
  'W',
  'a',
  'j',
  'H',
  'k',
  'h',
  'I',
  'l',
  'i',
  's',
  'S',
  'f',
  'p',
  '%',
]);
const DATE_SPECIFIERS = new Set([
  'Y',
  'y',
  'm',
  'c',
  'M',
  'b',
  'd',
  'e',
  'W',
  'a',
  'j',
]);
const EXPANDED_SPECIFIERS = new Map<string, string[]>([
  ['T', ['%H', ':', '%i', ':', '%S']],
  ['r', ['%h', ':', '%i', ':', '%S', ' ', '%p']],
]);
const NUMERIC_WIDTHS = new Map<string, number>([
  ['Y', 4],
  ['y', 2],
  ['m', 2],
  ['c', 2],
  ['d', 2],
  ['e', 2],
  ['H', 2],
  ['k', 2],
  ['h', 2],
  ['I', 2],
  ['l', 2],
  ['i', 2],
  ['s', 2],
  ['S', 2],
  ['j', 3],
  ['f', 6],
]);
const MONTH_NAMES = [
  'january',
  'february',
  'march',
  'april',
  'may',
  'june',
  'july',
  'august',
  'september',
  'october',
  'november',
  'december',
];
const WEEKDAY_NAMES = [
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
  'sunday',
];
const DAY_SECONDS = 86400;

export interface StrToDateShape {
  kind: 'DATE' | 'TIME' | 'DATETIME';
  hasFraction: boolean;
}

export interface StrToDateValue {
  kind: StrToDateShape['kind'];
  hasFraction: boolean;
  seconds: number;
  fraction: number;
  complete: boolean;
}

interface StrToDateParts {
  year?: number;
  dayOfYear?: number;
  month?: number;
  day?: number;
  hour?: number;
  hour12?: boolean;
  meridiem?: 'AM' | 'PM';
  minute?: number;
  second?: number;
  fraction?: number;
}

export function strToDateLiteralFormat(arg: unknown): string | undefined {
  const literal = arg as { type?: string; value?: unknown } | undefined;
  const isString =
    literal?.type === 'single_quote_string' ||
    literal?.type === 'double_quote_string';
  return isString ? String(literal.value) : undefined;
}

export function tokenizeStrToDateFormat(format: string): string[] | null {
  const tokens: string[] = [];
  for (let i = 0; i < format.length; i++) {
    const char = format.charAt(i);
    if (char !== '%') {
      tokens.push(char);
      continue;
    }
    const spec = format.charAt(++i);
    const expanded = EXPANDED_SPECIFIERS.get(spec);
    if (expanded) {
      tokens.push(...expanded);
    } else if (SUPPORTED_SPECIFIERS.has(spec)) {
      tokens.push(`%${spec}`);
    } else {
      return null;
    }
  }
  return tokens;
}

export function strToDateShape(tokens: string[]): StrToDateShape {
  let hasDate = false;
  let hasTime = false;
  let hasFraction = false;
  for (const token of tokens) {
    if (token.length !== 2) {
      continue;
    }
    const spec = token.charAt(1);
    if (spec === 'f') {
      hasFraction = true;
    }
    if (DATE_SPECIFIERS.has(spec)) {
      hasDate = true;
    } else if (spec !== '%') {
      hasTime = true;
    }
  }
  let kind: StrToDateShape['kind'] = 'DATETIME';
  if (hasDate && !hasTime) {
    kind = 'DATE';
  } else if (hasTime && !hasDate) {
    kind = 'TIME';
  }
  return { kind, hasFraction };
}

function dayNumber(year: number, monthIndex: number, day: number): number {
  const date = new Date(0);
  date.setUTCFullYear(year, monthIndex, day);
  return Math.floor(date.getTime() / 1000 / DAY_SECONDS);
}

export function strToDateValue(
  text: string,
  tokens: string[]
): StrToDateValue | null {
  const shape = strToDateShape(tokens);
  const parts: StrToDateParts = {};
  let pos = 0;
  for (const token of tokens) {
    if (token === ' ') {
      while (text.charAt(pos) === ' ') {
        pos++;
      }
      continue;
    }
    if (token.length === 1) {
      if (text.charAt(pos) !== token) {
        return null;
      }
      pos++;
      continue;
    }
    const spec = token.charAt(1);
    if (spec === '%') {
      if (text.charAt(pos) !== '%') {
        return null;
      }
      pos++;
      continue;
    }
    while (text.charAt(pos) === ' ') {
      pos++;
    }
    if (spec === 'p') {
      const meridiem = text.slice(pos, pos + 2).toUpperCase();
      if (meridiem !== 'AM' && meridiem !== 'PM') {
        return null;
      }
      parts.meridiem = meridiem;
      pos += 2;
      continue;
    }
    if ('MbWa'.includes(spec)) {
      const word = (/^[a-z]+/i.exec(text.slice(pos))?.[0] ?? '').toLowerCase();
      const names = spec === 'M' || spec === 'b' ? MONTH_NAMES : WEEKDAY_NAMES;
      let index = names.findIndex((name) => name.startsWith(word));
      if (spec === 'a') {
        index = names.findIndex((name) => name.slice(0, 3) === word);
      } else if (spec === 'b') {
        index = names.findIndex(
          (name) => word.length <= 3 && name.startsWith(word)
        );
      }
      if (word === '' || index < 0) {
        return null;
      }
      if (spec === 'M' || spec === 'b') {
        parts.month = index + 1;
      }
      pos += word.length;
      continue;
    }
    const digits =
      /^\d*/.exec(
        text.slice(pos, pos + (NUMERIC_WIDTHS.get(spec) ?? 0))
      )?.[0] ?? '';
    if (digits === '') {
      return null;
    }
    pos += digits.length;
    const value = Number(digits);
    switch (spec) {
      case 'Y':
        parts.year = value;
        break;
      case 'y':
        parts.year = value < 70 ? 2000 + value : 1900 + value;
        break;
      case 'm':
      case 'c':
        parts.month = value;
        break;
      case 'd':
      case 'e':
        parts.day = value;
        break;
      case 'H':
      case 'k':
        parts.hour = value;
        break;
      case 'h':
      case 'I':
      case 'l':
        parts.hour = value;
        parts.hour12 = true;
        break;
      case 'i':
        parts.minute = value;
        break;
      case 's':
      case 'S':
        parts.second = value;
        break;
      case 'j':
        parts.dayOfYear = value;
        break;
      case 'f':
        parts.fraction = Number(`0.${digits}`);
        break;
    }
  }

  let hour = parts.hour ?? 0;
  if (parts.hour12 && parts.meridiem === 'PM' && hour < 12) {
    hour += 12;
  } else if (parts.hour12 && parts.meridiem === 'AM' && hour === 12) {
    hour = 0;
  }
  const minute = parts.minute ?? 0;
  const second = parts.second ?? 0;
  if (hour > 23 || minute > 59 || second > 59) {
    return null;
  }
  let seconds = hour * 3600 + minute * 60 + second;

  if (shape.kind !== 'TIME') {
    const { year, month, day, dayOfYear } = parts;
    if (year === undefined || year === 0) {
      return null;
    }
    let days: number;
    if (dayOfYear !== undefined) {
      if (dayOfYear < 1) {
        return null;
      }
      days = dayNumber(year, 0, 1) + dayOfYear - 1;
    } else {
      if (month === undefined || day === undefined) {
        return null;
      }
      if (month < 1 || month > 12) {
        return null;
      }
      const first = dayNumber(year, month - 1, 1);
      const daysInMonth = dayNumber(year, month, 0) - first + 1;
      if (day < 1 || day > daysInMonth) {
        return null;
      }
      days = first + day - 1;
    }
    seconds += days * DAY_SECONDS;
  }

  return {
    ...shape,
    seconds,
    fraction: parts.fraction ?? 0,
    complete: text.slice(pos).trim() === '',
  };
}
