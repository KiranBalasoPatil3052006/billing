import { defineConfig } from 'drizzle-kit';

const rawUrl = process.env.DATABASE_URL || '';
const url = rawUrl.replace(/"/g, '');

export default defineConfig({
  schema: './db/schema.ts',
  out: './db/migrations',
  dialect: 'postgresql',
  dbCredentials: {
    url,
  },
});
