import { pgTable, varchar, text, timestamp, integer, boolean, uuid, index } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

// TABLE 1: admin_users
export const adminUsers = pgTable('admin_users', {
  id: uuid('id').defaultRandom().primaryKey(),
  name: varchar('name', { length: 255 }).notNull(),
  email: varchar('email', { length: 255 }).notNull().unique(),
  username: varchar('username', { length: 100 }).notNull().unique(),
  passwordHash: text('password_hash').notNull(),
  role: varchar('role', { length: 50 }).notNull().default('ADMIN'), // SUPER_ADMIN, ADMIN, SUPPORT
  status: varchar('status', { length: 50 }).notNull().default('ACTIVE'), // ACTIVE, DISABLED
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
  lastLoginAt: timestamp('last_login_at'),
});

// TABLE 2: software_users (Customers using Murali Traders desktop software)
export const softwareUsers = pgTable('software_users', {
  id: uuid('id').defaultRandom().primaryKey(),
  customerCode: varchar('customer_code', { length: 50 }).notNull().unique(),
  name: varchar('name', { length: 255 }).notNull(),
  email: varchar('email', { length: 255 }).notNull(),
  phone: varchar('phone', { length: 50 }).notNull(),
  companyName: varchar('company_name', { length: 255 }).notNull(),
  address: text('address'),
  status: varchar('status', { length: 50 }).notNull().default('ACTIVE'), // ACTIVE, SUSPENDED, DEACTIVATED
  notes: text('notes'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// TABLE 3: subscriptions
export const subscriptions = pgTable('subscriptions', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull().references(() => softwareUsers.id, { onDelete: 'cascade' }),
  planName: varchar('plan_name', { length: 100 }).notNull(),
  planType: varchar('plan_type', { length: 50 }).notNull(), // TRIAL, MONTHLY, QUARTERLY, YEARLY, LIFETIME
  status: varchar('status', { length: 50 }).notNull().default('ACTIVE'), // ACTIVE, EXPIRED, CANCELLED, SUSPENDED
  startsAt: timestamp('starts_at').defaultNow().notNull(),
  expiresAt: timestamp('expires_at'),
  autoRenew: boolean('auto_renew').default(false).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
}, (table) => ({
  idxSubscriptionsUserId: index('idx_subscriptions_user_id').on(table.userId),
  idxSubscriptionsExpiresAt: index('idx_subscriptions_expires_at').on(table.expiresAt),
}));

// TABLE 4: licenses
export const licenses = pgTable('licenses', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull().references(() => softwareUsers.id, { onDelete: 'cascade' }),
  licenseKey: varchar('license_key', { length: 100 }).notNull().unique(),
  licenseType: varchar('license_type', { length: 50 }).notNull(), // TRIAL, SUBSCRIPTION, LIFETIME
  status: varchar('status', { length: 50 }).notNull().default('ACTIVE'), // ACTIVE, EXPIRED, REVOKED, SUSPENDED, PENDING
  maxDevices: integer('max_devices').default(1).notNull(),
  activatedDevices: integer('activated_devices').default(0).notNull(),
  issuedAt: timestamp('issued_at').defaultNow().notNull(),
  expiresAt: timestamp('expires_at'),
  lastValidatedAt: timestamp('last_validated_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
}, (table) => ({
  idxLicensesKey: index('idx_licenses_key').on(table.licenseKey),
  idxLicensesUserId: index('idx_licenses_user_id').on(table.userId),
  idxLicensesStatus: index('idx_licenses_status').on(table.status),
  idxLicensesExpiresAt: index('idx_licenses_expires_at').on(table.expiresAt),
}));

// TABLE 5: devices
export const devices = pgTable('devices', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull().references(() => softwareUsers.id, { onDelete: 'cascade' }),
  licenseId: uuid('license_id').references(() => licenses.id, { onDelete: 'set null' }),
  deviceFingerprint: varchar('device_fingerprint', { length: 255 }).notNull().unique(),
  deviceName: varchar('device_name', { length: 255 }).notNull(),
  osName: varchar('os_name', { length: 100 }),
  osVersion: varchar('os_version', { length: 100 }),
  appVersion: varchar('app_version', { length: 50 }),
  ipAddress: varchar('ip_address', { length: 100 }),
  status: varchar('status', { length: 50 }).notNull().default('OFFLINE'), // ONLINE, OFFLINE, BLOCKED, DEACTIVATED
  firstSeenAt: timestamp('first_seen_at').defaultNow().notNull(),
  lastSeenAt: timestamp('last_seen_at').defaultNow().notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
}, (table) => ({
  idxDevicesFingerprint: index('idx_devices_fingerprint').on(table.deviceFingerprint),
  idxDevicesUserId: index('idx_devices_user_id').on(table.userId),
  idxDevicesLicenseId: index('idx_devices_license_id').on(table.licenseId),
  idxDevicesLastSeen: index('idx_devices_last_seen').on(table.lastSeenAt),
}));

// TABLE 6: activations
export const activations = pgTable('activations', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull().references(() => softwareUsers.id, { onDelete: 'cascade' }),
  licenseId: uuid('license_id').notNull().references(() => licenses.id, { onDelete: 'cascade' }),
  deviceId: uuid('device_id').notNull().references(() => devices.id, { onDelete: 'cascade' }),
  activationKeyUsed: varchar('activation_key_used', { length: 100 }).notNull(),
  activatedAt: timestamp('activated_at').defaultNow().notNull(),
  deactivatedAt: timestamp('deactivated_at'),
  status: varchar('status', { length: 50 }).notNull().default('ACTIVE'), // ACTIVE, DEACTIVATED, REVOKED
  ipAddress: varchar('ip_address', { length: 100 }),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// TABLE 7: heartbeats
export const heartbeats = pgTable('heartbeats', {
  id: uuid('id').defaultRandom().primaryKey(),
  deviceId: uuid('device_id').notNull().references(() => devices.id, { onDelete: 'cascade' }),
  licenseId: uuid('license_id').references(() => licenses.id, { onDelete: 'set null' }),
  ipAddress: varchar('ip_address', { length: 100 }),
  appVersion: varchar('app_version', { length: 50 }),
  status: varchar('status', { length: 50 }).default('OK'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
}, (table) => ({
  idxHeartbeatsDeviceId: index('idx_heartbeats_device_id').on(table.deviceId),
  idxHeartbeatsCreatedAt: index('idx_heartbeats_created_at').on(table.createdAt),
}));

// TABLE 8: audit_logs
export const auditLogs = pgTable('audit_logs', {
  id: uuid('id').defaultRandom().primaryKey(),
  adminId: uuid('admin_id').references(() => adminUsers.id, { onDelete: 'set null' }),
  action: varchar('action', { length: 100 }).notNull(),
  entityType: varchar('entity_type', { length: 100 }),
  entityId: varchar('entity_id', { length: 255 }),
  description: text('description').notNull(),
  ipAddress: varchar('ip_address', { length: 100 }),
  createdAt: timestamp('created_at').defaultNow().notNull(),
}, (table) => ({
  idxAuditAdminId: index('idx_audit_admin_id').on(table.adminId),
  idxAuditCreatedAt: index('idx_audit_created_at').on(table.createdAt),
}));
