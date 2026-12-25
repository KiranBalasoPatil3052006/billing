export interface SubscriptionStatusInfo {
  isExpired: boolean;
  remainingDays: number;
  statusLabel: string;
}

export function getSubscriptionStatus(expiresAt: Date | null, currentStatus: string): SubscriptionStatusInfo {
  if (currentStatus === 'SUSPENDED' || currentStatus === 'CANCELLED') {
    return {
      isExpired: true,
      remainingDays: 0,
      statusLabel: currentStatus,
    };
  }

  if (!expiresAt) {
    return {
      isExpired: false,
      remainingDays: 9999,
      statusLabel: 'ACTIVE',
    };
  }

  const now = new Date();
  const diffTime = expiresAt.getTime() - now.getTime();
  const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

  if (diffDays <= 0) {
    return {
      isExpired: true,
      remainingDays: 0,
      statusLabel: 'EXPIRED',
    };
  }

  return {
    isExpired: false,
    remainingDays: diffDays,
    statusLabel: currentStatus,
  };
}
