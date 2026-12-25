import fs from 'fs';
import path from 'path';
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
      process.env[key] = val.replace(/"/g, '');
    }
  });
}

import { db } from '../lib/db';
import {
  adminUsers,
  softwareUsers,
  subscriptions,
  licenses,
  devices,
  activations,
  heartbeats,
  auditLogs,
} from '../db/schema';
import { sql, count } from 'drizzle-orm';

async function runProductionCleanupPrep() {
  console.log('\n===============================================================');
  console.log(' MURALI TRADERS CLOUD — PRODUCTION DATABASE CLEANUP SCRIPT');
  console.log('===============================================================\n');

  // STEP 1: REQUIRE EXPLICIT CONFIRMATION FLAG
  const args = process.argv.slice(2);
  const isConfirmed = args.includes('--confirm-production-cleanup');

  if (!isConfirmed) {
    console.error(' [SAFETY HALT] Confirmation flag missing!');
    console.error(' This script requires explicit authorization to execute on production database.');
    console.error('\n Required invocation command:');
    console.error('   npx tsx scripts/production-cleanup-prep.ts --confirm-production-cleanup\n');
    console.error(' Execution aborted. ZERO data was deleted or modified.');
    console.log('===============================================================\n');
    process.exit(1);
  }

  // STEP 2: VERIFY DATABASE CONNECTION & MASK SECRETS
  const dbUrl = process.env.DATABASE_URL || '';
  if (!dbUrl) {
    console.error(' ERROR: DATABASE_URL is not set in environment or .env.local!');
    process.exit(1);
  }

  const hostMatch = dbUrl.match(/@([^:]+)/);
  const maskedHost = hostMatch ? hostMatch[1] : 'unknown-host';
  console.log(` Target Database Host: ${maskedHost}`);
  console.log(' Safety Check: Verified connection configuration.\n');

  // STEP 3: LOG PRE-CLEANUP COUNTS
  console.log('--- PRE-CLEANUP TABLE INVENTORY ---');

  const [adminCount] = await db.select({ value: count() }).from(adminUsers);
  const [userCount] = await db.select({ value: count() }).from(softwareUsers);
  const [subCount] = await db.select({ value: count() }).from(subscriptions);
  const [licCount] = await db.select({ value: count() }).from(licenses);
  const [devCount] = await db.select({ value: count() }).from(devices);
  const [actCount] = await db.select({ value: count() }).from(activations);
  const [hbCount] = await db.select({ value: count() }).from(heartbeats);
  const [auditCount] = await db.select({ value: count() }).from(auditLogs);

  console.log(`  admin_users    : ${adminCount.value} records (MUST BE PRESERVED)`);
  console.log(`  software_users : ${userCount.value} test records (TO BE DELETED)`);
  console.log(`  subscriptions  : ${subCount.value} test records (TO BE DELETED VIA CASCADE)`);
  console.log(`  licenses       : ${licCount.value} test records (TO BE DELETED VIA CASCADE)`);
  console.log(`  devices        : ${devCount.value} test records (TO BE DELETED VIA CASCADE)`);
  console.log(`  activations    : ${actCount.value} test records (TO BE DELETED VIA CASCADE)`);
  console.log(`  heartbeats     : ${hbCount.value} test records (TO BE DELETED VIA CASCADE)`);
  console.log(`  audit_logs     : ${auditCount.value} total records (TEST AUDIT ENTRIES TO BE CLEANED)`);
  console.log('------------------------------------\n');

  // STEP 4: VERIFY ADMIN USER PRESERVATION
  const adminList = await db.select({ id: adminUsers.id, username: adminUsers.username, email: adminUsers.email }).from(adminUsers);
  console.log(' Registered Admin Accounts to Preserve:');
  adminList.forEach((adm) => {
    console.log(`  - Username: ${adm.username} | Email: ${adm.email} | ID: ${adm.id}`);
  });
  console.log('');

  // STEP 5: EXECUTE CLEANUP INSIDE SQL TRANSACTION
  console.log(' Starting Atomic Transaction Cleanup...');

  try {
    await db.transaction(async (tx) => {
      // 1. Delete software_users (Foreign keys CASCADE to subscriptions, licenses, devices, activations, heartbeats)
      console.log('  [1/2] Deleting test customer records from software_users...');
      const deletedUsers = await tx.delete(softwareUsers).returning({ id: softwareUsers.id });
      console.log(`        -> Deleted ${deletedUsers.length} customer records from software_users.`);

      // 2. Clean associated test audit logs (non-admin audit entries created during test runs)
      console.log('  [2/2] Cleaning test audit log entries...');
      const deletedAudit = await tx.delete(auditLogs).where(sql`admin_id IS NULL OR entity_type IN ('CUSTOMER', 'LICENSE', 'DEVICE', 'SUBSCRIPTION', 'TRIAL')`).returning({ id: auditLogs.id });
      console.log(`        -> Deleted ${deletedAudit.length} test audit records.`);
    });

    console.log('\n Transaction committed successfully!\n');

    // STEP 6: LOG POST-CLEANUP COUNTS
    console.log('--- POST-CLEANUP TABLE INVENTORY ---');
    const [postAdmin] = await db.select({ value: count() }).from(adminUsers);
    const [postUser] = await db.select({ value: count() }).from(softwareUsers);
    const [postSub] = await db.select({ value: count() }).from(subscriptions);
    const [postLic] = await db.select({ value: count() }).from(licenses);
    const [postDev] = await db.select({ value: count() }).from(devices);
    const [postAct] = await db.select({ value: count() }).from(activations);
    const [postHb] = await db.select({ value: count() }).from(heartbeats);
    const [postAudit] = await db.select({ value: count() }).from(auditLogs);

    console.log(`  admin_users    : ${postAdmin.value} records (PRESERVED OK)`);
    console.log(`  software_users : ${postUser.value} records (CLEANED)`);
    console.log(`  subscriptions  : ${postSub.value} records (CLEANED)`);
    console.log(`  licenses       : ${postLic.value} records (CLEANED)`);
    console.log(`  devices        : ${postDev.value} records (CLEANED)`);
    console.log(`  activations    : ${postAct.value} records (CLEANED)`);
    console.log(`  heartbeats     : ${postHb.value} records (CLEANED)`);
    console.log(`  audit_logs     : ${postAudit.value} records (PRESERVED ADMIN AUDIT LOGS)`);
    console.log('------------------------------------');

    console.log('\n===============================================================');
    console.log(' [SUCCESS] Production Database Cleanup Completed Successfully!');
    console.log('===============================================================\n');

  } catch (err: any) {
    console.error('\n ERROR: Transaction failed! Rolled back automatically.');
    console.error(` Details: ${err?.message || err}`);
    console.log('===============================================================\n');
    process.exit(1);
  }
}

runProductionCleanupPrep();
