import { expect } from 'chai';
import {
  escapeIdentifier,
  namespacePartiQL,
} from '../../src/tools/dynamodb_helper';

describe('dynamodb_helper escapeIdentifier', () => {
  it('wraps an empty name in double quotes', () => {
    expect(escapeIdentifier('')).to.equal('""');
  });

  it('wraps a name with no quotes in double quotes', () => {
    expect(escapeIdentifier('foo')).to.equal('"foo"');
  });

  it('doubles every embedded double quote', () => {
    expect(escapeIdentifier('a"b')).to.equal('"a""b"');
    expect(escapeIdentifier('"a""b"')).to.equal('"""a""""b"""');
  });
});

describe('dynamodb_helper namespacePartiQL', () => {
  it('returns the statement unchanged without a namespace', () => {
    expect(namespacePartiQL('SELECT * FROM foo', '')).to.equal(
      'SELECT * FROM foo'
    );
  });

  it('prefixes unquoted names after FROM, INTO, UPDATE and DELETE FROM', () => {
    expect(namespacePartiQL('SELECT * FROM foo', 'ns_')).to.equal(
      'SELECT * FROM "ns_foo"'
    );
    expect(namespacePartiQL('INSERT INTO foo VALUE {}', 'ns_')).to.equal(
      'INSERT INTO "ns_foo" VALUE {}'
    );
    expect(namespacePartiQL('UPDATE foo SET a = 1', 'ns_')).to.equal(
      'UPDATE "ns_foo" SET a = 1'
    );
    expect(namespacePartiQL('DELETE FROM foo WHERE a = 1', 'ns_')).to.equal(
      'DELETE FROM "ns_foo" WHERE a = 1'
    );
  });

  it('prefixes quoted names after FROM, INTO, UPDATE and DELETE FROM', () => {
    expect(namespacePartiQL('SELECT * FROM "foo"', 'ns_')).to.equal(
      'SELECT * FROM "ns_foo"'
    );
    expect(namespacePartiQL('UPDATE `foo` SET a = 1', 'ns_')).to.equal(
      'UPDATE "ns_foo" SET a = 1'
    );
    expect(namespacePartiQL('DELETE FROM "foo" WHERE a = 1', 'ns_')).to.equal(
      'DELETE FROM "ns_foo" WHERE a = 1'
    );
  });

  it('leaves a string literal that contains a keyword and a name alone', () => {
    expect(
      namespacePartiQL("SELECT 'from x' FROM foo WHERE a = 'UPDATE y'", 'ns_')
    ).to.equal(`SELECT 'from x' FROM "ns_foo" WHERE a = 'UPDATE y'`);
  });

  it('leaves a string literal with an escaped quote alone', () => {
    expect(namespacePartiQL("SELECT 'it''s from x' FROM foo", 'ns_')).to.equal(
      `SELECT 'it''s from x' FROM "ns_foo"`
    );
  });

  it('prefixes every table in a multi-statement list', () => {
    expect(
      namespacePartiQL(
        'SELECT * FROM a; UPDATE b SET c = 1; DELETE FROM d WHERE e = 2',
        'ns_'
      )
    ).to.equal(
      'SELECT * FROM "ns_a"; UPDATE "ns_b" SET c = 1; DELETE FROM "ns_d" WHERE e = 2'
    );
  });
});
