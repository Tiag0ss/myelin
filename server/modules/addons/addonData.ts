import fs from 'fs';
import path from 'path';
import { pool, RowDataPacket, ResultSetHeader, dbProvider } from '../../config/database';
import { isSafeSqlIdent } from '../../../lib/addons/tableNames';
import type { TableJsonShape } from '../../../lib/addons/manifestValidate';
import type { ActiveAddonDescriptor } from './catalog';

export function loadTableSchemaFromPackage(
  packageDir: string,
  tableName: string
): TableJsonShape | null {
  const tablesDir = path.join(packageDir, 'tables');
  if (!fs.existsSync(tablesDir)) return null;
  for (const file of fs.readdirSync(tablesDir).filter((f) => f.endsWith('.json'))) {
    try {
      const raw = JSON.parse(fs.readFileSync(path.join(tablesDir, file), 'utf8')) as TableJsonShape;
      if (raw.TableName === tableName) return raw;
    } catch {
      // continue
    }
  }
  return null;
}

export function assertAddonOwnsTable(
  addon: ActiveAddonDescriptor,
  tableName: string
): TableJsonShape | null {
  if (!addon.tables.includes(tableName)) return null;
  if (!isSafeSqlIdent(tableName)) return null;
  return loadTableSchemaFromPackage(addon.packageDir, tableName);
}

function quoteIdent(name: string): string {
  return dbProvider === 'mssql' ? `[${name}]` : `\`${name}\``;
}

export function allowlistedColumns(schema: TableJsonShape): Set<string> {
  return new Set(schema.Fields.map((f) => f.FieldName).filter((n) => isSafeSqlIdent(n)));
}

export function primaryKeyField(schema: TableJsonShape): string {
  const pk = schema.PrimaryKeyFields.split(',')[0].trim();
  if (!isSafeSqlIdent(pk)) throw new Error('Invalid primary key');
  return pk;
}

export async function listAddonRows(
  schema: TableJsonShape,
  opts: { limit: number; offset: number; filters: Record<string, string | number> }
): Promise<RowDataPacket[]> {
  const cols = allowlistedColumns(schema);
  const where: string[] = [];
  const params: unknown[] = [];
  for (const [k, v] of Object.entries(opts.filters)) {
    if (!cols.has(k)) continue;
    where.push(`${quoteIdent(k)} = ?`);
    params.push(v);
  }
  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const limit = Math.min(Math.max(opts.limit, 1), 200);
  const offset = Math.max(opts.offset, 0);
  const table = quoteIdent(schema.TableName);

  if (dbProvider === 'mssql') {
    const pk = quoteIdent(primaryKeyField(schema));
    const [rows] = await pool.execute<RowDataPacket[]>(
      `SELECT * FROM ${table} ${whereSql} ORDER BY ${pk} OFFSET ? ROWS FETCH NEXT ? ROWS ONLY`,
      [...params, offset, limit]
    );
    return rows;
  }

  const [rows] = await pool.execute<RowDataPacket[]>(
    `SELECT * FROM ${table} ${whereSql} ORDER BY ${quoteIdent(primaryKeyField(schema))} ASC LIMIT ? OFFSET ?`,
    [...params, limit, offset]
  );
  return rows;
}

export async function getAddonRow(
  schema: TableJsonShape,
  id: string | number
): Promise<RowDataPacket | null> {
  const pk = primaryKeyField(schema);
  const [rows] = await pool.execute<RowDataPacket[]>(
    `SELECT * FROM ${quoteIdent(schema.TableName)} WHERE ${quoteIdent(pk)} = ?`,
    [id]
  );
  return rows[0] || null;
}

export async function insertAddonRow(
  schema: TableJsonShape,
  body: Record<string, unknown>
): Promise<number> {
  const cols = allowlistedColumns(schema);
  const pk = primaryKeyField(schema);
  const keys: string[] = [];
  const values: unknown[] = [];
  for (const [k, v] of Object.entries(body)) {
    if (!cols.has(k)) continue;
    if (k === pk) continue; // auto-increment
    keys.push(k);
    values.push(v);
  }
  if (keys.length === 0) throw new Error('No valid fields to insert');
  const placeholders = keys.map(() => '?').join(', ');
  const [result] = await pool.execute<ResultSetHeader>(
    `INSERT INTO ${quoteIdent(schema.TableName)} (${keys.map(quoteIdent).join(', ')}) VALUES (${placeholders})`,
    values
  );
  return result.insertId;
}

export async function updateAddonRow(
  schema: TableJsonShape,
  id: string | number,
  body: Record<string, unknown>
): Promise<boolean> {
  const cols = allowlistedColumns(schema);
  const pk = primaryKeyField(schema);
  const sets: string[] = [];
  const values: unknown[] = [];
  for (const [k, v] of Object.entries(body)) {
    if (!cols.has(k) || k === pk) continue;
    sets.push(`${quoteIdent(k)} = ?`);
    values.push(v);
  }
  if (sets.length === 0) return false;
  values.push(id);
  const [result] = await pool.execute<ResultSetHeader>(
    `UPDATE ${quoteIdent(schema.TableName)} SET ${sets.join(', ')} WHERE ${quoteIdent(pk)} = ?`,
    values
  );
  return (result.affectedRows || 0) > 0;
}

export async function deleteAddonRow(schema: TableJsonShape, id: string | number): Promise<boolean> {
  const pk = primaryKeyField(schema);
  const [result] = await pool.execute<ResultSetHeader>(
    `DELETE FROM ${quoteIdent(schema.TableName)} WHERE ${quoteIdent(pk)} = ?`,
    [id]
  );
  return (result.affectedRows || 0) > 0;
}
