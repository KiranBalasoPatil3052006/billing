import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Load .env.local if present
const envLocalPath = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../.env.local');
if (fs.existsSync(envLocalPath)) {
  const envContent = fs.readFileSync(envLocalPath, 'utf8');
  envContent.split(/\r?\n/).forEach((line) => {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) return;
    const idx = trimmed.indexOf('=');
    if (idx !== -1) {
      const key = trimmed.substring(0, idx).trim();
      let val = trimmed.substring(idx + 1).trim();
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1);
      }
      process.env[key] = val.replace(/"/g, ''); // strip internal quotes
    }
  });
}

import { eq } from 'drizzle-orm';

async function initAdmin() {
  // Load these only after .env.local has been applied. lib/db.ts reads DATABASE_URL at module load time.
  const [{ db }, { adminUsers }, { hashPassword }] = await Promise.all([
    import('../lib/db.js'),
    import('../db/schema.js'),
    import('../lib/auth.js'),
  ]);

  const email = process.env.ADMIN_INITIAL_EMAIL || 'admin@muralitraders.com';
  const username = process.env.ADMIN_INITIAL_USERNAME || 'admin';
  const rawPassword = process.env.ADMIN_INITIAL_PASSWORD || 'ChangeMeInProduction!2026';
  const reset = process.argv.includes('--reset');

  console.log(`Checking super admin account: ${username} (${email.replace(/(?<=.{2}).(?=.*@)/g, '*')})...`);

  const existing = await db.select().from(adminUsers).where(eq(adminUsers.username, username)).limit(1);

  if (existing.length > 0) {
    if (reset) {
      const hashedPassword = await hashPassword(rawPassword);
      await db.update(adminUsers).set({ passwordHash: hashedPassword, updatedAt: new Date() }).where(eq(adminUsers.username, username));
      console.log(`Successfully reset the password for Super Admin user "${username}".`);
      return;
    }
    console.log(`Admin user "${username}" already exists. Skipping initialization.`);
    return;
  }

  const hashedPassword = await hashPassword(rawPassword);

  await db.insert(adminUsers).values({
    name: 'Super Administrator',
    email,
    username,
    passwordHash: hashedPassword,
    role: 'SUPER_ADMIN',
    status: 'ACTIVE',
  });

  console.log(`Successfully created Super Admin user "${username}".`);
}

initAdmin().catch((err) => {
  console.error('Error initializing admin user:', err);
  process.exit(1);
});
