export function isDeviceOnline(lastSeenAt: Date | null | undefined, dbStatus: string): boolean {
  if (dbStatus === 'BLOCKED' || dbStatus === 'DEACTIVATED') {
    return false;
  }
  if (!lastSeenAt) return false;
  const thirtyMinutesAgo = Date.now() - 30 * 60 * 1000;
  return new Date(lastSeenAt).getTime() >= thirtyMinutesAgo;
}

export function computeDeviceStatus(lastSeenAt: Date | null | undefined, dbStatus: string): 'ONLINE' | 'OFFLINE' | 'BLOCKED' | 'DEACTIVATED' {
  if (dbStatus === 'BLOCKED') return 'BLOCKED';
  if (dbStatus === 'DEACTIVATED') return 'DEACTIVATED';
  return isDeviceOnline(lastSeenAt, dbStatus) ? 'ONLINE' : 'OFFLINE';
}
