import { expect } from 'chai';
import { addUnitTest } from '../unit_helper';

async function currentAccount(conn: any): Promise<string[]> {
  const rows = await queryAsync(conn, 'SELECT CURRENT_USER() AS u');
  const account = String(rows[0]?.u);
  const at = account.lastIndexOf('@');
  return [account.slice(0, at), account.slice(at + 1)];
}

function queryAsync(conn: any, sql: string): Promise<any[]> {
  return new Promise((resolve, reject) => {
    conn.query(sql, (err: unknown, result: any[]) =>
      err ? reject(err) : resolve(result)
    );
  });
}

describe('SHOW GRANTS', () => {
  addUnitTest(
    'SHOW GRANTS FOR CURRENT_USER() returns the same shape as bare SHOW GRANTS',
    async (mod, config) => {
      const conn = mod.createConnection(config);
      try {
        const rows = await queryAsync(conn, 'SHOW GRANTS FOR CURRENT_USER()');
        expect(rows).to.have.lengthOf(3);
        const columns = Object.keys(rows[0]);
        expect(columns).to.have.lengthOf(1);
        const column = String(columns[0]);
        expect(column).to.match(/^Grants for .+@.+$/);
        for (const row of rows) {
          expect(row[column]).to.be.a('string');
          expect(row[column]).to.match(/^GRANT /);
        }
      } finally {
        conn.destroy();
      }
    }
  );
  addUnitTest(
    'SHOW GRANTS returns one Grants for user@host column',
    async (mod, config) => {
      const conn = mod.createConnection(config);
      try {
        const rows = await queryAsync(conn, 'SHOW GRANTS');
        expect(rows).to.have.lengthOf(3);
        const columns = Object.keys(rows[0]);
        expect(columns).to.have.lengthOf(1);
        const column = String(columns[0]);
        expect(column).to.match(/^Grants for .+@.+$/);
        for (const row of rows) {
          expect(row[column]).to.be.a('string');
          expect(row[column]).to.match(/^GRANT /);
        }
      } finally {
        conn.destroy();
      }
    }
  );
  addUnitTest(
    'SHOW GRANTS FOR the connected account matches bare SHOW GRANTS',
    async (mod, config) => {
      const conn = mod.createConnection(config);
      try {
        const expected = await queryAsync(conn, 'SHOW GRANTS');
        const [user, host] = await currentAccount(conn);
        for (const target of [
          `'${user}'@'${host}'`,
          `\`${user}\`@\`${host}\``,
          'CURRENT_USER',
        ]) {
          const rows = await queryAsync(conn, `SHOW GRANTS FOR ${target}`);
          expect(rows, target).to.deep.equal(expected);
        }
      } finally {
        conn.destroy();
      }
    }
  );
  addUnitTest(
    'SHOW GRANTS FOR another account returns ER_NONEXISTING_GRANT',
    async (mod, config) => {
      const conn = mod.createConnection(config);
      try {
        const [user] = await currentAccount(conn);
        for (const target of [
          `'nobody_dynamosql_test'@'%'`,
          `'nobody_dynamosql_test'@'localhost'`,
          `'${user}'@'no-such-host.invalid'`,
        ]) {
          let code: unknown = null;
          try {
            await queryAsync(conn, `SHOW GRANTS FOR ${target}`);
          } catch (e: unknown) {
            code = (e as { code?: unknown }).code;
          }
          expect(code, target).to.equal('ER_NONEXISTING_GRANT');
        }
      } finally {
        conn.destroy();
      }
    }
  );
});
