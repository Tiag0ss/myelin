import fs from 'fs';
import path from 'path';

export function getRepoRoot(): string {
  // server/modules/addons → repo root
  return path.resolve(__dirname, '../../..');
}

export function getAddonsDataRoot(): string {
  const root = path.join(getRepoRoot(), 'data', 'addons');
  fs.mkdirSync(root, { recursive: true });
  return root;
}

export function getInstalledPackageDir(addonKey: string, version: string): string {
  return path.join(getAddonsDataRoot(), addonKey, version);
}

export function getInstalledZipPath(addonKey: string, version: string): string {
  return path.join(getAddonsDataRoot(), addonKey, `${version}.zip`);
}

export function getExtrasAddonsRoot(): string {
  return path.join(getRepoRoot(), 'extras', 'addons');
}

export function isAddonsDevModeEnabled(): boolean {
  if (process.env.ADDONS_DEV === '1' || process.env.ADDONS_DEV === 'true') return true;
  if (process.env.NODE_ENV === 'production' && !process.env.ADDONS_DEV) return false;
  return process.env.NODE_ENV !== 'production';
}

export function getDevAddonScanRoots(): string[] {
  const roots: string[] = [getExtrasAddonsRoot()];
  const extra = process.env.ADDONS_DEV_PATH || '';
  const parts = extra.split(/[:;]/).map((p) => p.trim()).filter(Boolean);
  for (const p of parts) {
    roots.push(path.isAbsolute(p) ? p : path.join(getRepoRoot(), p));
  }
  return roots;
}
