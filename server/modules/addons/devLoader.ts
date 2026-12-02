import fs from 'fs';
import path from 'path';
import { validateExtractedPackageDir, type ValidatedPackage } from './packageStore';
import {
  getDevAddonScanRoots,
  isAddonsDevModeEnabled,
} from './paths';

export type DevAddonRecord = {
  source: 'dev';
  addonKey: string;
  packageDir: string;
  validated: ValidatedPackage;
  mtimeMs: number;
};

let cachedDevAddons: DevAddonRecord[] = [];
let reloadToken = String(Date.now());

export function getAddonsReloadToken(): string {
  return reloadToken;
}

export function bumpAddonsReloadToken(): string {
  reloadToken = String(Date.now());
  return reloadToken;
}

export function scanDevAddons(otherTables: Set<string> = new Set()): DevAddonRecord[] {
  if (!isAddonsDevModeEnabled()) {
    cachedDevAddons = [];
    return cachedDevAddons;
  }

  const found: DevAddonRecord[] = [];
  const claimedTables = new Set(otherTables);

  for (const root of getDevAddonScanRoots()) {
    if (!fs.existsSync(root) || !fs.statSync(root).isDirectory()) continue;
    for (const name of fs.readdirSync(root)) {
      const packageDir = path.join(root, name);
      if (!fs.statSync(packageDir).isDirectory()) continue;
      if (!fs.existsSync(path.join(packageDir, 'manifest.json'))) continue;
      const validated = validateExtractedPackageDir(packageDir, claimedTables);
      if (!validated.ok) continue;
      for (const t of validated.data.tables) claimedTables.add(t.TableName);
      let mtimeMs = Date.now();
      try {
        mtimeMs = fs.statSync(path.join(packageDir, 'manifest.json')).mtimeMs;
        const entry = validated.data.frontendEntry
          ? path.join(packageDir, validated.data.frontendEntry)
          : null;
        if (entry && fs.existsSync(entry)) {
          mtimeMs = Math.max(mtimeMs, fs.statSync(entry).mtimeMs);
        }
      } catch {
        // keep default
      }
      found.push({
        source: 'dev',
        addonKey: validated.data.manifest.id,
        packageDir,
        validated: validated.data,
        mtimeMs,
      });
    }
  }

  cachedDevAddons = found;
  return cachedDevAddons;
}

export function getCachedDevAddons(): DevAddonRecord[] {
  return cachedDevAddons;
}

export function reloadDevAddons(otherTables?: Set<string>): DevAddonRecord[] {
  bumpAddonsReloadToken();
  return scanDevAddons(otherTables);
}
