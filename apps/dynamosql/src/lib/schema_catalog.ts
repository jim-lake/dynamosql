import { COLLATIONS } from '../constants/mysql';

export interface TableEntry {
  table: string;
  tableEngine: string;
}
export interface SchemaEntry {
  database: string;
  collation: COLLATIONS;
  createdLocal: boolean;
  tables: Map<string, TableEntry>;
}

export interface SchemaCatalog {
  schemaMap: Map<string, SchemaEntry>;
  engineVersion: Map<string, number>;
}

export function createSchemaCatalog(): SchemaCatalog {
  return {
    schemaMap: new Map<string, SchemaEntry>([
      [
        '_dynamodb',
        {
          database: '_dynamodb',
          collation: COLLATIONS.UTF8MB4_0900_BIN,
          createdLocal: true,
          tables: new Map(),
        },
      ],
      [
        'information_schema',
        {
          database: 'information_schema',
          collation: COLLATIONS.UTF8MB4_0900_AI_CI,
          createdLocal: true,
          tables: new Map(),
        },
      ],
      [
        'performance_schema',
        {
          database: 'performance_schema',
          collation: COLLATIONS.UTF8MB4_0900_AI_CI,
          createdLocal: true,
          tables: new Map(),
        },
      ],
    ]),
    engineVersion: new Map<string, number>(),
  };
}

const g_schemaCatalogs = new Map<string, SchemaCatalog>();

export function getSchemaCatalog(
  clientKey: string | undefined,
  transactionDomain: string
): SchemaCatalog {
  if (clientKey === undefined) {
    return createSchemaCatalog();
  }
  const key = `${clientKey}\u0000${transactionDomain}`;
  let catalog = g_schemaCatalogs.get(key);
  if (catalog === undefined) {
    catalog = createSchemaCatalog();
    g_schemaCatalogs.set(key, catalog);
  }
  return catalog;
}
