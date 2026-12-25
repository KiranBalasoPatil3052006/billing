import { defineConfig } from 'vitest/config';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const projectRoot = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  test: {
    environment: 'node',
    globals: true,
    env: {
      NODE_ENV: 'test',
      VITEST: 'true',
      AUTH_SECRET: 'test-auth-secret-key-min-32-chars-long!!',

    },
  },
  resolve: {
    alias: {
      '@': projectRoot,
      'next/server': 'vinext/shims/server',
      'next/headers': 'vinext/shims/headers',
    },
  },
});
