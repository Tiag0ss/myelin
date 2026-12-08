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
  scanDevAddons,
} from './devLoader';
import {
  getAddonsDataRoot,
  getDevAddonScanRoots,
  getRepoRoot,
  isAddonsDevModeEnabled,
} from './paths';
import { rebuildDevFrontendBundles } from './frontendBundle';
import {
  assertAddonOwnsTable,
  deleteAddonRow,
  getAddonRow,
  insertAddonRow,
  listAddonRows,
  updateAddonRow,
} from './addonData';
import {
  filterAddonsByUserAccess,
  getDisabledAddonKeysForUser,
  isAddonEnabledForUser,
  listAddonUserAccess,
  setAddonUserAccess,
  summarizeAddonUserAccess,
} from './userAccess';
import { unloadBackendAddon } from './backendRuntime';

const router = Router();

function removeAddonPackageFiles(packagePath: string): void {
  const packageDir = path.isAbsolute(packagePath)
    ? packagePath
    : path.join(getRepoRoot(), packagePath);
  try {
    if (fs.existsSync(packageDir)) fs.rmSync(packageDir, { recursive: true, force: true });
    const parent = path.dirname(packageDir);
    const versionName = path.basename(packageDir);
    const altZip = path.join(parent, `${versionName}.zip`);
    const zipPath = `${packageDir}.zip`;
    if (fs.existsSync(altZip)) fs.rmSync(altZip, { force: true });
    if (fs.existsSync(zipPath)) fs.rmSync(zipPath, { force: true });
  } catch (err) {
    logger.warn('Failed to remove addon package files', {
      error: err instanceof Error ? err.message : err,
      packagePath,
    });
  }
}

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

const userAccessPutSchema = z
  .object({
    userId: z.union([z.number().int().positive(), z.string().regex(/^\d+$/)]),
    enabled: z.union([z.boolean(), z.number(), z.string()]),
  })
  .passthrough();

function coerceEnabledFlag(raw: unknown): boolean {
  if (typeof raw === 'boolean') return raw;
  if (typeof raw === 'number') return raw === 1;
  const s = String(raw).trim().toLowerCase();
  return s === '1' || s === 'true' || s === 'yes';
}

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
    const scannedDev = isAddonsDevModeEnabled()
      ? scanDevAddons(collectInstalledTableNames(rows.filter((r) => r.IsEnabled)))
      : [];
    const scannedDevByKey = new Map(scannedDev.map((d) => [d.addonKey, d]));

    const catalogKeys = [
      ...rows.map((row) => String(row.AddonKey)),
      ...scannedDev.map((d) => d.addonKey),
    ];
    const userAccessByKey = await summarizeAddonUserAccess([...new Set(catalogKeys)]);
    const emptyUserAccess = { enabled: 0, disabled: 0, disabledUsernames: [] as string[] };

    const data = rows.map((row) => {
      const activeDesc = activeByKey.get(row.AddonKey);
      const dev = scannedDevByKey.get(row.AddonKey);
      const hasInstalledPackage = !!(row.PackagePath || (versionsByAddon.get(row.Id) || []).length > 0);
      // Prefer installed label when a package exists; Dev badge is separate so Active toggle does not reshuffle columns.
      const source = hasInstalledPackage ? 'installed' : 'dev';
      let tableCount = activeDesc?.tables.length ?? 0;
      if (!tableCount && dev) tableCount = dev.validated.tables.length;
      if (!tableCount && row.PackagePath) {
        try {
          const abs = path.isAbsolute(row.PackagePath)
            ? row.PackagePath
            : path.join(getRepoRoot(), row.PackagePath);
          const validated = validateExtractedPackageDir(abs);
          if (validated.ok) tableCount = validated.data.tables.length;
        } catch {
          // ignore
        }
      }
      return {
        id: row.Id,
        addonKey: row.AddonKey,
        name: row.Name,
        description: row.Description,
        isEnabled: !!row.IsEnabled,
        activeVersionId: row.ActiveVersionId,
        activeVersion: row.Version || (dev ? dev.validated.manifest.version : null),
        versions: (versionsByAddon.get(row.Id) || []).map((v) => ({
          id: v.Id,
          version: v.Version,
          packageHash: v.PackageHash,
          packagePath: v.PackagePath,
          uploadedByUserId: v.UploadedByUserId,
          createdAt: v.CreatedAt,
        })),
        source,
        hasDevOverlay: !!dev,
        overriddenByDev: !!dev && hasInstalledPackage,
        tableCount,
        userAccess: userAccessByKey.get(row.AddonKey) || emptyUserAccess,
      };
    });

    // Include pure-dev packages not yet registered in Addons (inactive until Active is turned on)
    for (const d of scannedDev) {
      if (data.some((row) => row.addonKey === d.addonKey)) continue;
      data.push({
        id: 0,
        addonKey: d.addonKey,
        name: d.validated.manifest.name,
        description: d.validated.manifest.description || null,
        isEnabled: false,
        activeVersionId: null,
        activeVersion: d.validated.manifest.version,
        versions: [],
        source: 'dev',
        hasDevOverlay: true,
        overriddenByDev: false,
        tableCount: d.validated.tables.length,
        userAccess: userAccessByKey.get(d.addonKey) || emptyUserAccess,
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
    const disabledKeys = await getDisabledAddonKeysForUser(req.user!.userId);
    const forUser = filterAddonsByUserAccess(active, disabledKeys);
    res.json({
      success: true,
      data: {
        addons: forUser.map((a) => ({
          addonKey: a.addonKey,
          name: a.name,
          version: a.version,
          hostApi: a.hostApi,
          source: a.source,
          frontendEntryUrl: a.frontendEntryUrl,
          tables: a.tables,
          permissions: a.permissions,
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
    rebuildDevFrontendBundles(getDevAddonScanRoots());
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

      // Select this version as the package version when none is selected yet — do NOT enable (Active stays off).
      const [cur] = await pool.execute<RowDataPacket[]>(
        `SELECT ActiveVersionId FROM Addons WHERE Id = ?`,
        [addonId]
      );
      if (!cur[0]?.ActiveVersionId) {
        await pool.execute(
          `UPDATE Addons SET ActiveVersionId = ?, IsEnabled = 0, UpdatedAt = CURRENT_TIMESTAMP WHERE Id = ?`,
          [ver.insertId, addonId]
        );
      }

      bumpAddonsReloadToken();
      res.status(201).json({
        success: true,
        data: {
          addonId,
          versionId: ver.insertId,
          addonKey: manifest.id,
          version: manifest.version,
          isEnabled: false,
        },
        message: 'Addon package installed (inactive). Turn Active on to load it.',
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
      const [cur] = await pool.execute<RowDataPacket[]>(
        `SELECT IsEnabled FROM Addons WHERE Id = ?`,
        [addonId]
      );
      // Set selected package version only — runtime load requires IsEnabled (Active).
      await pool.execute(
        `UPDATE Addons SET ActiveVersionId = ?, UpdatedAt = CURRENT_TIMESTAMP WHERE Id = ?`,
        [versionId, addonId]
      );
      if (cur[0]?.IsEnabled) {
        await syncActiveAddonTables();
      }
      bumpAddonsReloadToken();
      res.json({
        success: true,
        message: 'Package version selected. Turn Active on to load the addon at runtime.',
      });
    } catch (error) {
      logger.error('Failed to activate addon', { error: error instanceof Error ? error.message : error });
      res.status(500).json({ success: false, message: 'Failed to set addon version' });
    }
  }
);

/**
 * POST /api/addons/by-key/:addonKey/enable|disable
 * Toggle Active for installed addons or pure-dev overlays (creates Addons row when needed).
 */
router.post('/by-key/:addonKey/enable', authenticateToken, requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const addonKey = String(req.params.addonKey || '');
    if (!addonKey) return res.status(400).json({ success: false, message: 'addonKey required' });

    const [existing] = await pool.execute<RowDataPacket[]>(
      `SELECT Id, ActiveVersionId FROM Addons WHERE AddonKey = ?`,
      [addonKey]
    );

    if (existing[0]) {
      const hasVersion = !!existing[0].ActiveVersionId;
      const hasDev = scanDevAddons(new Set()).some((d) => d.addonKey === addonKey);
      if (!hasVersion && !hasDev) {
        return res.status(400).json({
          success: false,
          message: 'Select a package version before turning Active on',
        });
      }
      await pool.execute(`UPDATE Addons SET IsEnabled = 1, UpdatedAt = CURRENT_TIMESTAMP WHERE Id = ?`, [
        existing[0].Id,
      ]);
    } else {
      const rows = await loadInstalledEnabledRows();
      const installedTables = collectInstalledTableNames(rows.filter((r) => r.IsEnabled));
      const dev = scanDevAddons(installedTables).find((d) => d.addonKey === addonKey);
      if (!dev) {
        return res.status(404).json({ success: false, message: 'Addon not found' });
      }
      await pool.execute(
        `INSERT INTO Addons (AddonKey, Name, Description, IsEnabled) VALUES (?, ?, ?, 1)`,
        [addonKey, dev.validated.manifest.name, dev.validated.manifest.description || null]
      );
    }

    await syncActiveAddonTables();
    bumpAddonsReloadToken();
    res.json({ success: true, message: 'Addon is now active' });
  } catch (error) {
    logger.error('Failed to enable addon by key', { error: error instanceof Error ? error.message : error });
    res.status(500).json({ success: false, message: 'Failed to activate addon' });
  }
});

router.post('/by-key/:addonKey/disable', authenticateToken, requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const addonKey = String(req.params.addonKey || '');
    if (!addonKey) return res.status(400).json({ success: false, message: 'addonKey required' });
    const [existing] = await pool.execute<RowDataPacket[]>(
      `SELECT Id FROM Addons WHERE AddonKey = ?`,
      [addonKey]
    );
    if (existing[0]) {
      await pool.execute(`UPDATE Addons SET IsEnabled = 0, UpdatedAt = CURRENT_TIMESTAMP WHERE Id = ?`, [
        existing[0].Id,
      ]);
    } else {
      const rows = await loadInstalledEnabledRows();
      const installedTables = collectInstalledTableNames(rows.filter((r) => r.IsEnabled));
      const dev = scanDevAddons(installedTables).find((d) => d.addonKey === addonKey);
      if (!dev) {
        return res.status(404).json({ success: false, message: 'Addon not found' });
      }
      await pool.execute(
        `INSERT INTO Addons (AddonKey, Name, Description, IsEnabled) VALUES (?, ?, ?, 0)`,
        [addonKey, dev.validated.manifest.name, dev.validated.manifest.description || null]
      );
    }
    bumpAddonsReloadToken();
    res.json({ success: true, message: 'Addon is now inactive' });
  } catch (error) {
    logger.error('Failed to disable addon by key', { error: error instanceof Error ? error.message : error });
    res.status(500).json({ success: false, message: 'Failed to deactivate addon' });
  }
});

router.post('/:id/enable', authenticateToken, requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const addonId = Number(req.params.id);
    const [rows] = await pool.execute<RowDataPacket[]>(
      `SELECT Id, AddonKey, ActiveVersionId FROM Addons WHERE Id = ?`,
      [addonId]
    );
    if (!rows[0]) return res.status(404).json({ success: false, message: 'Addon not found' });
    const hasDev = scanDevAddons(new Set()).some((d) => d.addonKey === rows[0].AddonKey);
    if (!rows[0].ActiveVersionId && !hasDev) {
      return res.status(400).json({
        success: false,
        message: 'Select a package version before turning Active on',
      });
    }
    await pool.execute(`UPDATE Addons SET IsEnabled = 1, UpdatedAt = CURRENT_TIMESTAMP WHERE Id = ?`, [addonId]);
    await syncActiveAddonTables();
    bumpAddonsReloadToken();
    res.json({ success: true, message: 'Addon is now active' });
  } catch (error) {
    logger.error('Failed to enable addon', { error: error instanceof Error ? error.message : error });
    res.status(500).json({ success: false, message: 'Failed to activate addon' });
  }
});

router.post('/:id/disable', authenticateToken, requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const addonId = Number(req.params.id);
    await pool.execute(`UPDATE Addons SET IsEnabled = 0, UpdatedAt = CURRENT_TIMESTAMP WHERE Id = ?`, [addonId]);
    bumpAddonsReloadToken();
    res.json({ success: true, message: 'Addon is now inactive' });
  } catch (error) {
    logger.error('Failed to disable addon', { error: error instanceof Error ? error.message : error });
    res.status(500).json({ success: false, message: 'Failed to deactivate addon' });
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
        return res.status(400).json({
          success: false,
          message: 'Cannot delete the selected package version',
        });
      }
      const [versions] = await pool.execute<RowDataPacket[]>(
        `SELECT Id, PackagePath FROM AddonVersions WHERE Id = ? AND AddonId = ?`,
        [versionId, addonId]
      );
      if (!versions[0]) return res.status(404).json({ success: false, message: 'Version not found' });
      await pool.execute(`DELETE FROM AddonVersions WHERE Id = ?`, [versionId]);
      removeAddonPackageFiles(String(versions[0].PackagePath || ''));
      res.json({ success: true, message: 'Version deleted' });
    } catch (error) {
      logger.error('Failed to delete addon version', { error: error instanceof Error ? error.message : error });
      res.status(500).json({ success: false, message: 'Failed to delete addon version' });
    }
  }
);

/**
 * DELETE /api/addons/:id
 * Remove an installed addon (all versions + package files + user overrides).
 * Does not DROP Addon_* data tables.
 */
router.delete('/:id', authenticateToken, requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const addonId = Number(req.params.id);
    if (!Number.isFinite(addonId) || addonId <= 0) {
      return res.status(400).json({ success: false, message: 'Invalid addon id' });
    }
    const [addons] = await pool.execute<RowDataPacket[]>(
      `SELECT Id, AddonKey, IsEnabled FROM Addons WHERE Id = ?`,
      [addonId]
    );
    if (!addons[0]) return res.status(404).json({ success: false, message: 'Addon not found' });
    const addonKey = String(addons[0].AddonKey || '');

    if (Number(addons[0].IsEnabled) === 1) {
      await pool.execute(`UPDATE Addons SET IsEnabled = 0, UpdatedAt = CURRENT_TIMESTAMP WHERE Id = ?`, [
        addonId,
      ]);
    }
    unloadBackendAddon(addonKey);

    await pool.execute(`UPDATE Addons SET ActiveVersionId = NULL, UpdatedAt = CURRENT_TIMESTAMP WHERE Id = ?`, [
      addonId,
    ]);

    const [versions] = await pool.execute<RowDataPacket[]>(
      `SELECT Id, PackagePath FROM AddonVersions WHERE AddonId = ?`,
      [addonId]
    );
    for (const v of versions) {
      removeAddonPackageFiles(String(v.PackagePath || ''));
    }
    await pool.execute(`DELETE FROM AddonVersions WHERE AddonId = ?`, [addonId]);
    await pool.execute(`DELETE FROM AddonUserAccess WHERE AddonKey = ?`, [addonKey]);
    await pool.execute(`DELETE FROM Addons WHERE Id = ?`, [addonId]);

    try {
      const addonRoot = path.join(getAddonsDataRoot(), addonKey);
      if (fs.existsSync(addonRoot)) {
        const left = fs.readdirSync(addonRoot);
        if (left.length === 0) fs.rmSync(addonRoot, { recursive: true, force: true });
      }
    } catch (err) {
      logger.warn('Failed to remove empty addon data directory', {
        error: err instanceof Error ? err.message : err,
        addonKey,
      });
    }

    bumpAddonsReloadToken();
    res.json({
      success: true,
      message: 'Addon removed (Addon_* tables were kept)',
      data: { addonKey },
    });
  } catch (error) {
    logger.error('Failed to remove addon', { error: error instanceof Error ? error.message : error });
    res.status(500).json({ success: false, message: 'Failed to remove addon' });
  }
});

/**
 * GET /api/addons/:addonKey/user-access
 * Admin: list internal users with effective per-user access for this addon (default on).
 */
router.get('/:addonKey/user-access', authenticateToken, requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const addonKey = String(req.params.addonKey || '').trim();
    if (!addonKey) {
      return res.status(400).json({ success: false, message: 'addonKey is required' });
    }
    const search = typeof req.query.search === 'string' ? req.query.search : undefined;
    const users = await listAddonUserAccess(addonKey, search);
    res.json({ success: true, data: { addonKey, users } });
  } catch (error) {
    logger.error('Failed to list addon user access', {
      error: error instanceof Error ? error.message : error,
    });
    res.status(500).json({ success: false, message: 'Failed to list addon user access' });
  }
});

/**
 * PUT /api/addons/:addonKey/user-access
 * Admin: enable (remove override) or disable (IsEnabled=0) for one user.
 */
router.put(
  '/:addonKey/user-access',
  authenticateToken,
  requireAdmin,
  validateRequest(userAccessPutSchema),
  async (req: AuthRequest, res: Response) => {
    try {
      const addonKey = String(req.params.addonKey || '').trim();
      if (!addonKey) {
        return res.status(400).json({ success: false, message: 'addonKey is required' });
      }
      const userId = Number(req.body.userId);
      const enabled = coerceEnabledFlag(req.body.enabled);
      if (!Number.isFinite(userId) || userId <= 0) {
        return res.status(400).json({ success: false, message: 'userId is required' });
      }

      const [userRows] = await pool.execute<RowDataPacket[]>(
        `SELECT Id, CustomerId FROM Users WHERE Id = ?`,
        [userId]
      );
      if (!userRows[0]) {
        return res.status(404).json({ success: false, message: 'User not found' });
      }
      if (userRows[0].CustomerId != null) {
        return res.status(400).json({ success: false, message: 'Customer portal users cannot use addons' });
      }

      await setAddonUserAccess(userId, addonKey, enabled);
      res.json({
        success: true,
        data: { addonKey, userId, enabled },
        message: enabled ? 'Addon enabled for user' : 'Addon disabled for user',
      });
    } catch (error) {
      logger.error('Failed to set addon user access', {
        error: error instanceof Error ? error.message : error,
      });
      res.status(500).json({ success: false, message: 'Failed to set addon user access' });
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
    if (!(await isAddonEnabledForUser(req.user!.userId, addonKey))) {
      return res.status(403).json({ success: false, message: 'Addon disabled for this user' });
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
  if (!(await isAddonEnabledForUser(req.user!.userId, addonKey))) {
    res.status(403).json({ success: false, message: 'Addon disabled for this user' });
    return null;
  }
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
