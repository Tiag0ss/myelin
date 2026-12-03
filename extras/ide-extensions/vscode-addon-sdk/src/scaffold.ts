import * as fs from 'fs';
import * as path from 'path';
import * as vscode from 'vscode';
import { loadCatalog } from './catalog';

function slugify(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

function pascalFromSlug(slug: string): string {
  return slug
    .split('-')
    .filter(Boolean)
    .map((p) => p.charAt(0).toUpperCase() + p.slice(1))
    .join('');
}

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
  const defaultRoot =
    (cfg.get<string>('scaffoldDefaultRoot') || 'extras/addons').replace(
      /^[/\\]+|[/\\]+$/g,
      ''
    );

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

  const includeBackend = await vscode.window.showQuickPick(
    [
      { label: 'Frontend only', description: 'manifest + frontend/main.js' },
      { label: 'Frontend + backend', description: 'Also backend/main.js (VM hooks)' },
    ],
    { placeHolder: 'Package contents' }
  );
  if (!includeBackend) return;
  const withBackend = includeBackend.label.includes('backend');

  fs.mkdirSync(path.join(dest, 'frontend'), { recursive: true });
  if (withBackend) fs.mkdirSync(path.join(dest, 'backend'), { recursive: true });

  const manifest = {
    id,
    name: nameInput.trim(),
    version: '0.1.0',
    description: `${nameInput.trim()} — Myelin addon`,
    hostApi: catalog.hostApi,
    frontend: { entry: 'frontend/main.js' },
    ...(withBackend ? { backend: { entry: 'backend/main.js' } } : {}),
    permissions: [],
  };
  fs.writeFileSync(
    path.join(dest, 'manifest.json'),
    JSON.stringify(manifest, null, 2) + '\n'
  );

  const frontendMain = `/**
 * ${nameInput.trim()} — Myelin Addon frontend
 * Typings: run "Myelin Addon: Inject typings into workspace" or see extension types/myelin-addon.d.ts
 * Docs: docs/ADDONS.md
 */
/* global MyelinAddon */

MyelinAddon.register({
  id: '${id}',
  setup() {
    MyelinAddon.contribute({
      id: '${id}.hello',
      target: 'projects.page',
      region: 'header',
      type: 'panel',
      order: 10,
      render(el) {
        MyelinAddon.ui.helpText(el, '${nameInput.trim()} is active.');
        MyelinAddon.ui.button(el, {
          label: 'Say hello',
          onClick() {
            MyelinAddon.ui.toast({ type: 'info', message: 'Hello from ${id}' });
          },
        });
      },
    });

    MyelinAddon.registerPage({
      path: 'home',
      title: '${nameInput.trim()}',
      render(el) {
        MyelinAddon.ui.helpText(el, 'Addon page at /addons/${id}/home');
      },
    });

    MyelinAddon.registerMenu({
      id: '${id}.home',
      label: '${nameInput.trim()}',
      href: '/addons/${id}/home',
      order: 10,
    });
  },
});
`;
  fs.writeFileSync(path.join(dest, 'frontend', 'main.js'), frontendMain);

  if (withBackend) {
    const backendMain = `/**
 * ${nameInput.trim()} — optional backend VM hooks
 */
module.exports = {
  setup(ctx) {
    ctx.log?.info?.('[${id}] backend setup');
    // Example: ctx.on('task:beforeSave', (payload) => { ... });
  },
};
`;
    fs.writeFileSync(path.join(dest, 'backend', 'main.js'), backendMain);
  }

  const readme = `# ${nameInput.trim()}

Myelin Addon package (\`${id}\`).

## Enable (dev)

1. \`ADDONS_DEV=1\` or \`NODE_ENV=development\`
2. **Administration → Addons** → turn **Active** on for \`${id}\`
3. Edit \`frontend/main.js\` → **Reload dev addons**

Guide: [docs/ADDONS.md](../../../docs/ADDONS.md) (from repo root).

Table names (if you add \`tables/*.json\`) must start with \`Addon_${pascalFromSlug(id)}_…\`.
`;
  fs.writeFileSync(path.join(dest, 'README.md'), readme);

  // Convenience jsconfig so MyelinAddon resolves when this folder is opened alone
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

  const doc = await vscode.workspace.openTextDocument(
    path.join(dest, 'frontend', 'main.js')
  );
  await vscode.window.showTextDocument(doc);
  vscode.window.showInformationMessage(
    `Scaffolded addon ${id}. Activate it under Administration → Addons.`
  );
}
