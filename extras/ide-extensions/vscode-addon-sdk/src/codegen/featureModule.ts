import * as fs from 'fs';
import * as path from 'path';

export type FeatureKind = 'pages' | 'menus' | 'contributions';

export type FeatureModule = {
  key: string;
  kind: FeatureKind;
  filePath: string;
  /** Statements that run inside register(MyelinAddon) { … } */
  body: string;
};

const MODULE_HEADER_RE = /^\/\/\s*@myelin-module\s+(\S+)\s*$/m;

export function moduleKeyToRelPath(key: string): string {
  // pages/home → frontend/pages/home.js
  // contributions/foo → frontend/contributions/foo.js
  const parts = key.split('/');
  if (parts.length < 2) {
    return path.join('frontend', 'modules', `${key}.js`);
  }
  return path.join('frontend', ...parts.slice(0, -1), `${parts[parts.length - 1]}.js`);
}

export function kindFromKey(key: string): FeatureKind {
  if (key.startsWith('menus/')) return 'menus';
  if (key.startsWith('contributions/')) return 'contributions';
  return 'pages';
}

export function parseModuleFile(filePath: string): FeatureModule | null {
  if (!fs.existsSync(filePath)) return null;
  const raw = fs.readFileSync(filePath, 'utf8');
  const m = raw.match(MODULE_HEADER_RE);
  if (!m) return null;
  const key = m[1];
  const body = raw.replace(MODULE_HEADER_RE, '').replace(/^\s*\n/, '').trimEnd();
  return {
    key,
    kind: kindFromKey(key),
    filePath,
    body: body.trim() ? body.trim() + '\n' : '',
  };
}

export function writeFeatureModule(
  addonRoot: string,
  key: string,
  body: string
): string {
  const rel = moduleKeyToRelPath(key);
  const abs = path.join(addonRoot, rel);
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  const content =
    `// @myelin-module ${key}\n` +
    `// Edit this module; run “Myelin Addon: Rebuild frontend bundle” (or any wizard) to refresh frontend/main.js.\n` +
    `${body.trim()}\n`;
  fs.writeFileSync(abs, content);
  return abs;
}

function walkJsFiles(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  const out: string[] = [];
  for (const name of fs.readdirSync(dir)) {
    const p = path.join(dir, name);
    const st = fs.statSync(p);
    if (st.isDirectory()) out.push(...walkJsFiles(p));
    else if (name.endsWith('.js') && name !== 'main.js') out.push(p);
  }
  return out;
}

/** Discover feature modules under frontend/{pages,menus,contributions}. */
export function discoverFeatureModules(addonRoot: string): FeatureModule[] {
  const frontend = path.join(addonRoot, 'frontend');
  const files = [
    ...walkJsFiles(path.join(frontend, 'pages')),
    ...walkJsFiles(path.join(frontend, 'menus')),
    ...walkJsFiles(path.join(frontend, 'contributions')),
  ];
  const modules: FeatureModule[] = [];
  for (const file of files) {
    const mod = parseModuleFile(file);
    if (mod) modules.push(mod);
  }
  const order: Record<FeatureKind, number> = {
    pages: 0,
    menus: 1,
    contributions: 2,
  };
  modules.sort((a, b) => {
    const d = order[a.kind] - order[b.kind];
    if (d !== 0) return d;
    return a.key.localeCompare(b.key);
  });
  return modules;
}

export function deleteFeatureModule(addonRoot: string, key: string): void {
  const abs = path.join(addonRoot, moduleKeyToRelPath(key));
  if (fs.existsSync(abs)) fs.unlinkSync(abs);
}
