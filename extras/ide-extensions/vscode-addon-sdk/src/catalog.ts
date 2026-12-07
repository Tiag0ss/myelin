import * as fs from 'fs';
import * as path from 'path';
import * as vscode from 'vscode';

export type CatalogItem = { id: string; documentation: string };

export type AddonSdkCatalog = {
  hostApi: number;
  generatedAt: string;
  targets: CatalogItem[];
  regions: CatalogItem[];
  types: CatalogItem[];
  events: CatalogItem[];
  saveEntities: string[];
  /** Core system table names (collision check for Addon_* tables). */
  coreTables?: string[];
  maxZipBytes?: number;
};

let cached: AddonSdkCatalog | null = null;

export function loadCatalog(extensionPath: string): AddonSdkCatalog {
  if (cached) return cached;
  const file = path.join(extensionPath, 'data', 'catalog.json');
  cached = JSON.parse(fs.readFileSync(file, 'utf8')) as AddonSdkCatalog;
  return cached;
}

/** True when document lives under a folder that has an addon-like manifest.json. */
export function isAddonJsDocument(doc: vscode.TextDocument): boolean {
  if (doc.languageId !== 'javascript' && doc.languageId !== 'typescript') {
    return false;
  }
  const fsPath = doc.uri.fsPath;
  if (!fsPath) return false;
  let dir = path.dirname(fsPath);
  for (let i = 0; i < 6; i++) {
    const manifestPath = path.join(dir, 'manifest.json');
    if (fs.existsSync(manifestPath)) {
      try {
        const raw = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as {
          hostApi?: unknown;
          id?: unknown;
        };
        if (typeof raw.hostApi === 'number' && typeof raw.id === 'string') {
          return true;
        }
      } catch {
        // ignore invalid json
      }
    }
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  // Still offer completions in extras/addons/** even without valid parse
  return /[/\\]addons[/\\]/.test(fsPath) && /frontend|backend/.test(fsPath);
}
