import * as vscode from 'vscode';
import { resolveAddonPackage } from '../addonRoot';
import { writeFeatureModule } from '../codegen/featureModule';
import { rebuildFrontendBundle } from '../codegen/mainJs';
import { upsertMenu, upsertPage } from '../codegen/manifestEdit';
import { slugify } from '../naming';

export async function wizardAddPage(uri?: vscode.Uri): Promise<void> {
  const pkg = await resolveAddonPackage(uri);
  if (!pkg) return;

  const title = await vscode.window.showInputBox({
    prompt: 'Page title',
    value: 'Home',
    validateInput: (v) => (v.trim() ? null : 'Required'),
  });
  if (!title) return;

  const pathInput = await vscode.window.showInputBox({
    prompt: 'Page path (under /addons/<id>/…)',
    value: slugify(title) || 'home',
    validateInput: (v) => {
      const s = slugify(v);
      if (!s) return 'Use a simple path slug';
      return null;
    },
  });
  if (!pathInput) return;
  const pagePath = slugify(pathInput);

  const withMenu = await vscode.window.showQuickPick(
    [
      { label: 'Yes', description: 'Also register Extensions sidebar menu' },
      { label: 'No', description: 'Page only' },
    ],
    { placeHolder: 'Add sidebar menu for this page?' }
  );
  if (!withMenu) return;
  const addMenu = withMenu.label === 'Yes';

  const href = `/addons/${pkg.manifest.id}/${pagePath}`;
  let body =
    `MyelinAddon.registerPage({\n` +
    `  path: ${JSON.stringify(pagePath)},\n` +
    `  title: ${JSON.stringify(title.trim())},\n` +
    `  render(el) {\n` +
    `    MyelinAddon.ui.helpText(el, ${JSON.stringify(`Addon page at ${href}`)});\n` +
    `  },\n` +
    `});\n`;

  if (addMenu) {
    body +=
      `\n` +
      `MyelinAddon.registerMenu({\n` +
      `  id: ${JSON.stringify(`${pkg.manifest.id}.${pagePath}`)},\n` +
      `  label: ${JSON.stringify(title.trim())},\n` +
      `  href: ${JSON.stringify(href)},\n` +
      `  order: 10,\n` +
      `});\n`;
  }

  const key = `pages/${pagePath}`;
  const file = writeFeatureModule(pkg.root, key, body);
  upsertPage(pkg, { path: pagePath, title: title.trim(), menu: addMenu });
  if (addMenu) {
    upsertMenu(pkg, {
      id: `${pkg.manifest.id}.${pagePath}`,
      label: title.trim(),
      href,
      order: 10,
    });
  }
  rebuildFrontendBundle(pkg.root, pkg.manifest.id);

  const doc = await vscode.workspace.openTextDocument(file);
  await vscode.window.showTextDocument(doc);
  vscode.window.showInformationMessage(`Added page module ${key} and rebuilt main.js`);
}
