import * as fs from 'fs';
import * as path from 'path';
import * as vscode from 'vscode';
import { spawnSync } from 'child_process';
import { resolveAddonPackage } from '../addonRoot';
import { rebuildFrontendBundle } from '../codegen/mainJs';
import { bumpPatchVersion } from '../codegen/manifestEdit';
import { validateAddonPackage } from './validate';
import { loadCatalog } from '../catalog';

const SKIP_DIR = new Set(['node_modules', '.git', '.vsix']);
const SKIP_FILE_RE = /\.(vsix)$/i;

function collectFiles(root: string, dir: string = root, out: string[] = []): string[] {
  for (const name of fs.readdirSync(dir)) {
    if (SKIP_DIR.has(name)) continue;
    const abs = path.join(dir, name);
    const st = fs.statSync(abs);
    if (st.isDirectory()) {
      collectFiles(root, abs, out);
    } else if (!SKIP_FILE_RE.test(name)) {
      out.push(path.relative(root, abs));
    }
  }
  return out;
}

function zipWithCli(addonRoot: string, zipPath: string, files: string[]): boolean {
  const zipBin = spawnSync('zip', ['-q', '-r', zipPath, ...files], {
    cwd: addonRoot,
    encoding: 'utf8',
  });
  return zipBin.status === 0;
}

/** Minimal stored (no compression) ZIP writer when `zip` CLI is missing. */
function zipStoreOnly(addonRoot: string, zipPath: string, files: string[]): void {
  const parts: Buffer[] = [];
  const central: Buffer[] = [];
  let offset = 0;

  const u16 = (n: number) => {
    const b = Buffer.alloc(2);
    b.writeUInt16LE(n, 0);
    return b;
  };
  const u32 = (n: number) => {
    const b = Buffer.alloc(4);
    b.writeUInt32LE(n, 0);
    return b;
  };

  for (const rel of files) {
    const data = fs.readFileSync(path.join(addonRoot, rel));
    const nameBuf = Buffer.from(rel.replace(/\\/g, '/'), 'utf8');
    const local = Buffer.concat([
      u32(0x04034b50),
      u16(20),
      u16(0),
      u16(0),
      u16(0),
      u16(0),
      u32(0), // crc skipped for store-only simplicity — set 0
      u32(data.length),
      u32(data.length),
      u16(nameBuf.length),
      u16(0),
      nameBuf,
      data,
    ]);
    // CRC32 properly
    const crc = crc32(data);
    local.writeUInt32LE(crc, 14);

    const cen = Buffer.concat([
      u32(0x02014b50),
      u16(20),
      u16(20),
      u16(0),
      u16(0),
      u16(0),
      u16(0),
      u32(crc),
      u32(data.length),
      u32(data.length),
      u16(nameBuf.length),
      u16(0),
      u16(0),
      u16(0),
      u16(0),
      u32(0),
      u32(offset),
      nameBuf,
    ]);
    parts.push(local);
    central.push(cen);
    offset += local.length;
  }

  const centralBuf = Buffer.concat(central);
  const end = Buffer.concat([
    u32(0x06054b50),
    u16(0),
    u16(0),
    u16(files.length),
    u16(files.length),
    u32(centralBuf.length),
    u32(offset),
    u16(0),
  ]);
  fs.writeFileSync(zipPath, Buffer.concat([...parts, centralBuf, end]));
}

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1;
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

export async function wizardPackageZip(
  extensionPath: string,
  uri?: vscode.Uri
): Promise<void> {
  const pkg = await resolveAddonPackage(uri);
  if (!pkg) return;

  rebuildFrontendBundle(pkg.root, pkg.manifest.id);

  const issues = validateAddonPackage(pkg, extensionPath);
  const errors = issues.filter((i) => i.severity === 'error');
  if (errors.length) {
    const go = await vscode.window.showWarningMessage(
      `Validation has ${errors.length} error(s). Package anyway?`,
      'Package anyway',
      'Cancel'
    );
    if (go !== 'Package anyway') return;
  }

  const bump = await vscode.window.showQuickPick(
    [
      { label: 'Keep version', description: String(pkg.manifest.version || '0.1.0') },
      { label: 'Bump patch', description: 'Increment manifest.version patch' },
    ],
    { placeHolder: 'Version before ZIP?' }
  );
  if (!bump) return;
  if (bump.label === 'Bump patch') {
    bumpPatchVersion(pkg);
  }

  const version = String(pkg.manifest.version || '0.1.0');
  const defaultName = `${pkg.manifest.id}-${version}.zip`;
  const uriOut = await vscode.window.showSaveDialog({
    defaultUri: vscode.Uri.file(path.join(pkg.root, '..', defaultName)),
    filters: { ZIP: ['zip'] },
    saveLabel: 'Package addon',
  });
  if (!uriOut) return;

  const files = collectFiles(pkg.root);
  if (!files.length) {
    vscode.window.showErrorMessage('Addon folder is empty.');
    return;
  }

  const zipPath = uriOut.fsPath;
  if (fs.existsSync(zipPath)) fs.unlinkSync(zipPath);

  let ok = zipWithCli(pkg.root, zipPath, files);
  if (!ok) {
    zipStoreOnly(pkg.root, zipPath, files);
  }

  const size = fs.statSync(zipPath).size;
  const catalog = loadCatalog(extensionPath) as { maxZipBytes?: number };
  const maxBytes = catalog.maxZipBytes || 25 * 1024 * 1024;
  if (size > maxBytes) {
    vscode.window.showWarningMessage(
      `ZIP is ${(size / (1024 * 1024)).toFixed(1)} MB (limit ~${Math.round(maxBytes / (1024 * 1024))} MB)`
    );
  } else {
    vscode.window.showInformationMessage(`Packaged ${path.basename(zipPath)} (${size} bytes)`);
  }
}
