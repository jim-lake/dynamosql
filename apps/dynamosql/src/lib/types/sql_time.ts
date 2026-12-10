import { roundDecimalText } from '../helpers/sql_conversion';
import { offsetAtTime } from '../helpers/timezone';

import { SQLDateTime } from './sql_datetime';

const MINUTE = 60;
const HOUR = MINUTE * 60;
const DAY = 24 * HOUR;
export const MAX_TIME_SECONDS = 838 * HOUR + 59 * MINUTE + 59;

export interface SQLTimeConstructorParams {
  time: number;
  decimals?: number;
  timeZone?: string;
}
interface SQLTimeToStringParams {
  decimals?: number;
  timeZone?: string;
}
export class SQLTime {
  private readonly _time: number;
  private readonly _decimals: number;

  constructor(params: SQLTimeConstructorParams) {
    this._decimals = params.decimals ?? 0;
    const rounded =
      params.decimals === undefined || params.time === 0
        ? params.time
        : roundDecimalText(params.time, params.decimals);
    if (Math.abs(rounded) > MAX_TIME_SECONDS) {
      this._time = Math.sign(rounded) * MAX_TIME_SECONDS;
    } else {
      this._time = rounded;
    }
  }
  getType(): string {
    return 'time';
  }
  getTime(): number {
    return this._time;
  }
  getFraction(): number {
    return this._time % 1;
  }
  getDecimals(): number {
    return this._decimals;
  }
  toString(params?: SQLTimeToStringParams): string {
    if (isNaN(this._time)) {
      return '';
    } else {
      let seconds = this._time;
      if (params?.timeZone) {
        const remainder = seconds - (seconds % (24 * 60 * 60));
        seconds -= remainder;
        seconds += offsetAtTime(params.timeZone, Date.now() / 1000) ?? 0;
        seconds = seconds % (24 * 60 * 60);
        seconds += remainder;
      }

      const neg = seconds < 0 || Object.is(this._time, -0) ? '-' : '';
      if (neg) {
        seconds = -seconds;
      }
      const decimals = Math.min(params?.decimals ?? this._decimals, 6);
      const final_seconds = seconds % 60;
      let ret_secs = final_seconds.toFixed(decimals);
      if (ret_secs.startsWith('60')) {
        // seconds overflowed on rounding and printing, carry and correct
        ret_secs = '0' + ret_secs.slice(1);
        seconds += 60;
      }

      const hours = Math.floor(seconds / HOUR);
      seconds -= hours * HOUR;
      const minutes = Math.floor(seconds / MINUTE);

      if (ret_secs.length < (decimals > 0 ? decimals + 3 : 2)) {
        ret_secs = '0' + ret_secs;
      }
      return `${neg}${_pad(hours)}:${_pad(minutes)}:${ret_secs}`;
    }
  }
  toSQLDateTime(decimals?: number): SQLDateTime {
    const now = Date.now() / 1000;
    const time = now - (now % DAY) + this._time;
    return new SQLDateTime({ time, decimals: decimals ?? this._decimals });
  }
  toNumber(): number {
    let seconds = Math.abs(this._time);
    const hours = Math.floor(seconds / HOUR);
    seconds -= hours * HOUR;
    const minutes = Math.floor(seconds / MINUTE);
    seconds -= minutes * MINUTE;
    const magnitude = hours * 10000 + minutes * 100 + seconds;
    return this._time < 0 ? -magnitude : magnitude;
  }
  gt(other: SQLTime): boolean {
    return this._time > other.getTime();
  }
}
export function createSQLTime(
  params: SQLTimeConstructorParams
): SQLTime | null {
  if (isNaN(params.time)) {
    return null;
  } else {
    return new SQLTime(params);
  }
}
function _pad(num: number): string {
  return (num < 10 ? '0' : '') + num;
}
