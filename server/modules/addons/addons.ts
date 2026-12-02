import { Router, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { z } from 'zod';
import { pool, RowDataPacket, ResultSetHeader } from '../../config/database';
import { authenticateToken, requireAdmin, AuthRequest } from '../../middleware/auth';
import { validateRequest } from '../../utils/validation';
import logger from '../../utils/logger';
import { resolveUnderRoot } from '../../../lib/addons/zipPaths';
import AdmZip from 'adm-zip';
import {
  extractZipToPackageDir,
  validateExtractedPackageDir,
} from './packageStore';
import {
  collectInstalledTableNames,
  loadInstalledEnabledRows,
  resolveActiveAddons,
  syncActiveAddonTables,
} from './catalog';
import {
  bumpAddonsReloadToken,
  getAddonsReloadToken,
  reloadDevAddons,
} from './devLoader';
import {
  getRepoRoot,
  isAddonsDevModeEnabled,
} from './paths';
import {
  assertAddonOwnsTable,
  deleteAddonRow,
  getAddonRow,
  insertAddonRow,
  listAddonRows,
  updateAddonRow,
} from './addonData';

const router = Router();

const uploadSchema = z
  .object({
    fileName: z.string().min(1).max(255).optional(),
    fileData: z.string().min(1),
  })
  .passthrough();

const activateSchema = z
  .object({
    versionId: z.union([z.number().int().positive(), z.string().regex(/^\d+$/)]),
  })
  .passthrough();

function decodeBase64Zip(fileData: string): Buffer | null {
  const raw = fileData.includes(',') ? fileData.split(',').pop()! : fileData;
  try {
    return Buffer.from(raw, 'base64');
  } catch {
    return null;
  }
}

function packagePathRelative(absDir: string): string {
  const root = getRepoRoot();
  return path.relative(root, absDir).split(path.sep).join('/');
}

function denyCustomer(req: AuthRequest, res: Response): boolean {
  if (req.user?.customerId) {
    res.status(403).json({ success: false, message: 'Permission denied' });
    return true;
  }
  return false;
}

/**
 * GET /api/addons
 * Admin catalog: installed addons + versions + dev overlay info.
 */
router.get('/', authenticateToken, requireAdmin, async (_req: AuthRequest, res: Response) => {
  try {
    const rows = await loadInstalledEnabledRows();
    const versionsByAddon = new Map<number, RowDataPacket[]>();
    if (rows.length > 0) {
      const [versions] = await pool.execute<RowDataPacket[]>(
        `SELECT Id, AddonId, Version, PackageHash, PackagePath, UploadedByUserId, CreatedAt
         FROM AddonVersions ORDER BY CreatedAt DESC`
      );
      for (const v of versions) {
        const list = versionsByAddon.get(v.AddonId) || [];
        list.push(v);
        versionsByAddon.set(v.AddonId, list);
      }
    }
    const active = await resolveActiveAddons();
    const activeByKey = new Map(active.map((a) => [a.addonKey, a]));
    const data = rows.map((row) => {
      const activeDesc = activeByKey.get(row.AddonKey);
      return {
        id: row.Id,
        addonKey: row.AddonKey,
        name: row.Name,
        description: row.Description,
        isEnabled: !!row.IsEnabled,
        activeVersionId: row.ActiveVersionId,
        activeVersion: row.Version,
        versions: (versionsByAddon.get(row.Id) || []).map((v) => ({
          id: v.Id,
          version: v.Version,
          packageHash: v.PackageHash,
          packagePath: v.PackagePath,
          uploadedByUserId: v.UploadedByUserId,
          createdAt: v.CreatedAt,
        })),
        source: activeDesc?.source || 'installed',
        overriddenByDev: !!activeDesc?.overriddenByDev || activeDesc?.source === 'dev',
        tableCount: activeDesc?.tables.length ?? 0,
      };
    });

    // Include pure-dev addons not in DB
    for (const a of active) {
      if (a.source !== 'dev') continue;
      if (data.some((d) => d.addonKey === a.addonKey)) continue;
      data.push({
        id: 0,
        addonKey: a.addonKey,
        name: a.name,
        description: a.description || null,
        isEnabled: true,
        activeVersionId: null,
        activeVersion: a.version,
        versions: [],
        source: 'dev',
        overriddenByDev: false,
        tableCount: a.tables.length,
      });
    }

    res.json({
      success: true,
      data: {
        addons: data,
        devMode: isAddonsDevModeEnabled(),
        reloadToken: getAddonsReloadToken(),
      },
    });
  } catch (error) {
    logger.error('Failed to list addons', { error: error instanceof Error ? error.message : error });
    res.status(500).json({ success: false, message: 'Failed to list addons' });
  }
});

/**
 * GET /api/addons/active
 * Authenticated loader catalog (session users; customers get empty list).
 */
router.get('/active', authenticateToken, async (req: AuthRequest, res: Response) => {
  try {
    if (req.user?.customerId) {
      return res.json({ success: true, data: { addons: [], reloadToken: getAddonsReloadToken(), devMode: false } });
    }
    const active = await resolveActiveAddons();
    res.json({
      success: true,
      data: {
        addons: active.map((a) => ({
          addonKey: a.addonKey,
          name: a.name,
          version: a.version,
          hostApi: a.hostApi,
          source: a.source,
          frontendEntryUrl: a.frontendEntryUrl,
          tables: a.tables,
        })),
        reloadToken: getAddonsReloadToken(),
        devMode: isAddonsDevModeEnabled(),
      },
    });
  } catch (error) {
    logger.error('Failed to list active addons', { error: error instanceof Error ? error.message : error });
    res.status(500).json({ success: false, message: 'Failed to list active addons' });
  }
});

/**
 * POST /api/addons/dev/reload
 */
router.post('/dev/reload', authenticateToken, requireAdmin, async (_req: AuthRequest, res: Response) => {
  try {
    if (!isAddonsDevModeEnabled()) {
      return res.status(400).json({ success: false, message: 'Addon dev mode is not enabled' });
    }
    const rows = await loadInstalledEnabledRows();
    const installedTables = collectInstalledTableNames(rows.filter((r) => r.IsEnabled));
    reloadDevAddons(installedTables);
    await syncActiveAddonTables();
    const token = bumpAddonsReloadToken();
    res.json({ success: true, data: { reloadToken: token }, message: 'Dev addons reloaded' });
  } catch (error) {
    logger.error('Failed to reload dev addons', { error: error instanceof Error ? error.message : error });
    res.status(500).json({ success: false, message: 'Failed to reload dev addons' });
  }
});

function extractZipFlattened(buf: Buffer, destDir: string): { ok: true } | { ok: false; message: string } {
  let zip: AdmZip;
  try {
    zip = new AdmZip(buf);
  } catch {
    return { ok: false, message: 'Invalid ZIP file' };
  }
  const tmp = `${destDir}__staging`;
  fs.mkdirSync(tmp, { recursive: true });
  for (const entry of zip.getEntries()) {
    if (entry.isDirectory) continue;
    const target = resolveUnderRoot(tmp, entry.entryName);
    if (!target) {
      fs.rmSync(tmp, { recursive: true, force: true });
      return { ok: false, message: `Unsafe path in ZIP: ${entry.entryName}` };
    }
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, entry.getData());
  }
  let root = tmp;
  const children = fs.readdirSync(tmp);
  if (
    children.length === 1 &&
    fs.statSync(path.join(tmp, children[0])).isDirectory() &&
    !fs.existsSync(path.join(tmp, 'manifest.json'))
  ) {
    root = path.join(tmp, children[0]);
  }
  fs.mkdirSync(path.dirname(destDir), { recursive: true });
  if (fs.existsSync(destDir)) fs.rmSync(destDir, { recursive: true, force: true });
  fs.cpSync(root, destDir, { recursive: true });
  fs.rmSync(tmp, { recursive: true, force: true });
  return { ok: true };
}

/**
 * POST /api/addons/upload
 */
router.post(
  '/upload',
  authenticateToken,
  requireAdmin,
  validateRequest(uploadSchema),
  async (req: AuthRequest, res: Response) => {
    try {
      const buf = decodeBase64Zip(String(req.body.fileData || ''));
      if (!buf || buf.length < 4) {
        return res.status(400).json({ success: false, message: 'Invalid ZIP payload' });
      }

      const probeDir = path.join(getRepoRoot(), 'data', 'addons', '_upload_tmp', `probe-${Date.now()}`);
      const extractedProbe = extractZipFlattened(buf, probeDir);
      if (!extractedProbe.ok) {
        return res.status(400).json({ success: false, message: extractedProbe.message });
      }

      const rows = await loadInstalledEnabledRows();
      const otherTables = collectInstalledTableNames(rows.filter((r) => r.IsEnabled));
      const validated = validateExtractedPackageDir(probeDir, otherTables);
      if (!validated.ok) {
        fs.rmSync(probeDir, { recursive: true, force: true });
        return res.status(400).json({ success: false, message: validated.message });
      }

      const { manifest } = validated.data;
      const finalExtract = extractZipToPackageDir(buf, manifest.id, manifest.version);
      if (!finalExtract.ok) {
        fs.rmSync(probeDir, { recursive: true, force: true });
        return res.status(400).json({ success: false, message: finalExtract.message });
      }

      // Prefer flattened layout into the final package dir
      fs.rmSync(finalExtract.packageDir, { recursive: true, force: true });
      fs.cpSync(probeDir, finalExtract.packageDir, { recursive: true });
      fs.rmSync(probeDir, { recursive: true, force: true });

      const finalValidated = validateExtractedPackageDir(finalExtract.packageDir, otherTables);
      if (!finalValidated.ok) {
        return res.status(400).json({ success: false, message: finalValidated.message });
      }

      const relPath = packagePathRelative(finalExtract.packageDir);
      const userId = req.user!.userId;

      const [existing] = await pool.execute<RowDataPacket[]>(
        `SELECT Id FROM Addons WHERE AddonKey = ?`,
        [manifest.id]
      );

      let addonId: number;
      if (existing[0]) {
        addonId = existing[0].Id;
        await pool.execute(
          `UPDATE Addons SET Name = ?, Description = ?, UpdatedAt = CURRENT_TIMESTAMP WHERE Id = ?`,
          [manifest.name, manifest.description || null, addonId]
        );
      } else {
        const [ins] = await pool.execute<ResultSetHeader>(
          `INSERT INTO Addons (AddonKey, Name, Description, IsEnabled) VALUES (?, ?, ?, 0)`,
          [manifest.id, manifest.name, manifest.description || null]
        );
        addonId = ins.insertId;
      }

      const [dup] = await pool.execute<RowDataPacket[]>(
        `SELECT Id FROM AddonVersions WHERE AddonId = ? AND Version = ?`,
        [addonId, manifest.version]
      );
      if (dup[0]) {
        return res.status(409).json({
          success: false,
          message: `Version ${manifest.version} already exists for ${manifest.id}`,
        });
      }

      const [ver] = await pool.execute<ResultSetHeader>(
        `INSERT INTO AddonVersions (AddonId, Version, ManifestJson, PackageHash, PackagePath, UploadedByUserId)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [
          addonId,
          manifest.version,
          JSON.stringify(finalValidated.data.manifest),
          finalExtract.hash,
          relPath,
          userId,
        ]
      );

      bumpAddonsReloadToken();
      res.status(201).json({
        success: true,
        data: {
          addonId,
          versionId: ver.insertId,
          addonKey: manifest.id,
          version: manifest.version,
        },
        message: 'Addon package uploaded',
      });
    } catch (error) {
      logger.error('Failed to upload addon', { error: error instanceof Error ? error.message : error });
      res.status(500).json({ success: false, message: 'Failed to upload addon' });
    }
  }
);

router.post(
  '/:id/activate',
  authenticateToken,
  requireAdmin,
  validateRequest(activateSchema),
  async (req: AuthRequest, res: Response) => {
    try {
      const addonId = Number(req.params.id);
      const versionId = Number(req.body.versionId);
      if (!Number.isFinite(addonId) || !Number.isFinite(versionId)) {
        return res.status(400).json({ success: false, message: 'Invalid id' });
      }
      const [versions] = await pool.execute<RowDataPacket[]>(
        `SELECT Id, AddonId, PackagePath FROM AddonVersions WHERE Id = ? AND AddonId = ?`,
        [versionId, addonId]
      );
      if (!versions[0]) {
        return res.status(404).json({ success: false, message: 'Version not found' });
      }
      const packageDir = path.isAbsolute(versions[0].PackagePath)
        ? versions[0].PackagePath
        : path.join(getRepoRoot(), versions[0].PackagePath);
      const validated = validateExtractedPackageDir(packageDir);
      if (!validated.ok) {
        return res.status(400).json({ success: false, message: validated.message });
      }
      await pool.execute(
        `UPDATE Addons SET ActiveVersionId = ?, IsEnabled = 1, UpdatedAt = CURRENT_TIMESTAMP WHERE Id = ?`,
        [versionId, addonId]
      );
      await syncActiveAddonTables();
      bumpAddonsReloadToken();
      res.json({ success: true, message: 'Addon version activated' });
    } catch (error) {
      logger.error('Failed to activate addon', { error: error instanceof Error ? error.message : error });
      res.status(500).json({ success: false, message: 'Failed to activate addon' });
    }
  }
);

router.post('/:id/enable', authenticateToken, requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const addonId = Number(req.params.id);
    const [rows] = await pool.execute<RowDataPacket[]>(
      `SELECT Id, ActiveVersionId FROM Addons WHERE Id = ?`,
      [addonId]
    );
    if (!rows[0]) return res.status(404).json({ success: false, message: 'Addon not found' });
    if (!rows[0].ActiveVersionId) {
      return res.status(400).json({ success: false, message: 'Activate a version before enabling' });
    }
    await pool.execute(`UPDATE Addons SET IsEnabled = 1, UpdatedAt = CURRENT_TIMESTAMP WHERE Id = ?`, [addonId]);
    await syncActiveAddonTables();
    bumpAddonsReloadToken();
    res.json({ success: true, message: 'Addon enabled' });
  } catch (error) {
    logger.error('Failed to enable addon', { error: error instanceof Error ? error.message : error });
    res.status(500).json({ success: false, message: 'Failed to enable addon' });
  }
});

router.post('/:id/disable', authenticateToken, requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const addonId = Number(req.params.id);
    await pool.execute(`UPDATE Addons SET IsEnabled = 0, UpdatedAt = CURRENT_TIMESTAMP WHERE Id = ?`, [addonId]);
    bumpAddonsReloadToken();
    res.json({ success: true, message: 'Addon disabled' });
  } catch (error) {
    logger.error('Failed to disable addon', { error: error instanceof Error ? error.message : error });
    res.status(500).json({ success: false, message: 'Failed to disable addon' });
  }
});

router.delete(
  '/:id/versions/:versionId',
  authenticateToken,
  requireAdmin,
  async (req: AuthRequest, res: Response) => {
    try {
      const addonId = Number(req.params.id);
      const versionId = Number(req.params.versionId);
      const [addons] = await pool.execute<RowDataPacket[]>(
        `SELECT Id, ActiveVersionId FROM Addons WHERE Id = ?`,
        [addonId]
      );
      if (!addons[0]) return res.status(404).json({ success: false, message: 'Addon not found' });
      if (Number(addons[0].ActiveVersionId) === versionId) {
        return res.status(400).json({ success: false, message: 'Cannot delete the active version' });
      }
      const [versions] = await pool.execute<RowDataPacket[]>(
        `SELECT Id, PackagePath FROM AddonVersions WHERE Id = ? AND AddonId = ?`,
        [versionId, addonId]
      );
      if (!versions[0]) return res.status(404).json({ success: false, message: 'Version not found' });
      await pool.execute(`DELETE FROM AddonVersions WHERE Id = ?`, [versionId]);
      const packageDir = path.isAbsolute(versions[0].PackagePath)
        ? versions[0].PackagePath
        : path.join(getRepoRoot(), versions[0].PackagePath);
      try {
        if (fs.existsSync(packageDir)) fs.rmSync(packageDir, { recursive: true, force: true });
        const zipPath = `${packageDir}.zip`;
        // also try sibling zip naming from getInstalledZipPath
        const parent = path.dirname(packageDir);
        const versionName = path.basename(packageDir);
        const altZip = path.join(parent, `${versionName}.zip`);
        if (fs.existsSync(altZip)) fs.rmSync(altZip, { force: true });
        if (fs.existsSync(zipPath)) fs.rmSync(zipPath, { force: true });
      } catch (err) {
        logger.warn('Failed to remove addon package files', {
          error: err instanceof Error ? err.message : err,
        });
      }
      res.json({ success: true, message: 'Version deleted' });
    } catch (error) {
      logger.error('Failed to delete addon version', { error: error instanceof Error ? error.message : error });
      res.status(500).json({ success: false, message: 'Failed to delete addon version' });
    }
  }
);

/**
 * GET /api/addons/assets/:addonKey?path=frontend/main.js
 */
router.get('/assets/:addonKey', authenticateToken, async (req: AuthRequest, res: Response) => {
  try {
    if (denyCustomer(req, res)) return;
    const addonKey = String(req.params.addonKey || '');
    const filePathParam = String(req.query.path || '');
    if (!filePathParam) {
      return res.status(400).json({ success: false, message: 'path query is required' });
    }
    const active = await resolveActiveAddons();
    const addon = active.find((a) => a.addonKey === addonKey);
    if (!addon) return res.status(404).json({ success: false, message: 'Addon not found' });
    const target = resolveUnderRoot(addon.packageDir, filePathParam);
    if (!target || !fs.existsSync(target) || fs.statSync(target).isDirectory()) {
      return res.status(404).json({ success: false, message: 'Asset not found' });
    }
    res.type(path.extname(target) === '.js' ? 'application/javascript' : path.extname(target));
    res.setHeader('Cache-Control', 'no-store');
    fs.createReadStream(target).pipe(res);
  } catch (error) {
    logger.error('Failed to serve addon asset', { error: error instanceof Error ? error.message : error });
    res.status(500).json({ success: false, message: 'Failed to serve asset' });
  }
});

async function resolveAddonForData(req: AuthRequest, res: Response) {
  if (denyCustomer(req, res)) return null;
  const addonKey = String(req.params.addonKey || '');
  const table = String(req.params.table || '');
  const active = await resolveActiveAddons();
  const addon = active.find((a) => a.addonKey === addonKey);
  if (!addon) {
    res.status(404).json({ success: false, message: 'Addon not found or disabled' });
    return null;
  }
  const schema = assertAddonOwnsTable(addon, table);
  if (!schema) {
    res.status(400).json({ success: false, message: 'Table not owned by this addon' });
    return null;
  }
  return { addon, schema };
}

router.get('/:addonKey/data/:table', authenticateToken, async (req: AuthRequest, res: Response) => {
  try {
    const ctx = await resolveAddonForData(req, res);
    if (!ctx) return;
    const limit = Number(req.query.limit || 50);
    const offset = Number(req.query.offset || 0);
    const filters: Record<string, string | number> = {};
    for (const [k, v] of Object.entries(req.query)) {
      if (k === 'limit' || k === 'offset') continue;
      if (typeof v === 'string' || typeof v === 'number') filters[k] = v;
    }
    const rows = await listAddonRows(ctx.schema, { limit, offset, filters });
    res.json({ success: true, data: rows });
  } catch (error) {
    logger.error('Addon data list failed', { error: error instanceof Error ? error.message : error });
    res.status(500).json({ success: false, message: 'Failed to list rows' });
  }
});

router.get('/:addonKey/data/:table/:id', authenticateToken, async (req: AuthRequest, res: Response) => {
  try {
    const ctx = await resolveAddonForData(req, res);
    if (!ctx) return;
    const row = await getAddonRow(ctx.schema, String(req.params.id));
    if (!row) return res.status(404).json({ success: false, message: 'Not found' });
    res.json({ success: true, data: row });
  } catch (error) {
    logger.error('Addon data get failed', { error: error instanceof Error ? error.message : error });
    res.status(500).json({ success: false, message: 'Failed to get row' });
  }
});

router.post('/:addonKey/data/:table', authenticateToken, async (req: AuthRequest, res: Response) => {
  try {
    const ctx = await resolveAddonForData(req, res);
    if (!ctx) return;
    const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
    const insertId = await insertAddonRow(ctx.schema, body);
    res.status(201).json({ success: true, data: { id: insertId } });
  } catch (error) {
    logger.error('Addon data create failed', { error: error instanceof Error ? error.message : error });
    res.status(500).json({ success: false, message: 'Failed to create row' });
  }
});

router.put('/:addonKey/data/:table/:id', authenticateToken, async (req: AuthRequest, res: Response) => {
  try {
    const ctx = await resolveAddonForData(req, res);
    if (!ctx) return;
    const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
    const ok = await updateAddonRow(ctx.schema, String(req.params.id), body);
    if (!ok) return res.status(404).json({ success: false, message: 'Not found or no fields' });
    res.json({ success: true, message: 'Updated' });
  } catch (error) {
    logger.error('Addon data update failed', { error: error instanceof Error ? error.message : error });
    res.status(500).json({ success: false, message: 'Failed to update row' });
  }
});

router.delete('/:addonKey/data/:table/:id', authenticateToken, async (req: AuthRequest, res: Response) => {
  try {
    const ctx = await resolveAddonForData(req, res);
    if (!ctx) return;
    const ok = await deleteAddonRow(ctx.schema, String(req.params.id));
    if (!ok) return res.status(404).json({ success: false, message: 'Not found' });
    res.json({ success: true, message: 'Deleted' });
  } catch (error) {
    logger.error('Addon data delete failed', { error: error instanceof Error ? error.message : error });
    res.status(500).json({ success: false, message: 'Failed to delete row' });
  }
});

export default router;
