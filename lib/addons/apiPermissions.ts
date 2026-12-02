/**
 * Manifest `permissions[]` are `/api/...` path prefixes the addon may call via MyelinAddon.api.
 * Empty / omitted list = no extra restriction (session authz still applies).
 * Own addonData routes are always allowed.
 */

export function normalizePermissionPrefix(raw: string): string | null {
  const trimmed = String(raw || '').trim();
  if (!trimmed.startsWith('/api/')) return null;
  if (trimmed.includes('://') || trimmed.startsWith('//') || trimmed.includes('..')) return null;
  // Drop query/hash; keep trailing slash-free for prefix match (except root /api)
  const noQuery = trimmed.split('?')[0].split('#')[0];
  if (noQuery.length > 1 && noQuery.endsWith('/')) return noQuery.slice(0, -1);
  return noQuery;
}

export function parseManifestPermissions(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const out: string[] = [];
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const p = normalizePermissionPrefix(item);
    if (p) out.push(p);
  }
  return out;
}

export function isApiPathAllowedForAddon(
  apiPath: string,
  permissions: string[] | null | undefined,
  addonKey: string
): boolean {
  if (!apiPath.startsWith('/api/')) return false;
  const pathOnly = apiPath.split('?')[0].split('#')[0];

  const ownDataPrefix = `/api/addons/${addonKey}/data`;
  if (pathOnly === ownDataPrefix || pathOnly.startsWith(`${ownDataPrefix}/`)) {
    return true;
  }

  // Assets for own addon
  const ownAssets = `/api/addons/assets/${addonKey}`;
  if (pathOnly === ownAssets || pathOnly.startsWith(`${ownAssets}?`)) {
    return true;
  }

  if (!permissions || permissions.length === 0) {
    return true;
  }

  return permissions.some((prefix) => {
    if (pathOnly === prefix) return true;
    if (pathOnly.startsWith(`${prefix}/`)) return true;
    // Allow `/api/tasks?x=1` style when prefix is `/api/tasks`
    return false;
  });
}
