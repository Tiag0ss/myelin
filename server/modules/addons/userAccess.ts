import { pool, RowDataPacket, ResultSetHeader } from '../../config/database';

/**
 * Effective per-user access when the addon is globally Active.
 * Missing override → enabled (default on). Explicit IsEnabled=0 → disabled.
 */
export function isAddonEffectivelyEnabledForUser(
  overrideIsEnabled: number | boolean | null | undefined
): boolean {
  if (overrideIsEnabled == null) return true;
  return Number(overrideIsEnabled) === 1;
}

export function filterAddonsByUserAccess<T extends { addonKey: string }>(
  addons: T[],
  disabledKeys: ReadonlySet<string>
): T[] {
  if (disabledKeys.size === 0) return addons;
  return addons.filter((a) => !disabledKeys.has(a.addonKey));
}

/** Keys the user must not load (IsEnabled = 0 rows only). */
export async function getDisabledAddonKeysForUser(userId: number): Promise<Set<string>> {
  const [rows] = await pool.execute<RowDataPacket[]>(
    `SELECT AddonKey FROM AddonUserAccess WHERE UserId = ? AND IsEnabled = 0`,
    [userId]
  );
  return new Set(rows.map((r) => String(r.AddonKey)));
}

export async function isAddonEnabledForUser(userId: number, addonKey: string): Promise<boolean> {
  const [rows] = await pool.execute<RowDataPacket[]>(
    `SELECT IsEnabled FROM AddonUserAccess WHERE UserId = ? AND AddonKey = ?`,
    [userId, addonKey]
  );
  if (!rows[0]) return true;
  return isAddonEffectivelyEnabledForUser(rows[0].IsEnabled);
}

/**
 * Admin set access. enabled=true removes override (default on).
 * enabled=false upserts IsEnabled=0.
 */
export async function setAddonUserAccess(
  userId: number,
  addonKey: string,
  enabled: boolean
): Promise<void> {
  if (enabled) {
    await pool.execute(`DELETE FROM AddonUserAccess WHERE UserId = ? AND AddonKey = ?`, [
      userId,
      addonKey,
    ]);
    return;
  }

  const [existing] = await pool.execute<RowDataPacket[]>(
    `SELECT UserId FROM AddonUserAccess WHERE UserId = ? AND AddonKey = ?`,
    [userId, addonKey]
  );
  if (existing[0]) {
    await pool.execute<ResultSetHeader>(
      `UPDATE AddonUserAccess SET IsEnabled = 0, UpdatedAt = CURRENT_TIMESTAMP WHERE UserId = ? AND AddonKey = ?`,
      [userId, addonKey]
    );
  } else {
    await pool.execute<ResultSetHeader>(
      `INSERT INTO AddonUserAccess (UserId, AddonKey, IsEnabled) VALUES (?, ?, 0)`,
      [userId, addonKey]
    );
  }
}

export type AddonUserAccessRow = {
  userId: number;
  username: string;
  firstName: string | null;
  lastName: string | null;
  email: string | null;
  isActive: boolean;
  enabled: boolean;
  hasOverride: boolean;
};

export type AddonUserAccessSummary = {
  enabled: number;
  disabled: number;
  disabledUsernames: string[];
};

/** Counts effective access for internal users (missing override = enabled). */
export async function summarizeAddonUserAccess(
  addonKeys: string[]
): Promise<Map<string, AddonUserAccessSummary>> {
  const [totalRows] = await pool.execute<RowDataPacket[]>(
    `SELECT COUNT(*) AS Cnt FROM Users WHERE CustomerId IS NULL`
  );
  const totalInternal = Number(totalRows[0]?.Cnt || 0);

  const [disabledRows] = await pool.execute<RowDataPacket[]>(
    `SELECT a.AddonKey, u.Username
     FROM AddonUserAccess a
     INNER JOIN Users u ON u.Id = a.UserId
     WHERE a.IsEnabled = 0 AND u.CustomerId IS NULL
     ORDER BY u.Username ASC`
  );

  const disabledByKey = new Map<string, string[]>();
  for (const row of disabledRows) {
    const key = String(row.AddonKey || '');
    if (!key) continue;
    const list = disabledByKey.get(key) || [];
    list.push(String(row.Username || ''));
    disabledByKey.set(key, list);
  }

  const out = new Map<string, AddonUserAccessSummary>();
  const keys = addonKeys.length > 0 ? addonKeys : Array.from(disabledByKey.keys());
  for (const key of keys) {
    const disabledUsernames = disabledByKey.get(key) || [];
    const disabled = disabledUsernames.length;
    out.set(key, {
      enabled: Math.max(0, totalInternal - disabled),
      disabled,
      disabledUsernames,
    });
  }
  return out;
}

/** Internal users only (no customer portal), with effective access for one addon key. */
export async function listAddonUserAccess(
  addonKey: string,
  search?: string
): Promise<AddonUserAccessRow[]> {
  const params: Array<string | number> = [addonKey];
  let searchClause = '';
  if (search && search.trim()) {
    const q = `%${search.trim().toLowerCase()}%`;
    searchClause = ` AND (
      LOWER(u.Username) LIKE ?
      OR LOWER(COALESCE(u.FirstName, '')) LIKE ?
      OR LOWER(COALESCE(u.LastName, '')) LIKE ?
      OR LOWER(COALESCE(u.Email, '')) LIKE ?
    )`;
    params.push(q, q, q, q);
  }

  const [rows] = await pool.execute<RowDataPacket[]>(
    `SELECT u.Id AS UserId, u.Username, u.FirstName, u.LastName, u.Email, u.IsActive,
            a.IsEnabled AS OverrideIsEnabled
     FROM Users u
     LEFT JOIN AddonUserAccess a ON a.UserId = u.Id AND a.AddonKey = ?
     WHERE u.CustomerId IS NULL
     ${searchClause}
     ORDER BY u.Username ASC`,
    params
  );

  return rows.map((r) => {
    const hasOverride = r.OverrideIsEnabled != null;
    return {
      userId: Number(r.UserId),
      username: String(r.Username || ''),
      firstName: r.FirstName != null ? String(r.FirstName) : null,
      lastName: r.LastName != null ? String(r.LastName) : null,
      email: r.Email != null ? String(r.Email) : null,
      isActive: Number(r.IsActive) === 1,
      enabled: isAddonEffectivelyEnabledForUser(
        hasOverride ? r.OverrideIsEnabled : null
      ),
      hasOverride,
    };
  });
}
