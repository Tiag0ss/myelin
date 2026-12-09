import { z } from 'zod';
import {
  HOST_API_VERSION,
  isKnownContributionRegion,
  KNOWN_CONTRIBUTION_TARGETS,
  KNOWN_CONTRIBUTION_TYPES,
} from './constants';
import { normalizePermissionPrefix } from './apiPermissions';
import { isValidSemver } from './semver';
import { isSafeSqlIdent, isValidAddonTableName } from './tableNames';
import { isSafeZipEntryPath } from './zipPaths';

const pagePathSchema = z
  .string()
  .min(0)
  .max(120)
  .refine((p) => p === '' || (/^[a-z0-9]+(?:-[a-z0-9]+)*(?:\/[a-z0-9]+(?:-[a-z0-9]+)*)*$/i.test(p) && !p.includes('..')), {
    message: 'Invalid page path',
  });

export const addonManifestSchema = z
  .object({
    id: z
      .string()
      .min(2)
      .max(80)
      .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Addon id must be a lowercase slug'),
    name: z.string().min(1).max(255),
    version: z.string().min(1).max(64),
    description: z.string().max(2000).optional(),
    hostApi: z.number().int().positive(),
    frontend: z
      .object({
        entry: z.string().min(1).max(200).optional(),
      })
      .optional(),
    backend: z
      .object({
        entry: z.string().min(1).max(200).optional(),
      })
      .optional(),
    tables: z.array(z.string().min(1).max(120)).optional(),
    contributions: z
      .array(
        z.object({
          target: z.string(),
          region: z.string().optional(),
          type: z.string().optional(),
        })
      )
      .optional(),
    pages: z
      .array(
        z.object({
          path: pagePathSchema,
          title: z.string().min(1).max(120),
          menu: z.boolean().optional(),
        })
      )
      .optional(),
    menus: z
      .array(
        z.object({
          id: z.string().min(1).max(120),
          label: z.string().min(1).max(120),
          href: z.string().min(1).max(300),
          section: z.string().max(64).optional(),
          after: z.string().max(300).optional(),
          order: z.number().optional(),
          icon: z.string().max(64).optional(),
        })
      )
      .optional(),
    events: z.array(z.string()).optional(),
    permissions: z
      .array(z.string().min(1).max(200))
      .max(50)
      .optional(),
  })
  .passthrough();

export type AddonManifest = z.infer<typeof addonManifestSchema>;

export type TableJsonShape = {
  TableName: string;
  PrimaryKeyFields: string;
  Fields: Array<{ FieldName: string; DataType: string; [k: string]: unknown }>;
};

export function parseAddonManifest(raw: unknown): { ok: true; manifest: AddonManifest } | { ok: false; message: string } {
  const parsed = addonManifestSchema.safeParse(raw);
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues.map((i) => i.message).join('; ') || 'Invalid manifest' };
  }
  const manifest = parsed.data;
  if (!isValidSemver(manifest.version)) {
    return { ok: false, message: 'Invalid semver version' };
  }
  if (manifest.hostApi !== HOST_API_VERSION) {
    return {
      ok: false,
      message: `Unsupported hostApi ${manifest.hostApi}; host supports ${HOST_API_VERSION}`,
    };
  }
  if (manifest.contributions) {
    for (const c of manifest.contributions) {
      if (!(KNOWN_CONTRIBUTION_TARGETS as readonly string[]).includes(c.target)) {
        return { ok: false, message: `Unknown contribution target: ${c.target}` };
      }
      if (c.region && !isKnownContributionRegion(c.region)) {
        return { ok: false, message: `Unknown contribution region: ${c.region}` };
      }
      if (c.type && !(KNOWN_CONTRIBUTION_TYPES as readonly string[]).includes(c.type)) {
        return { ok: false, message: `Unknown contribution type: ${c.type}` };
      }
    }
  }
  if (manifest.menus) {
    for (const m of manifest.menus) {
      const prefix = `/addons/${manifest.id}`;
      if (m.href !== prefix && !m.href.startsWith(`${prefix}/`)) {
        return { ok: false, message: `Menu href must stay under ${prefix}` };
      }
    }
  }
  if (manifest.frontend?.entry && !isSafeZipEntryPath(manifest.frontend.entry)) {
    return { ok: false, message: 'Unsafe frontend.entry path' };
  }
  if (manifest.backend?.entry && !isSafeZipEntryPath(manifest.backend.entry)) {
    return { ok: false, message: 'Unsafe backend.entry path' };
  }
  if (manifest.permissions) {
    for (const p of manifest.permissions) {
      if (!normalizePermissionPrefix(p)) {
        return {
          ok: false,
          message: `Invalid permissions entry (must be an /api/... path prefix): ${p}`,
        };
      }
    }
  }
  return { ok: true, manifest };
}

export function parseTableJson(
  raw: unknown,
  addonKey: string,
  coreTableNames: Set<string>,
  otherAddonTables: Set<string>
): { ok: true; table: TableJsonShape } | { ok: false; message: string } {
  if (!raw || typeof raw !== 'object') {
    return { ok: false, message: 'Table JSON must be an object' };
  }
  const obj = raw as Record<string, unknown>;
  const tableName = obj.TableName;
  const pk = obj.PrimaryKeyFields;
  const fields = obj.Fields;
  if (typeof tableName !== 'string' || !isSafeSqlIdent(tableName)) {
    return { ok: false, message: 'Invalid TableName' };
  }
  if (!isValidAddonTableName(tableName, addonKey)) {
    return {
      ok: false,
      message: `TableName "${tableName}" must start with Addon_ and include addon key "${addonKey}"`,
    };
  }
  if (coreTableNames.has(tableName)) {
    return { ok: false, message: `TableName "${tableName}" collides with a core system table` };
  }
  if (otherAddonTables.has(tableName)) {
    return { ok: false, message: `TableName "${tableName}" collides with another addon table` };
  }
  if (typeof pk !== 'string' || !pk.trim()) {
    return { ok: false, message: 'PrimaryKeyFields is required' };
  }
  if (!Array.isArray(fields) || fields.length === 0) {
    return { ok: false, message: 'Fields array is required' };
  }
  for (const f of fields) {
    if (!f || typeof f !== 'object') return { ok: false, message: 'Invalid field' };
    const field = f as Record<string, unknown>;
    if (typeof field.FieldName !== 'string' || !isSafeSqlIdent(field.FieldName)) {
      return { ok: false, message: `Invalid FieldName: ${String(field.FieldName)}` };
    }
    if (typeof field.DataType !== 'string' || !field.DataType.trim()) {
      return { ok: false, message: `Invalid DataType for ${field.FieldName}` };
    }
  }
  return {
    ok: true,
    table: {
      TableName: tableName,
      PrimaryKeyFields: pk,
      Fields: fields as TableJsonShape['Fields'],
    },
  };
}

export function menuHrefAllowed(addonKey: string, href: string): boolean {
  const prefix = `/addons/${addonKey}`;
  return href === prefix || href.startsWith(`${prefix}/`);
}
