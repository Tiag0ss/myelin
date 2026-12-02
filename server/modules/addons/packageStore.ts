import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import AdmZip from 'adm-zip';
import { MAX_ADDON_ZIP_BYTES } from '../../../lib/addons/constants';
import { parseAddonManifest, parseTableJson, type AddonManifest, type TableJsonShape } from '../../../lib/addons/manifestValidate';
import { isSafeZipEntryPath, resolveUnderRoot } from '../../../lib/addons/zipPaths';
import { getInstalledPackageDir, getInstalledZipPath, getRepoRoot } from './paths';

export function sha256Buffer(buf: Buffer): string {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

export function listCoreSystemTableNames(): Set<string> {
  const dir = path.join(getRepoRoot(), 'server', 'database', 'structure', 'systemtables');
  const names = new Set<string>();
  if (!fs.existsSync(dir)) return names;
  for (const file of fs.readdirSync(dir)) {
    if (!file.endsWith('.json')) continue;
    try {
      const raw = JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8')) as { TableName?: string };
      if (raw.TableName) names.add(raw.TableName);
    } catch {
      // ignore malformed core schema during validation
    }
  }
  return names;
}

export type ValidatedPackage = {
  manifest: AddonManifest;
  tables: TableJsonShape[];
  frontendEntry: string | null;
  tableDirRelative: string;
};

export function validateExtractedPackageDir(
  packageDir: string,
  otherAddonTables: Set<string> = new Set()
): { ok: true; data: ValidatedPackage } | { ok: false; message: string } {
  const manifestPath = path.join(packageDir, 'manifest.json');
  if (!fs.existsSync(manifestPath)) {
    return { ok: false, message: 'manifest.json is required' };
  }
  let rawManifest: unknown;
  try {
    rawManifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  } catch {
    return { ok: false, message: 'manifest.json is not valid JSON' };
  }
  const parsed = parseAddonManifest(rawManifest);
  if (!parsed.ok) return parsed;

  const manifest = parsed.manifest;
  const frontendEntry = manifest.frontend?.entry || (fs.existsSync(path.join(packageDir, 'frontend', 'main.js')) ? 'frontend/main.js' : null);
  if (frontendEntry) {
    const abs = resolveUnderRoot(packageDir, frontendEntry);
    if (!abs || !fs.existsSync(abs)) {
      return { ok: false, message: `Frontend entry missing: ${frontendEntry}` };
    }
  }

  if (manifest.backend?.entry) {
    const abs = resolveUnderRoot(packageDir, manifest.backend.entry);
    if (!abs || !fs.existsSync(abs)) {
      return { ok: false, message: `Backend entry missing: ${manifest.backend.entry}` };
    }
  }

  const tablesDir = path.join(packageDir, 'tables');
  const tables: TableJsonShape[] = [];
  const coreNames = listCoreSystemTableNames();
  const claimed = new Set(otherAddonTables);

  if (fs.existsSync(tablesDir)) {
    const files = fs.readdirSync(tablesDir).filter((f) => f.endsWith('.json'));
    const wanted = manifest.tables?.length
      ? new Set(manifest.tables.map((t) => (t.endsWith('.json') ? t : `${t}.json`)))
      : null;
    for (const file of files) {
      if (wanted && !wanted.has(file)) continue;
      let raw: unknown;
      try {
        raw = JSON.parse(fs.readFileSync(path.join(tablesDir, file), 'utf8'));
      } catch {
        return { ok: false, message: `Invalid table JSON: ${file}` };
      }
      const tableParsed = parseTableJson(raw, manifest.id, coreNames, claimed);
      if (!tableParsed.ok) return tableParsed;
      claimed.add(tableParsed.table.TableName);
      tables.push(tableParsed.table);
    }
  }

  return {
    ok: true,
    data: {
      manifest,
      tables,
      frontendEntry,
      tableDirRelative: 'tables',
    },
  };
}

export function extractZipToPackageDir(
  zipBuffer: Buffer,
  addonKey: string,
  version: string
): { ok: true; packageDir: string; zipPath: string; hash: string } | { ok: false; message: string } {
  if (zipBuffer.length > MAX_ADDON_ZIP_BYTES) {
    return { ok: false, message: `ZIP exceeds ${MAX_ADDON_ZIP_BYTES} bytes` };
  }
  let zip: AdmZip;
  try {
    zip = new AdmZip(zipBuffer);
  } catch {
    return { ok: false, message: 'Invalid ZIP file' };
  }

  const entries = zip.getEntries();
  for (const entry of entries) {
    const name = entry.entryName;
    if (!isSafeZipEntryPath(name)) {
      return { ok: false, message: `Unsafe path in ZIP: ${name}` };
    }
  }

  const packageDir = getInstalledPackageDir(addonKey, version);
  const zipPath = getInstalledZipPath(addonKey, version);
  fs.mkdirSync(path.dirname(packageDir), { recursive: true });
  if (fs.existsSync(packageDir)) {
    fs.rmSync(packageDir, { recursive: true, force: true });
  }
  fs.mkdirSync(packageDir, { recursive: true });

  for (const entry of entries) {
    if (entry.isDirectory) continue;
    const target = resolveUnderRoot(packageDir, entry.entryName);
    if (!target) {
      return { ok: false, message: `Unsafe path in ZIP: ${entry.entryName}` };
    }
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, entry.getData());
  }

  fs.writeFileSync(zipPath, zipBuffer);
  return { ok: true, packageDir, zipPath, hash: sha256Buffer(zipBuffer) };
}
