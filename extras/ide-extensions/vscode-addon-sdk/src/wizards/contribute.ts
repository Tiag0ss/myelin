import * as vscode from 'vscode';
import { resolveAddonPackage } from '../addonRoot';
import { loadCatalog } from '../catalog';
import { writeFeatureModule } from '../codegen/featureModule';
import { rebuildFrontendBundle } from '../codegen/mainJs';
import { upsertContribution, upsertPermission } from '../codegen/manifestEdit';
import { contributionFileSlug, slugify } from '../naming';
import { suggestedRegionsForTarget } from '../regionHints';

function isModalTarget(id: string): boolean {
  return id.endsWith('.form') || id.includes('.form');
}

function isViewTarget(id: string): boolean {
  return !isModalTarget(id);
}

async function pickTarget(
  extensionPath: string,
  mode: 'view' | 'modal'
): Promise<{ id: string; documentation: string } | undefined> {
  const catalog = loadCatalog(extensionPath);
  const items = catalog.targets
    .filter((t) => (mode === 'modal' ? isModalTarget(t.id) : isViewTarget(t.id)))
    .map((t) => ({
      label: t.id,
      description: t.documentation,
      target: t,
    }));
  if (!items.length) {
    vscode.window.showErrorMessage(`No ${mode} targets in catalog.`);
    return undefined;
  }
  const pick = await vscode.window.showQuickPick(items, {
    placeHolder:
      mode === 'modal'
        ? 'Modal / form host target'
        : 'View / page / detail host target (see docs/ADDONS.md)',
    matchOnDescription: true,
  });
  return pick?.target;
}

async function pickRegion(
  extensionPath: string,
  targetId: string
): Promise<string | undefined> {
  const catalog = loadCatalog(extensionPath);
  const suggested = new Set(suggestedRegionsForTarget(targetId));
  const items = [
    ...catalog.regions
      .map((r) => ({
        label: r.id,
        description:
          (suggested.has(r.id) ? '★ suggested · ' : '') +
          r.documentation +
          ' · docs/ADDONS.md host matrix',
        picked: suggested.has(r.id),
      }))
      .sort((a, b) => Number(b.picked) - Number(a.picked) || a.label.localeCompare(b.label)),
    {
      label: 'tab.<id>…',
      description: 'Custom per-tab region (e.g. tab.overview) · docs/ADDONS.md',
      picked: false,
    },
  ];
  const pick = await vscode.window.showQuickPick(items, {
    placeHolder: `Region for ${targetId} (★ = common slots for this host)`,
    matchOnDescription: true,
  });
  if (!pick) return undefined;
  if (pick.label.startsWith('tab.<id>')) {
    return vscode.window.showInputBox({
      prompt: 'Tab region id (tab.<id>)',
      value: 'tab.overview',
      validateInput: (v) =>
        /^tab\.[a-z0-9][a-z0-9._-]*$/i.test(v.trim())
          ? null
          : 'Use tab.<id> (e.g. tab.overview)',
    });
  }
  return pick.label;
}

async function pickType(extensionPath: string, region: string): Promise<string | undefined> {
  const catalog = loadCatalog(extensionPath);
  const preferred =
    region === 'tabs' ? 'tab' : region.startsWith('details.') || region === 'fields' ? 'text' : 'panel';
  const items = catalog.types.map((t) => ({
    label: t.id,
    description: t.documentation + (t.id === preferred ? ' (suggested)' : ''),
  }));
  items.sort((a, b) => {
    if (a.label === preferred) return -1;
    if (b.label === preferred) return 1;
    return a.label.localeCompare(b.label);
  });
  const pick = await vscode.window.showQuickPick(items, {
    placeHolder: 'Contribution type',
    matchOnDescription: true,
  });
  return pick?.label;
}

function stubBody(
  contribId: string,
  target: string,
  region: string,
  type: string,
  label: string
): string {
  if (type === 'tab') {
    const tabId = slugify(label) || 'extra';
    return (
      `MyelinAddon.contribute({\n` +
      `  id: ${JSON.stringify(contribId)},\n` +
      `  target: ${JSON.stringify(target)},\n` +
      `  region: 'tabs',\n` +
      `  type: 'tab',\n` +
      `  tabId: ${JSON.stringify(tabId)},\n` +
      `  label: ${JSON.stringify(label)},\n` +
      `  order: 50,\n` +
      `});\n` +
      `\n` +
      `MyelinAddon.contribute({\n` +
      `  id: ${JSON.stringify(contribId + '.body')},\n` +
      `  target: ${JSON.stringify(target)},\n` +
      `  region: ${JSON.stringify('tab.' + tabId)},\n` +
      `  type: 'panel',\n` +
      `  order: 10,\n` +
      `  render(el) {\n` +
      `    MyelinAddon.ui.helpText(el, ${JSON.stringify(label + ' tab body')});\n` +
      `  },\n` +
      `});\n`
    );
  }

  if (type === 'button') {
    return (
      `MyelinAddon.contribute({\n` +
      `  id: ${JSON.stringify(contribId)},\n` +
      `  target: ${JSON.stringify(target)},\n` +
      `  region: ${JSON.stringify(region)},\n` +
      `  type: 'button',\n` +
      `  label: ${JSON.stringify(label)},\n` +
      `  order: 10,\n` +
      `  onClick() {\n` +
      `    MyelinAddon.ui.toast({ type: 'info', message: ${JSON.stringify(label)} });\n` +
      `  },\n` +
      `});\n`
    );
  }

  if (type === 'text' || type === 'textarea' || type === 'select' || type === 'checkbox') {
    return (
      `MyelinAddon.contribute({\n` +
      `  id: ${JSON.stringify(contribId)},\n` +
      `  target: ${JSON.stringify(target)},\n` +
      `  region: ${JSON.stringify(region)},\n` +
      `  type: ${JSON.stringify(type)},\n` +
      `  label: ${JSON.stringify(label)},\n` +
      `  order: 10,\n` +
      `  // Optional: MyelinAddon.on('entity:beforeSave', …) / afterSave\n` +
      `});\n`
    );
  }

  // panel (default)
  return (
    `MyelinAddon.contribute({\n` +
    `  id: ${JSON.stringify(contribId)},\n` +
    `  target: ${JSON.stringify(target)},\n` +
    `  region: ${JSON.stringify(region)},\n` +
    `  type: 'panel',\n` +
    `  order: 10,\n` +
    `  render(el) {\n` +
    `    MyelinAddon.ui.helpText(el, ${JSON.stringify(label)});\n` +
    `  },\n` +
    `});\n`
  );
}

async function runContributeWizard(
  extensionPath: string,
  mode: 'view' | 'modal',
  uri?: vscode.Uri
): Promise<void> {
  const pkg = await resolveAddonPackage(uri);
  if (!pkg) return;

  const target = await pickTarget(extensionPath, mode);
  if (!target) return;

  const region = await pickRegion(extensionPath, target.id);
  if (!region) return;

  const type = await pickType(extensionPath, region);
  if (!type) return;

  const label = await vscode.window.showInputBox({
    prompt: 'Label / title for the contribution',
    value: mode === 'modal' ? 'Addon field' : 'Addon panel',
    validateInput: (v) => (v.trim() ? null : 'Required'),
  });
  if (!label) return;

  const slugInput = await vscode.window.showInputBox({
    prompt: 'Contribution id slug (unique within the addon)',
    value: slugify(label) || 'widget',
    validateInput: (v) => (slugify(v) ? null : 'Invalid slug'),
  });
  if (!slugInput) return;
  const slug = slugify(slugInput);
  const contribId = `${pkg.manifest.id}.${slug}`;
  const fileSlug = contributionFileSlug(target.id, region, slug);
  const key = `contributions/${fileSlug}`;

  const body = stubBody(contribId, target.id, region, type, label.trim());
  const file = writeFeatureModule(pkg.root, key, body);
  upsertContribution(pkg, {
    id: contribId,
    target: target.id,
    region: type === 'tab' ? 'tabs' : region,
    type,
    order: 10,
  });

  const wantPerm = await vscode.window.showQuickPick(
    [
      { label: 'Skip', description: 'No extra API permissions' },
      { label: 'Add permission prefix…', description: 'manifest.permissions for MyelinAddon.api' },
    ],
    { placeHolder: 'API permissions?' }
  );
  if (wantPerm?.label.startsWith('Add')) {
    const prefix = await vscode.window.showInputBox({
      prompt: 'API path prefix (e.g. /api/tasks)',
      value: '/api/',
      validateInput: (v) => (v.trim().startsWith('/api/') ? null : 'Must start with /api/'),
    });
    if (prefix) upsertPermission(pkg, prefix.trim());
  }

  rebuildFrontendBundle(pkg.root, pkg.manifest.id);
  const doc = await vscode.workspace.openTextDocument(file);
  await vscode.window.showTextDocument(doc);
  vscode.window.showInformationMessage(`Added contribution ${key}`);
}

export async function wizardContributeToView(
  extensionPath: string,
  uri?: vscode.Uri
): Promise<void> {
  await runContributeWizard(extensionPath, 'view', uri);
}

export async function wizardContributeToModal(
  extensionPath: string,
  uri?: vscode.Uri
): Promise<void> {
  await runContributeWizard(extensionPath, 'modal', uri);
}
