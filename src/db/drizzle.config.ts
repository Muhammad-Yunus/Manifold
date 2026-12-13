import 'dotenv/config';
import { defineConfig } from 'drizzle-kit';

const host = process.env.DB_HOST || '127.0.0.1';
const port = Number(process.env.DB_PORT || '5432');
const user = process.env.DB_USER || 'manifold_admin';
const password = process.env.DB_PASSWORD || '';
const database = process.env.DB_NAME || 'manifold_studio';
const sslEnabled = process.env.DB_SSL === 'true';
const rejectUnauthorized = process.env.DB_SSL_REJECT_UNAUTHORIZED === 'true';

export default defineConfig({
  schema: './src/db/schema.ts',
  out: './drizzle',
  dialect: 'postgresql',
  schemaFilter: ['public'],
  dbCredentials: {
    host,
    port,
    user,
    password,
    database,
    ssl: sslEnabled ? { rejectUnauthorized } : false,
  },
  verbose: true,
});
