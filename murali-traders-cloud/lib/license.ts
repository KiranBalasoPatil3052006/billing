import crypto from 'crypto';

/**
 * Format: MT-XXXX-XXXX-XXXX-XXXX
 * Example: MT-7K29-F8X2-PQ4M-Z91A
 */
export function generateLicenseKey(): string {
  const chars = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'; // Exclude confusing chars 0,1,O,I
  const getRandomChunk = (length: number) => {
    let result = '';
    const randomBytes = crypto.randomBytes(length);
    for (let i = 0; i < length; i++) {
      result += chars[randomBytes[i] % chars.length];
    }
    return result;
  };

  return `MT-${getRandomChunk(4)}-${getRandomChunk(4)}-${getRandomChunk(4)}-${getRandomChunk(4)}`;
}

export function isValidLicenseKeyFormat(key: string): boolean {
  const regex = /^MT-[2-9A-Z]{4}-[2-9A-Z]{4}-[2-9A-Z]{4}-[2-9A-Z]{4}$/;
  return regex.test(key.trim().toUpperCase());
}

export function calculateExpiryDate(planType: string, startDate: Date = new Date()): Date {
  const date = new Date(startDate);
  switch (planType.toUpperCase()) {
    case 'TRIAL':
      date.setDate(date.getDate() + 10); // 10-day free trial
      break;
    case 'MONTHLY':
      date.setDate(date.getDate() + 30);
      break;
    case 'QUARTERLY':
      date.setDate(date.getDate() + 90);
      break;
    case 'YEARLY':
      date.setDate(date.getDate() + 365);
      break;
    case 'LIFETIME':
      date.setFullYear(date.getFullYear() + 100);
      break;
    default:
      date.setDate(date.getDate() + 30);
  }
  return date;
}
