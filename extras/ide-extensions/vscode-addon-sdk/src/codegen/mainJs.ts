import * as fs from 'fs';
import * as path from 'path';
import { discoverFeatureModules } from './featureModule';

/**
 * Host loads a single frontend.entry script. Rebuild concatenates modular
 * sources into frontend/main.js so MyelinAddonModules work at runtime.
 */
export function rebuildFrontendBundle(addonRoot: string, addonId: string): string {
  const modules = discoverFeatureModules(addonRoot);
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
    ` * ${addonId} — generated frontend bundle\n` +
    ` * DO NOT edit by hand. Source modules live under frontend/pages|menus|contributions/.\n` +
    ` * Rebuild via Myelin Addon wizards or “Rebuild frontend bundle”.\n` +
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
    (calls ? calls + '\n' : `    // no feature modules yet\n`) +
    `    },\n` +
    `  });\n` +
    `})();\n`;

  const mainPath = path.join(addonRoot, 'frontend', 'main.js');
  fs.mkdirSync(path.dirname(mainPath), { recursive: true });
  fs.writeFileSync(mainPath, code);
  return mainPath;
}
