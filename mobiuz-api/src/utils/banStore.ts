// src/utils/banStore.ts
// ==================== BAN STORE ====================

export interface BanEntry {
  count: number;
  firstAt: number;
  bannedUntil: number;
}

export const banStore = new Map<string, BanEntry>();

/** Faol ban lar ro'yxati */
export function getActiveBans(): Array<{
  key: string;
  bannedUntil: number;
  leftSec: number;
  ip: string;
  identifier: string;
}> {
  const now = Date.now();
  const result: Array<{
    key: string;
    bannedUntil: number;
    leftSec: number;
    ip: string;
    identifier: string;
  }> = [];

  for (const [key, entry] of banStore) {
    if (entry.bannedUntil > now) {
      const [ip, ident] = key.split('|');
      result.push({
        key,
        bannedUntil: entry.bannedUntil,
        leftSec: Math.ceil((entry.bannedUntil - now) / 1000),
        ip: ip || 'unknown',
        identifier: ident || '',
      });
    }
  }

  return result.sort((a, b) => b.bannedUntil - a.bannedUntil);
}

/** Bitta ban ni olib tashlash */
export function removeBan(key: string): boolean {
  return banStore.delete(key);
}

/** Barcha ban larni tozalash */
export function clearAllBans(): number {
  const size = banStore.size;
  banStore.clear();
  return size;
}

/** Eski yozuvlarni tozalash */
export function cleanupBans(windowMs: number = 15 * 60_000): void {
  const now = Date.now();
  for (const [key, entry] of banStore) {
    const windowExpired = now - entry.firstAt > windowMs;
    const banExpired = entry.bannedUntil < now;
    if (banExpired && windowExpired) banStore.delete(key);
  }
}