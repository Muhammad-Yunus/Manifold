import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema.ts';

declare global {
  var _manifoldPgPool: Pool | undefined;
}

export function isPostgresConfigured(): boolean {
  return Boolean(
    process.env.DB_HOST &&
      process.env.DB_NAME &&
      process.env.DB_USER &&
      process.env.DB_PASSWORD !== undefined
  );
}

export function getPgPool(): Pool | null {
  if (!isPostgresConfigured()) {
    return null;
  }

  if (!global._manifoldPgPool) {
    const port = Number(process.env.DB_PORT || '5432');
    const sslEnabled = process.env.DB_SSL === 'true';
    const rejectUnauthorized = process.env.DB_SSL_REJECT_UNAUTHORIZED === 'true';

    global._manifoldPgPool = new Pool({
      host: process.env.DB_HOST,
      port: Number.isFinite(port) ? port : 5432,
      user: process.env.DB_USER,
      password: process.env.DB_PASSWORD,
      database: process.env.DB_NAME,
      ssl: sslEnabled ? { rejectUnauthorized } : false,
      max: 10,
      connectionTimeoutMillis: 6000,
    });

    global._manifoldPgPool.on('error', (err) => {
      console.error('PostgreSQL pool idle client error:', err.message);
    });
  }

  return global._manifoldPgPool;
}

export function getDrizzleDb(): NodePgDatabase<typeof schema> | null {
  const pool = getPgPool();
  if (!pool) return null;
  return drizzle(pool, { schema });
}
