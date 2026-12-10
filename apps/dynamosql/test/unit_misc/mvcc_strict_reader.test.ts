import { expect } from 'chai';

import { readAttr } from '../../src/lib/engine/mvcc/storage';

describe('mvcc strict attribute reader', () => {
  it('returns the typed value when the attribute is present', () => {
    expect(readAttr({ n: { N: '7' } }, 't', 'n', 'N')).to.equal(7);
    expect(readAttr({ s: { S: 'x' } }, 't', 's', 'S')).to.equal('x');
    expect(
      readAttr({ b: { B: new Uint8Array([1]) } }, 't', 'b', 'B')
    ).to.deep.equal(new Uint8Array([1]));
  });

  it('throws when the item is missing', () => {
    expect(() => readAttr(undefined, 't', 'n', 'N')).to.throw(/missing/);
  });

  it('throws when the attribute is absent', () => {
    expect(() => readAttr({}, 't', 'n', 'N')).to.throw(/missing/);
  });

  it('throws when the attribute has a different type', () => {
    expect(() => readAttr({ n: { S: '7' } }, 't', 'n', 'N')).to.throw(
      /missing/
    );
    expect(() => readAttr({ s: { N: '7' } }, 't', 's', 'S')).to.throw(
      /missing/
    );
    expect(() => readAttr({ b: { S: 'x' } }, 't', 'b', 'B')).to.throw(
      /missing/
    );
  });

  it('throws when an N attribute is not a finite number', () => {
    expect(() =>
      readAttr({ n: { N: 'not-a-number' } }, 't', 'n', 'N')
    ).to.throw(/finite/);
    expect(() => readAttr({ n: { N: 'Infinity' } }, 't', 'n', 'N')).to.throw(
      /finite/
    );
  });
});
