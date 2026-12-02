import path from 'path';

/** Reject absolute paths, .. segments, and backslash escapes. */
export function isSafeZipEntryPath(entryPath: string): boolean {
  if (!entryPath || typeof entryPath !== 'string') return false;
  const normalized = entryPath.replace(/\\/g, '/');
  if (normalized.startsWith('/') || /^[A-Za-z]:/.test(normalized)) return false;
  const parts = normalized.split('/');
  if (parts.some((p) => p === '..')) return false;
  if (parts.some((p) => p === '')) {
    // allow trailing slash for directories only
    if (!(normalized.endsWith('/') && parts.filter(Boolean).length > 0)) return false;
  }
  return true;
}

export function resolveUnderRoot(rootDir: string, relativePath: string): string | null {
  if (!isSafeZipEntryPath(relativePath)) return null;
  const target = path.resolve(rootDir, relativePath);
  const root = path.resolve(rootDir);
  if (target !== root && !target.startsWith(root + path.sep)) return null;
  return target;
}
