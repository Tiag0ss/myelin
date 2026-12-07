import * as fs from 'fs';
import * as path from 'path';
import * as vscode from 'vscode';

export type AddonManifest = {
  id: string;
  name?: string;
  version?: string;
  hostApi: number;
  description?: string;
  frontend?: { entry?: string };
  backend?: { entry?: string };
  permissions?: string[];
  tables?: string[];
  pages?: Array<Record<string, unknown>>;
  menus?: Array<Record<string, unknown>>;
  contributions?: Array<Record<string, unknown>>;
  events?: Array<Record<string, unknown>>;
  [key: string]: unknown;
};

export type AddonPackage = {
  root: string;
  manifestPath: string;
  manifest: AddonManifest;
};

function tryParseManifest(manifestPath: string): AddonManifest | null {
  try {
    const raw = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as Partial<AddonManifest>;
    if (typeof raw.hostApi === 'number' && typeof raw.id === 'string' && raw.id.trim()) {
      return raw as AddonManifest;
    }
  } catch {
    // ignore
  }
  return null;
}

/** Walk parents for a valid addon manifest.json. */
export function findAddonRootFromPath(startPath: string): AddonPackage | null {
  let dir = fs.existsSync(startPath) && fs.statSync(startPath).isDirectory()
    ? startPath
    : path.dirname(startPath);
  for (let i = 0; i < 8; i++) {
    const manifestPath = path.join(dir, 'manifest.json');
    if (fs.existsSync(manifestPath)) {
      const manifest = tryParseManifest(manifestPath);
      if (manifest) {
        return { root: dir, manifestPath, manifest };
      }
    }
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return null;
}

/**
 * Resolve addon package from a command URI, active editor, or QuickPick of
 * extras/addons/* packages in the workspace.
 */
export async function resolveAddonPackage(
  uri?: vscode.Uri
): Promise<AddonPackage | null> {
  if (uri?.fsPath) {
    const found = findAddonRootFromPath(uri.fsPath);
    if (found) return found;
  }

  const active = vscode.window.activeTextEditor?.document.uri.fsPath;
  if (active) {
    const found = findAddonRootFromPath(active);
    if (found) return found;
  }

  const folders = vscode.workspace.workspaceFolders;
  if (!folders?.length) {
    vscode.window.showErrorMessage('Open a workspace folder first.');
    return null;
  }

  const candidates: AddonPackage[] = [];
  for (const folder of folders) {
    for (const rel of ['extras/addons', 'addons']) {
      const base = path.join(folder.uri.fsPath, rel);
      if (!fs.existsSync(base)) continue;
      for (const name of fs.readdirSync(base)) {
        const dir = path.join(base, name);
        if (!fs.statSync(dir).isDirectory()) continue;
        const found = findAddonRootFromPath(dir);
        if (found) candidates.push(found);
      }
    }
  }

  if (!candidates.length) {
    vscode.window.showErrorMessage(
      'No addon package found. Open a manifest.json or scaffold a package first.'
    );
    return null;
  }

  if (candidates.length === 1) return candidates[0];

  const pick = await vscode.window.showQuickPick(
    candidates.map((c) => ({
      label: c.manifest.id,
      description: c.root,
      pkg: c,
    })),
    { placeHolder: 'Select addon package' }
  );
  return pick?.pkg ?? null;
}

export function readManifest(pkg: AddonPackage): AddonManifest {
  const manifest = tryParseManifest(pkg.manifestPath);
  if (!manifest) {
    throw new Error(`Invalid manifest at ${pkg.manifestPath}`);
  }
  return manifest;
}

export function writeManifest(pkg: AddonPackage, manifest: AddonManifest): void {
  fs.writeFileSync(pkg.manifestPath, JSON.stringify(manifest, null, 2) + '\n');
  pkg.manifest = manifest;
}
