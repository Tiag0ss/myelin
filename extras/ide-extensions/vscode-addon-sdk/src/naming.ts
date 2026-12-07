/** Shared slug / Addon_* table naming (mirrors lib/addons/tableNames.ts). */

export function slugify(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

export function pascalFromSlug(slug: string): string {
  return slug
    .split('-')
    .filter(Boolean)
    .map((p) => p.charAt(0).toUpperCase() + p.slice(1))
    .join('');
}

export function addonKeyToTableToken(addonKey: string): string {
  return addonKey
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '')
    .replace(/[-_]+(.)/g, (_, c: string) => c.toUpperCase())
    .replace(/^(.)/, (c) => c.toUpperCase());
}

export function addonKeySnake(addonKey: string): string {
  return addonKey
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '');
}

export function isValidAddonTableName(tableName: string, addonKey: string): boolean {
  if (!tableName.startsWith('Addon_')) return false;
  const rest = tableName.slice('Addon_'.length);
  if (!rest) return false;
  const pascal = addonKeyToTableToken(addonKey);
  const snake = addonKeySnake(addonKey);
  const lowerRest = rest.toLowerCase();
  return (
    rest.startsWith(pascal) ||
    rest.startsWith(snake) ||
    lowerRest.startsWith(pascal.toLowerCase()) ||
    lowerRest.startsWith(snake.toLowerCase())
  );
}

export function buildAddonTableName(addonKey: string, suffix: string): string {
  const token = addonKeyToTableToken(addonKey);
  const clean = suffix
    .trim()
    .replace(/[^a-zA-Z0-9_]/g, '')
    .replace(/^(.)/, (c) => c.toUpperCase());
  return `Addon_${token}_${clean || 'Data'}`;
}

export function isSafeSqlIdent(name: string): boolean {
  return /^[A-Za-z_][A-Za-z0-9_]*$/.test(name);
}

export function contributionFileSlug(
  target: string,
  region: string,
  slug: string
): string {
  const safe = (s: string) =>
    s
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_|_$/g, '');
  return `${safe(target)}__${safe(region)}__${safe(slug)}`;
}
