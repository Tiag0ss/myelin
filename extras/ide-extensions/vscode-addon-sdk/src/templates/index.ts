import * as fs from 'fs';
import * as path from 'path';
import * as vscode from 'vscode';
import { resolveAddonPackage, type AddonPackage } from '../addonRoot';
import { writeFeatureModule } from '../codegen/featureModule';
import { rebuildFrontendBundle } from '../codegen/mainJs';
import {
  upsertContribution,
  upsertTableName,
} from '../codegen/manifestEdit';
import { buildAddonTableName, contributionFileSlug, slugify } from '../naming';

export type TemplateId = 'blank' | 'notes-panel' | 'extra-tab' | 'modal-field';

export const TEMPLATE_PICKS: Array<{
  label: string;
  description: string;
  id: TemplateId;
}> = [
  {
    label: 'Blank (menu-only)',
    description: 'Home page + Extensions sidebar menu',
    id: 'blank',
  },
  {
    label: 'Notes panel',
    description: 'Panel on a host view + optional Notes table + addonData stub',
    id: 'notes-panel',
  },
  {
    label: 'Extra tab',
    description: 'New tab + tab body on a detail/page target',
    id: 'extra-tab',
  },
  {
    label: 'Modal field',
    description: 'Field contribution on a .form target',
    id: 'modal-field',
  },
];

async function pickHostTarget(
  targets: string[],
  placeHolder: string
): Promise<string | undefined> {
  const pick = await vscode.window.showQuickPick(
    targets.map((t) => ({ label: t })),
    { placeHolder }
  );
  return pick?.label;
}

function ensureHomePage(pkg: AddonPackage): void {
  const key = 'pages/home';
  const abs = path.join(pkg.root, 'frontend', 'pages', 'home.js');
  if (fs.existsSync(abs)) return;
  const href = `/addons/${pkg.manifest.id}/home`;
  const title = pkg.manifest.name || pkg.manifest.id;
  writeFeatureModule(
    pkg.root,
    key,
    `MyelinAddon.registerPage({\n` +
      `  path: 'home',\n` +
      `  title: ${JSON.stringify(title)},\n` +
      `  render(el) {\n` +
      `    MyelinAddon.ui.helpText(el, ${JSON.stringify(`Addon page at ${href}`)});\n` +
      `  },\n` +
      `});\n` +
      `\n` +
      `MyelinAddon.registerMenu({\n` +
      `  id: ${JSON.stringify(`${pkg.manifest.id}.home`)},\n` +
      `  label: ${JSON.stringify(title)},\n` +
      `  href: ${JSON.stringify(href)},\n` +
      `  order: 10,\n` +
      `});\n`
  );
}

async function applyNotesPanel(pkg: AddonPackage): Promise<void> {
  ensureHomePage(pkg);
  const target =
    (await pickHostTarget(
      ['task.detail', 'ticket.detail', 'projects.page', 'project.detail'],
      'Host target for notes panel'
    )) || 'task.detail';
  const region = target.endsWith('.detail') ? 'sidebar' : 'header';
  const slug = 'notes';
  const contribId = `${pkg.manifest.id}.${slug}`;
  const tableName = buildAddonTableName(pkg.manifest.id, 'Notes');
  const key = `contributions/${contributionFileSlug(target, region, slug)}`;

  const body =
    `var TABLE = ${JSON.stringify(tableName)};\n` +
    `MyelinAddon.contribute({\n` +
    `  id: ${JSON.stringify(contribId)},\n` +
    `  target: ${JSON.stringify(target)},\n` +
    `  region: ${JSON.stringify(region)},\n` +
    `  type: 'panel',\n` +
    `  order: 20,\n` +
    `  render(el) {\n` +
    `    MyelinAddon.ui.helpText(el, 'Notes');\n` +
    `    var box = MyelinAddon.ui.textarea(el, { label: 'Note', placeholder: 'Write a note…' });\n` +
    `    MyelinAddon.ui.button(el, {\n` +
    `      label: 'Save note',\n` +
    `      onClick: function () {\n` +
    `        var text = (box && box.value) || '';\n` +
    `        MyelinAddon.api.addonData\n` +
    `          .create(TABLE, { Note: text })\n` +
    `          .then(function () {\n` +
    `            MyelinAddon.ui.toast({ type: 'success', message: 'Note saved' });\n` +
    `          })\n` +
    `          .catch(function (err) {\n` +
    `            MyelinAddon.ui.toast({ type: 'error', message: String(err && err.message || err) });\n` +
    `          });\n` +
    `      },\n` +
    `    });\n` +
    `  },\n` +
    `});\n`;

  writeFeatureModule(pkg.root, key, body);
  upsertContribution(pkg, {
    id: contribId,
    target,
    region,
    type: 'panel',
    order: 20,
  });

  const tablePath = path.join(pkg.root, 'tables', `${tableName}.json`);
  if (!fs.existsSync(tablePath)) {
    fs.mkdirSync(path.dirname(tablePath), { recursive: true });
    fs.writeFileSync(
      tablePath,
      JSON.stringify(
        {
          TableName: tableName,
          PrimaryKeyFields: 'Id',
          Fields: [
            {
              FieldName: 'Id',
              DataType: 'int',
              NotNullable: true,
              AutoIncrement: true,
              Comment: 'Primary key',
            },
            {
              FieldName: 'Note',
              DataType: 'text',
              NotNullable: true,
              Comment: 'Note body',
            },
            {
              FieldName: 'CreatedAt',
              DataType: 'timestamp',
              NotNullable: true,
              DefaultValue: 'CURRENT_TIMESTAMP',
            },
          ],
        },
        null,
        2
      ) + '\n'
    );
  }
  upsertTableName(pkg, tableName);
}

async function applyExtraTab(pkg: AddonPackage): Promise<void> {
  ensureHomePage(pkg);
  const target =
    (await pickHostTarget(
      ['project.detail', 'ticket.detail', 'task.detail', 'customer.detail'],
      'Host target for extra tab'
    )) || 'project.detail';
  const tabLabel = await vscode.window.showInputBox({
    prompt: 'Tab label',
    value: 'Addon',
  });
  if (!tabLabel) return;
  const tabId = slugify(tabLabel) || 'addon';
  const contribId = `${pkg.manifest.id}.tab.${tabId}`;
  const key = `contributions/${contributionFileSlug(target, 'tabs', tabId)}`;

  const body =
    `MyelinAddon.contribute({\n` +
    `  id: ${JSON.stringify(contribId)},\n` +
    `  target: ${JSON.stringify(target)},\n` +
    `  region: 'tabs',\n` +
    `  type: 'tab',\n` +
    `  tabId: ${JSON.stringify(tabId)},\n` +
    `  label: ${JSON.stringify(tabLabel.trim())},\n` +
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
    `    MyelinAddon.ui.helpText(el, ${JSON.stringify(tabLabel.trim() + ' content')});\n` +
    `  },\n` +
    `});\n`;

  writeFeatureModule(pkg.root, key, body);
  upsertContribution(pkg, {
    id: contribId,
    target,
    region: 'tabs',
    type: 'tab',
    order: 50,
  });
}

async function applyModalField(pkg: AddonPackage): Promise<void> {
  ensureHomePage(pkg);
  const target =
    (await pickHostTarget(
      [
        'project.form',
        'customer.form',
        'time-entry.form',
        'call-record.form',
        'task.detail',
      ],
      'Modal / form host target'
    )) || 'project.form';
  const region = target.endsWith('.form') ? 'fields' : 'details.afterTitle';
  const slug = 'addon-field';
  const contribId = `${pkg.manifest.id}.${slug}`;
  const key = `contributions/${contributionFileSlug(target, region, slug)}`;

  const body =
    `MyelinAddon.contribute({\n` +
    `  id: ${JSON.stringify(contribId)},\n` +
    `  target: ${JSON.stringify(target)},\n` +
    `  region: ${JSON.stringify(region)},\n` +
    `  type: 'text',\n` +
    `  label: 'Addon field',\n` +
    `  order: 10,\n` +
    `});\n` +
    `\n` +
    `// Optional lifecycle hooks:\n` +
    `// MyelinAddon.on('project:beforeSave', function (payload) { /* … */ });\n` +
    `// MyelinAddon.on('project:afterSave', function (payload) { /* … */ });\n`;

  writeFeatureModule(pkg.root, key, body);
  upsertContribution(pkg, {
    id: contribId,
    target,
    region,
    type: 'text',
    order: 10,
  });
}

/** Apply a template onto an existing (or freshly scaffolded) package. */
export async function applyTemplate(
  pkg: AddonPackage,
  templateId: TemplateId
): Promise<void> {
  ensureHomePage(pkg);
  if (templateId === 'notes-panel') await applyNotesPanel(pkg);
  else if (templateId === 'extra-tab') await applyExtraTab(pkg);
  else if (templateId === 'modal-field') await applyModalField(pkg);
  // blank: home only
  rebuildFrontendBundle(pkg.root, pkg.manifest.id);
}

export async function wizardApplyTemplate(uri?: vscode.Uri): Promise<void> {
  const pkg = await resolveAddonPackage(uri);
  if (!pkg) return;
  const pick = await vscode.window.showQuickPick(TEMPLATE_PICKS, {
    placeHolder: 'Apply starter template',
  });
  if (!pick) return;
  await applyTemplate(pkg, pick.id);
  vscode.window.showInformationMessage(`Applied template: ${pick.label}`);
}
