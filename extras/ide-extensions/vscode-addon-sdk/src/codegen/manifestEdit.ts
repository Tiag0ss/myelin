import type { AddonManifest, AddonPackage } from '../addonRoot';
import { writeManifest } from '../addonRoot';

export function ensureArrayField<T>(
  manifest: AddonManifest,
  field: 'pages' | 'menus' | 'contributions' | 'tables' | 'permissions',
  item: T,
  match: (existing: T) => boolean
): void {
  const key = field as keyof AddonManifest;
  const current = (manifest[key] as T[] | undefined) || [];
  const next = current.filter((x) => !match(x));
  next.push(item);
  (manifest as Record<string, unknown>)[field] = next;
}

export function upsertPage(
  pkg: AddonPackage,
  page: { path: string; title: string; menu?: boolean }
): void {
  const m = { ...pkg.manifest };
  ensureArrayField(m, 'pages', page, (p) => (p as { path?: string }).path === page.path);
  writeManifest(pkg, m);
}

export function upsertMenu(
  pkg: AddonPackage,
  menu: {
    id: string;
    label: string;
    href: string;
    section?: string;
    order?: number;
  }
): void {
  const m = { ...pkg.manifest };
  ensureArrayField(
    m,
    'menus',
    { section: 'extensions', order: 10, ...menu },
    (x) => (x as { id?: string }).id === menu.id
  );
  writeManifest(pkg, m);
}

export function upsertContribution(
  pkg: AddonPackage,
  contrib: {
    id: string;
    target: string;
    region: string;
    type: string;
    order?: number;
  }
): void {
  const m = { ...pkg.manifest };
  ensureArrayField(
    m,
    'contributions',
    contrib,
    (x) => (x as { id?: string }).id === contrib.id
  );
  writeManifest(pkg, m);
}

export function upsertTableName(pkg: AddonPackage, tableName: string): void {
  const m = { ...pkg.manifest };
  const tables = new Set((m.tables as string[] | undefined) || []);
  tables.add(tableName);
  m.tables = Array.from(tables).sort();
  writeManifest(pkg, m);
}

export function upsertPermission(pkg: AddonPackage, prefix: string): void {
  const m = { ...pkg.manifest };
  const perms = new Set((m.permissions as string[] | undefined) || []);
  perms.add(prefix);
  m.permissions = Array.from(perms).sort();
  writeManifest(pkg, m);
}

export function bumpPatchVersion(pkg: AddonPackage): string {
  const m = { ...pkg.manifest };
  const raw = String(m.version || '0.1.0');
  const parts = raw.split('.').map((p) => parseInt(p, 10));
  while (parts.length < 3) parts.push(0);
  if (parts.some((n) => !Number.isFinite(n))) {
    m.version = '0.1.1';
  } else {
    parts[2] += 1;
    m.version = parts.join('.');
  }
  writeManifest(pkg, m);
  return String(m.version);
}
