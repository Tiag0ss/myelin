/**
 * Rebuild frontend/main.js from modular //@myelin-module sources (dev DX).
 * Mirrors extras/ide-extensions/vscode-addon-sdk codegen — keep logic in sync.
 */
import fs from 'fs';
import path from 'path';
import logger from '../../utils/logger';

const MODULE_HEADER_RE = /^\/\/\s*@myelin-module\s+(\S+)\s*$/m;

type FeatureModule = { key: string; kind: string; body: string };

function kindFromKey(key: string): string {
  if (key.startsWith('menus/')) return 'menus';
  if (key.startsWith('contributions/')) return 'contributions';
  return 'pages';
}

function walkJs(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  const out: string[] = [];
  for (const name of fs.readdirSync(dir)) {
    const p = path.join(dir, name);
    const st = fs.statSync(p);
    if (st.isDirectory()) out.push(...walkJs(p));
    else if (name.endsWith('.js') && name !== 'main.js') out.push(p);
  }
  return out;
}

function discoverModules(addonRoot: string): FeatureModule[] {
  const frontend = path.join(addonRoot, 'frontend');
  const files = [
    ...walkJs(path.join(frontend, 'pages')),
    ...walkJs(path.join(frontend, 'menus')),
    ...walkJs(path.join(frontend, 'contributions')),
  ];
  const modules: FeatureModule[] = [];
  for (const file of files) {
    const raw = fs.readFileSync(file, 'utf8');
    const m = raw.match(MODULE_HEADER_RE);
    if (!m) continue;
    const key = m[1];
    const body = raw.replace(MODULE_HEADER_RE, '').replace(/^\s*\n/, '').trim();
    modules.push({ key, kind: kindFromKey(key), body: body ? body + '\n' : '' });
  }
  const order: Record<string, number> = { pages: 0, menus: 1, contributions: 2 };
  modules.sort((a, b) => {
    const d = (order[a.kind] ?? 9) - (order[b.kind] ?? 9);
    return d !== 0 ? d : a.key.localeCompare(b.key);
  });
  return modules;
}

function readAddonId(addonRoot: string): string | null {
  try {
    const raw = JSON.parse(
      fs.readFileSync(path.join(addonRoot, 'manifest.json'), 'utf8')
    ) as { id?: string };
    return typeof raw.id === 'string' ? raw.id : null;
  } catch {
    return null;
  }
}

export function rebuildAddonFrontendBundle(addonRoot: string): boolean {
  const modules = discoverModules(addonRoot);
  if (!modules.length) return false;
  const addonId = readAddonId(addonRoot);
  if (!addonId) return false;

  const assignments = modules
    .map((m) => {
      const indented = m.body
        .split('\n')
        .map((line) => (line.length ? `  ${line}` : line))
        .join('\n');
      return (
        `MyelinAddonModules[${JSON.stringify(m.key)}] = function (MyelinAddon) {\n` +
        `${indented}` +
        (indented.endsWith('\n') ? '' : '\n') +
        `};\n`
      );
    })
    .join('\n');

  const calls = modules
    .map((m) => `    MyelinAddonModules[${JSON.stringify(m.key)}](MyelinAddon);`)
    .join('\n');

  const code =
    `/**\n` +
    ` * ${addonId} — generated frontend bundle (dev watch / IDE)\n` +
    ` */\n` +
    `/* global MyelinAddon */\n` +
    `(function () {\n` +
    `  var MyelinAddonModules = {};\n` +
    `\n` +
    assignments +
    `\n` +
    `  MyelinAddon.register({\n` +
    `    id: ${JSON.stringify(addonId)},\n` +
    `    setup() {\n` +
    (calls ? calls + '\n' : `    // no feature modules\n`) +
    `    },\n` +
    `  });\n` +
    `})();\n`;

  const mainPath = path.join(addonRoot, 'frontend', 'main.js');
  fs.mkdirSync(path.dirname(mainPath), { recursive: true });
  fs.writeFileSync(mainPath, code);
  return true;
}

/** Rebuild modular bundles under each immediate child of scan roots. */
export function rebuildDevFrontendBundles(scanRoots: string[]): number {
  let n = 0;
  for (const root of scanRoots) {
    if (!fs.existsSync(root)) continue;
    for (const name of fs.readdirSync(root)) {
      const dir = path.join(root, name);
      try {
        if (!fs.statSync(dir).isDirectory()) continue;
        if (!fs.existsSync(path.join(dir, 'manifest.json'))) continue;
        if (rebuildAddonFrontendBundle(dir)) {
          n += 1;
          logger.info('Rebuilt addon frontend bundle', { addonDir: dir });
        }
      } catch (error) {
        logger.warn('Addon frontend bundle rebuild skipped', {
          dir,
          error: error instanceof Error ? error.message : String(error),
        });
      }
    }
  }
  return n;
}
