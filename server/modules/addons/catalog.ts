import fs from 'fs';
import path from 'path';
import { pool, RowDataPacket } from '../../config/database';
import { HOST_API_VERSION } from '../../../lib/addons/constants';
import { parseManifestPermissions } from '../../../lib/addons/apiPermissions';
import type { AddonManifest } from '../../../lib/addons/manifestValidate';
import { getAddonsReloadToken, getCachedDevAddons, scanDevAddons } from './devLoader';
import { validateExtractedPackageDir } from './packageStore';
import { getRepoRoot, isAddonsDevModeEnabled } from './paths';
import { buildAddonTablesFromDirs } from '../../utils/schemaBuilder';
import logger from '../../utils/logger';
import { reloadBackendAddons } from './backendRuntime';

export type ActiveAddonDescriptor = {
  addonKey: string;
  name: string;
  version: string;
  description?: string;
  hostApi: number;
  source: 'installed' | 'dev';
  packageDir: string;
  frontendEntryUrl: string | null;
  tables: string[];
  permissions: string[];
  overriddenByDev?: boolean;
  dbId?: number;
  isEnabled?: boolean;
};

function assetUrl(addonKey: string, entry: string | null, v: string): string | null {
  if (!entry) return null;
  const clean = entry.replace(/^\/+/, '');
  return `/api/addons/assets/${encodeURIComponent(addonKey)}?path=${encodeURIComponent(clean)}&v=${encodeURIComponent(v)}`;
}

export async function loadInstalledEnabledRows(): Promise<
  Array<{
    Id: number;
    AddonKey: string;
    Name: string;
    Description: string | null;
    IsEnabled: number;
    ActiveVersionId: number | null;
    Version: string | null;
    ManifestJson: string | null;
    PackagePath: string | null;
  }>
> {
  try {
    const [rows] = await pool.execute<RowDataPacket[]>(
      `SELECT a.Id, a.AddonKey, a.Name, a.Description, a.IsEnabled, a.ActiveVersionId,
              v.Version, v.ManifestJson, v.PackagePath
       FROM Addons a
       LEFT JOIN AddonVersions v ON v.Id = a.ActiveVersionId
       ORDER BY a.AddonKey ASC`
    );
    return rows as any[];
  } catch (error) {
    logger.warn('Addons catalog query failed (tables may not exist yet)', {
      error: error instanceof Error ? error.message : String(error),
    });
    return [];
  }
}

export function collectInstalledTableNames(
  rows: Awaited<ReturnType<typeof loadInstalledEnabledRows>>
): Set<string> {
  const names = new Set<string>();
  for (const row of rows) {
    if (!row.IsEnabled || !row.PackagePath) continue;
    const abs = path.isAbsolute(row.PackagePath)
      ? row.PackagePath
      : path.join(getRepoRoot(), row.PackagePath);
    const tablesDir = path.join(abs, 'tables');
    if (!fs.existsSync(tablesDir)) continue;
    for (const file of fs.readdirSync(tablesDir).filter((f) => f.endsWith('.json'))) {
      try {
        const raw = JSON.parse(fs.readFileSync(path.join(tablesDir, file), 'utf8')) as {
          TableName?: string;
        };
        if (raw.TableName) names.add(raw.TableName);
      } catch {
        // skip
      }
    }
  }
  return names;
}

export async function resolveActiveAddons(): Promise<ActiveAddonDescriptor[]> {
  const rows = await loadInstalledEnabledRows();
  const enabledRows = rows.filter((r) => r.IsEnabled);
  const enabledKeys = new Set(enabledRows.map((r) => r.AddonKey));
  const installedTables = collectInstalledTableNames(enabledRows);
  const dev = isAddonsDevModeEnabled() ? scanDevAddons(installedTables) : getCachedDevAddons();
  const reloadToken = getAddonsReloadToken();
  const byKey = new Map<string, ActiveAddonDescriptor>();

  for (const row of enabledRows) {
    if (!row.ActiveVersionId || !row.PackagePath || !row.Version) continue;
    const packageDir = path.isAbsolute(row.PackagePath)
      ? row.PackagePath
      : path.join(getRepoRoot(), row.PackagePath);
    if (!fs.existsSync(packageDir)) continue;
    const validated = validateExtractedPackageDir(packageDir);
    if (!validated.ok) {
      logger.warn('Skipping invalid installed addon', { addonKey: row.AddonKey, message: validated.message });
      continue;
    }
    const manifest = validated.data.manifest;
    byKey.set(row.AddonKey, {
      addonKey: row.AddonKey,
      name: row.Name || manifest.name,
      version: row.Version,
      description: row.Description || manifest.description,
      hostApi: manifest.hostApi,
      source: 'installed',
      packageDir,
      frontendEntryUrl: assetUrl(row.AddonKey, validated.data.frontendEntry, `${row.Version}-${reloadToken}`),
      tables: validated.data.tables.map((t) => t.TableName),
      permissions: parseManifestPermissions(manifest.permissions),
      dbId: row.Id,
      isEnabled: true,
    });
  }

  // Dev overlays load only when Active (IsEnabled) is on for that key — never auto-active.
  for (const d of dev) {
    if (!enabledKeys.has(d.addonKey)) continue;
    const existing = byKey.get(d.addonKey);
    const dbRow = enabledRows.find((r) => r.AddonKey === d.addonKey);
    byKey.set(d.addonKey, {
      addonKey: d.addonKey,
      name: d.validated.manifest.name,
      version: d.validated.manifest.version,
      description: d.validated.manifest.description,
      hostApi: d.validated.manifest.hostApi,
      source: 'dev',
      packageDir: d.packageDir,
      frontendEntryUrl: assetUrl(
        d.addonKey,
        d.validated.frontendEntry,
        `dev-${Math.floor(d.mtimeMs)}-${reloadToken}`
      ),
      tables: d.validated.tables.map((t) => t.TableName),
      permissions: parseManifestPermissions(d.validated.manifest.permissions),
      overriddenByDev: !!existing && existing.source === 'installed',
      dbId: dbRow?.Id ?? existing?.dbId,
      isEnabled: true,
    });
  }

  return Array.from(byKey.values()).filter((a) => a.hostApi === HOST_API_VERSION);
}

export async function syncActiveAddonTables(): Promise<void> {
  const active = await resolveActiveAddons();
  const dirs = active
    .map((a) => path.join(a.packageDir, 'tables'))
    .filter((d) => fs.existsSync(d));
  if (dirs.length > 0) {
    await buildAddonTablesFromDirs(dirs);
  }
  await reloadBackendAddons(active);
}

export function readManifestFromDir(packageDir: string): AddonManifest | null {
  try {
    const raw = JSON.parse(fs.readFileSync(path.join(packageDir, 'manifest.json'), 'utf8'));
    return raw as AddonManifest;
  } catch {
    return null;
  }
}

export function resolvePackageDirForAddonKey(
  addonKey: string,
  active: ActiveAddonDescriptor[]
): ActiveAddonDescriptor | null {
  return active.find((a) => a.addonKey === addonKey) || null;
}
