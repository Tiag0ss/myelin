/** Normalize addon key for table name matching (acme-notes → AcmeNotes / acme_notes). */
export function addonKeyToTableToken(addonKey: string): string {
  return addonKey
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '')
    .replace(/[-_]+(.)/g, (_, c: string) => c.toUpperCase())
    .replace(/^(.)/, (c) => c.toUpperCase());
}

export function addonKeySnake(addonKey: string): string {
  return addonKey.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
}

/**
 * TableName must start with Addon_ and include the addon key token
 * (PascalCase or snake_case forms).
 */
export function isValidAddonTableName(tableName: string, addonKey: string): boolean {
  if (!tableName.startsWith('Addon_')) return false;
  const rest = tableName.slice('Addon_'.length);
  if (!rest) return false;
  const pascal = addonKeyToTableToken(addonKey);
  const snake = addonKeySnake(addonKey);
  const lowerRest = rest.toLowerCase();
  const lowerPascal = pascal.toLowerCase();
  const lowerSnake = snake.toLowerCase();
  return (
    rest.startsWith(pascal) ||
    rest.startsWith(snake) ||
    lowerRest.startsWith(lowerPascal) ||
    lowerRest.startsWith(lowerSnake)
  );
}

export function isSafeSqlIdent(name: string): boolean {
  return /^[A-Za-z_][A-Za-z0-9_]*$/.test(name);
}
