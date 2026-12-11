import { randomUUID } from 'node:crypto';

import { createDynamoDB } from '../src/lib/dynamodb';

async function main() {
  const dynamodb = createDynamoDB({});
  const table = `probe_tx_${randomUUID().slice(0, 8)}`;

  await dynamodb.createTable({
    table,
    primary_key: [
      { name: 'k', type: 'N' },
      { name: 'v', type: 'N' },
    ],
  });
  await dynamodb.waitForTable(table, { max_ms: 120_000 });

  const insert = `INSERT INTO "${table}" VALUE {'k': 1, 'v': 1}`;
  await dynamodb.transactionQL([insert]);

  try {
    await dynamodb.transactionQL([insert]);
    console.log('duplicate insert: no error');
  } catch (err) {
    const name = err instanceof Error ? err.name : typeof err;
    const message = err instanceof Error ? err.message : String(err);
    console.log('duplicate insert error:', name, message);
  }

  await dynamodb.deleteTable(table);
}

main().catch((err: unknown) => {
  console.error(err);
  process.exitCode = 1;
});
