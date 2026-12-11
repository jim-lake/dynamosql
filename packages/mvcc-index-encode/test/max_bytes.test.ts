import { expect } from 'chai';
import { describe, it } from 'mocha';

import { canonicalString } from '../src/canonical_string';
import { COLLATION_NAMES } from '../src/collations';
import { getCanonicalBytes, getWeightStringBytes } from '../src/max_bytes';
import { weightString } from '../src/weight_string';

const ASCII_SAMPLES = ['', ' ', 'a', 'Az ~', '\u007f\u0000'];
const UNICODE_SAMPLES = [
  ...ASCII_SAMPLES,
  'ࠀ',
  '⁗',
  '㌮',
  'ﷺ\u{1f1a9}',
  '㉼ﷺ',
  'ẹ́',
  '\u{10ffff}',
  '퟿',
];

describe('max byte bounds', () => {
  for (const collation of COLLATION_NAMES) {
    const samples = collation.startsWith('ascii')
      ? ASCII_SAMPLES
      : UNICODE_SAMPLES;
    it(`bounds every ${collation} key by its scalar count`, () => {
      for (const sample of samples) {
        for (let repeat = 0; repeat < 40; repeat += 13) {
          const text = sample.repeat(repeat);
          const scalars = Array.from(text).length;
          expect(weightString(text, collation).length).to.be.at.most(
            getWeightStringBytes(collation, scalars)
          );
          expect(
            Buffer.byteLength(canonicalString(text, collation), 'utf8')
          ).to.be.at.most(getCanonicalBytes(collation, scalars));
        }
      }
    });
    it(`grows ${collation} bounds with length`, () => {
      for (let length = 0; length < 50; length++) {
        expect(getWeightStringBytes(collation, length + 1)).to.be.above(
          getWeightStringBytes(collation, length)
        );
        expect(getCanonicalBytes(collation, length + 1)).to.be.above(
          getCanonicalBytes(collation, length)
        );
      }
    });
  }
});
