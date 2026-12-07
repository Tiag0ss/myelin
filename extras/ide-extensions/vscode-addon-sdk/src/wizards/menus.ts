import * as vscode from 'vscode';
import { resolveAddonPackage } from '../addonRoot';
import { writeFeatureModule } from '../codegen/featureModule';
import { rebuildFrontendBundle } from '../codegen/mainJs';
import { upsertMenu } from '../codegen/manifestEdit';
import { slugify } from '../naming';

export async function wizardAddMenu(uri?: vscode.Uri): Promise<void> {
  const pkg = await resolveAddonPackage(uri);
  if (!pkg) return;

  const label = await vscode.window.showInputBox({
    prompt: 'Menu label (Extensions sidebar)',
    validateInput: (v) => (v.trim() ? null : 'Required'),
  });
  if (!label) return;

  const defaultHref = `/addons/${pkg.manifest.id}/home`;
  const href = await vscode.window.showInputBox({
    prompt: 'Menu href (must stay under /addons/<id>/…)',
    value: defaultHref,
    validateInput: (v) => {
      const h = v.trim();
      if (!h.startsWith(`/addons/${pkg.manifest.id}/`)) {
        return `Href must start with /addons/${pkg.manifest.id}/`;
      }
      return null;
    },
  });
  if (!href) return;

  const menuSlug = slugify(label) || 'menu';
  const menuId = `${pkg.manifest.id}.${menuSlug}`;
  const key = `menus/${menuSlug}`;

  const body =
    `MyelinAddon.registerMenu({\n` +
    `  id: ${JSON.stringify(menuId)},\n` +
    `  label: ${JSON.stringify(label.trim())},\n` +
    `  href: ${JSON.stringify(href.trim())},\n` +
    `  order: 10,\n` +
    `});\n`;

  const file = writeFeatureModule(pkg.root, key, body);
  upsertMenu(pkg, {
    id: menuId,
    label: label.trim(),
    href: href.trim(),
    order: 10,
  });
  rebuildFrontendBundle(pkg.root, pkg.manifest.id);

  const doc = await vscode.workspace.openTextDocument(file);
  await vscode.window.showTextDocument(doc);
  vscode.window.showInformationMessage(`Added menu module ${key}`);
}
