import { neon, neonConfig } from '@neondatabase/serverless';
import { drizzle } from 'drizzle-orm/neon-http';
import * as schema from '@/db/schema';

// Disable fetch caching for Neon serverless queries
neonConfig.fetchConnectionCache = false;
neonConfig.fetchFunction = (url: any, options: any) => fetch(url, { ...options, cache: 'no-store' });

const isTestEnvironment = process.env.NODE_ENV === 'test' || process.env.VITEST === 'true';

let rawConnectionString = '';

if (isTestEnvironment) {
  // In test environment, ONLY allow explicit TEST_DATABASE_URL
  rawConnectionString = process.env.TEST_DATABASE_URL || '';
  if (rawConnectionString) {
    // Safety check: ensure TEST_DATABASE_URL does not point to production Neon database
    if (
      rawConnectionString.includes('ep-bitter-hall-az7y4idu') ||
      (process.env.DATABASE_URL && rawConnectionString === process.env.DATABASE_URL)
    ) {
      throw new Error(
        'SAFETY GUARD ACTIVATED: TEST_DATABASE_URL is configured with the production database URL! Tests are refused to prevent production data corruption.'
      );
    }
  }
} else {
  rawConnectionString = process.env.DATABASE_URL || '';
}

const connectionString = (rawConnectionString || 'postgresql://placeholder:placeholder@localhost:5432/placeholder').replace(/"/g, '');

const sql = neon(connectionString);

export const db = drizzle(sql, { schema });
