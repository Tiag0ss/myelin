import * as fs from 'fs';
import * as path from 'path';
import * as vscode from 'vscode';
import { loadCatalog } from './catalog';
import { writeFeatureModule } from './codegen/featureModule';
import { rebuildFrontendBundle } from './codegen/mainJs';
import { pascalFromSlug, slugify } from './naming';
import {
  TEMPLATE_PICKS,
  applyTemplate,
  type TemplateId,
} from './templates';
import type { AddonPackage } from './addonRoot';

export async function scaffoldAddonPackage(
  context: vscode.ExtensionContext
): Promise<void> {
  const folders = vscode.workspace.workspaceFolders;
  if (!folders?.length) {
    vscode.window.showErrorMessage('Open a workspace folder first.');
    return;
  }
  const workspaceRoot = folders[0].uri.fsPath;
  const catalog = loadCatalog(context.extensionPath);

  const nameInput = await vscode.window.showInputBox({
    prompt: 'Addon display name',
    placeHolder: 'My Addon',
    validateInput: (v) => (v.trim() ? null : 'Name is required'),
  });
  if (!nameInput) return;

  const defaultId = slugify(nameInput) || 'my-addon';
  const idInput = await vscode.window.showInputBox({
    prompt: 'Addon id (lowercase slug)',
    value: defaultId,
    validateInput: (v) => {
      const s = slugify(v);
      if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(s)) {
        return 'Use a lowercase slug like my-addon';
      }
      return null;
    },
  });
  if (!idInput) return;
  const id = slugify(idInput);

  const cfg = vscode.workspace.getConfiguration('myelinAddon');
  const defaultRoot = (
    cfg.get<string>('scaffoldDefaultRoot') || 'extras/addons'
  ).replace(/^[/\\]+|[/\\]+$/g, '');

  const rootPick = await vscode.window.showQuickPick(
    [
      { label: defaultRoot, description: 'Configured default' },
      { label: 'Choose folder…', description: 'Pick a destination' },
    ],
    { placeHolder: 'Where should the package be created?' }
  );
  if (!rootPick) return;

  let parentDir: string;
  if (rootPick.label === 'Choose folder…') {
    const uris = await vscode.window.showOpenDialog({
      canSelectFiles: false,
      canSelectFolders: true,
      canSelectMany: false,
      openLabel: 'Select parent folder',
      defaultUri: vscode.Uri.file(path.join(workspaceRoot, defaultRoot)),
    });
    if (!uris?.[0]) return;
    parentDir = uris[0].fsPath;
  } else {
    parentDir = path.join(workspaceRoot, defaultRoot);
  }

  const dest = path.join(parentDir, id);
  if (fs.existsSync(dest)) {
    vscode.window.showErrorMessage(`Folder already exists: ${dest}`);
    return;
  }

  const templatePick = await vscode.window.showQuickPick(TEMPLATE_PICKS, {
    placeHolder: 'Starter template',
  });
  if (!templatePick) return;
  const templateId = templatePick.id as TemplateId;

  const includeBackend = await vscode.window.showQuickPick(
    [
      { label: 'Frontend only', description: 'manifest + modular frontend' },
      {
        label: 'Frontend + backend',
        description: 'Also backend/main.js (VM hooks)',
      },
    ],
    { placeHolder: 'Package contents' }
  );
  if (!includeBackend) return;
  const withBackend = includeBackend.label.includes('backend');

  fs.mkdirSync(path.join(dest, 'frontend', 'pages'), { recursive: true });
  if (withBackend) fs.mkdirSync(path.join(dest, 'backend'), { recursive: true });

  const displayName = nameInput.trim();
  const href = `/addons/${id}/home`;
  const manifest = {
    id,
    name: displayName,
    version: '0.1.0',
    description: `${displayName} — Myelin addon`,
    hostApi: catalog.hostApi,
    frontend: { entry: 'frontend/main.js' },
    ...(withBackend ? { backend: { entry: 'backend/main.js' } } : {}),
    permissions: [] as string[],
    pages: [{ path: 'home', title: displayName, menu: true }],
    menus: [
      {
        id: `${id}.home`,
        label: displayName,
        href,
        section: 'extensions',
        order: 10,
      },
    ],
  };
  fs.writeFileSync(
    path.join(dest, 'manifest.json'),
    JSON.stringify(manifest, null, 2) + '\n'
  );

  writeFeatureModule(
    dest,
    'pages/home',
    `MyelinAddon.registerPage({\n` +
      `  path: 'home',\n` +
      `  title: ${JSON.stringify(displayName)},\n` +
      `  render(el) {\n` +
      `    MyelinAddon.ui.helpText(el, ${JSON.stringify(`Addon page at ${href}`)});\n` +
      `  },\n` +
      `});\n` +
      `\n` +
      `MyelinAddon.registerMenu({\n` +
      `  id: ${JSON.stringify(`${id}.home`)},\n` +
      `  label: ${JSON.stringify(displayName)},\n` +
      `  href: ${JSON.stringify(href)},\n` +
      `  order: 10,\n` +
      `});\n`
  );

  if (withBackend) {
    const backendMain =
      `/**\n` +
      ` * ${displayName} — optional backend VM hooks\n` +
      ` */\n` +
      `module.exports = {\n` +
      `  setup(ctx) {\n` +
      `    ctx.log?.info?.('[${id}] backend setup');\n` +
      `    // Example: ctx.on('task:beforeSave', (payload) => { ... });\n` +
      `  },\n` +
      `};\n`;
    fs.writeFileSync(path.join(dest, 'backend', 'main.js'), backendMain);
  }

  const readme =
    `# ${displayName}\n\n` +
    `Myelin Addon package (\`${id}\`).\n\n` +
    `## Layout\n\n` +
    `- \`frontend/pages|menus|contributions/*.js\` — feature modules (\`// @myelin-module …\`)\n` +
    `- \`frontend/main.js\` — **generated** bundle (host loads this single entry)\n` +
    `- \`tables/*.json\` — optional \`Addon_${pascalFromSlug(id)}_…\` schemas\n\n` +
    `## Enable (dev)\n\n` +
    `1. \`ADDONS_DEV=1\` or \`NODE_ENV=development\`\n` +
    `2. **Administration → Addons** → turn **Active** on for \`${id}\`\n` +
    `3. Edit a module → **Myelin Addon: Rebuild frontend bundle** (wizards do this) → **Reload dev addons**\n\n` +
    `Right-click \`manifest.json\` for contribute / menu / page / table / validate / ZIP wizards.\n\n` +
    `Guide: [docs/ADDONS.md](../../../docs/ADDONS.md) (from repo root).\n`;
  fs.writeFileSync(path.join(dest, 'README.md'), readme);

  const typingsSrc = path.join(context.extensionPath, 'types', 'myelin-addon.d.ts');
  const typingsDest = path.join(dest, 'myelin-addon.d.ts');
  if (fs.existsSync(typingsSrc)) {
    fs.copyFileSync(typingsSrc, typingsDest);
  }
  fs.writeFileSync(
    path.join(dest, 'jsconfig.json'),
    JSON.stringify(
      {
        compilerOptions: {
          checkJs: true,
          allowJs: true,
          noEmit: true,
          lib: ['ES2022', 'DOM'],
        },
        include: ['frontend/**/*', 'backend/**/*', 'myelin-addon.d.ts'],
      },
      null,
      2
    ) + '\n'
  );

  const pkg: AddonPackage = {
    root: dest,
    manifestPath: path.join(dest, 'manifest.json'),
    manifest: JSON.parse(fs.readFileSync(path.join(dest, 'manifest.json'), 'utf8')),
  };

  if (templateId !== 'blank') {
    await applyTemplate(pkg, templateId);
  } else {
    rebuildFrontendBundle(dest, id);
  }

  const doc = await vscode.workspace.openTextDocument(
    path.join(dest, 'frontend', 'pages', 'home.js')
  );
  await vscode.window.showTextDocument(doc);
  vscode.window.showInformationMessage(
    `Scaffolded addon ${id} (${templatePick.label}). Activate under Administration → Addons.`
  );
}
