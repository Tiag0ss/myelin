import * as vscode from 'vscode';
import { loadCatalog } from '../catalog';
import { writeFeatureModule } from '../codegen/featureModule';
import { rebuildFrontendBundle } from '../codegen/mainJs';
import { upsertContribution } from '../codegen/manifestEdit';
import { contributionStub, pageUiStub } from '../codegen/stubs';
import {
  resolveModuleEditContext,
  type ModuleEditContext,
} from '../moduleContext';
import { slugify } from '../naming';
import { suggestedRegionsForTarget } from '../regionHints';

async function pickObjectType(
  extensionPath: string,
  kind: 'contributions' | 'pages'
): Promise<string | undefined> {
  if (kind === 'pages') {
    const pick = await vscode.window.showQuickPick(
      [
        { label: 'helpText', description: 'MyelinAddon.ui.helpText' },
        { label: 'heading', description: 'MyelinAddon.ui.heading' },
        { label: 'divider', description: 'MyelinAddon.ui.divider' },
        { label: 'markdown', description: 'MyelinAddon.ui.markdown' },
        { label: 'tabs', description: 'MyelinAddon.ui.tabs (PageTabs look)' },
        { label: 'button', description: 'MyelinAddon.ui.button + toast' },
        { label: 'textField', description: 'MyelinAddon.ui.textField' },
        { label: 'numberField', description: 'MyelinAddon.ui.numberField' },
        { label: 'textarea', description: 'MyelinAddon.ui.textarea' },
      ],
      { placeHolder: 'UI object to insert into this page module' }
    );
    return pick?.label;
  }

  const catalog = loadCatalog(extensionPath);
  const pick = await vscode.window.showQuickPick(
    catalog.types.map((t) => ({
      label: t.id,
      description: t.documentation,
    })),
    { placeHolder: 'Contribution object type for this module' }
  );
  return pick?.label;
}

async function pickRegionForModule(
  extensionPath: string,
  ctx: ModuleEditContext
): Promise<string | undefined> {
  const catalog = loadCatalog(extensionPath);
  const target = ctx.inferredTarget || 'task.detail';
  const suggested = new Set(suggestedRegionsForTarget(target));
  const preferred = ctx.inferredRegion;

  const items = [
    ...(preferred
      ? [
          {
            label: preferred,
            description: '★ from this module · keep same region',
            picked: true,
          },
        ]
      : []),
    ...catalog.regions
      .filter((r) => r.id !== preferred)
      .map((r) => ({
        label: r.id,
        description:
          (suggested.has(r.id) ? '★ suggested · ' : '') + r.documentation,
        picked: false,
      })),
    {
      label: 'tab.<id>…',
      description: 'Custom tab.<id> region',
      picked: false,
    },
  ];

  const pick = await vscode.window.showQuickPick(items, {
    placeHolder: preferred
      ? `Region (module default: ${preferred})`
      : `Region for ${target}`,
    matchOnDescription: true,
  });
  if (!pick) return undefined;
  if (pick.label.startsWith('tab.<id>')) {
    return vscode.window.showInputBox({
      prompt: 'Tab region (tab.<id>)',
      value: 'tab.overview',
      validateInput: (v) =>
        /^tab\.[a-z0-9][a-z0-9._-]*$/i.test(v.trim())
          ? null
          : 'Use tab.<id>',
    });
  }
  return pick.label;
}

async function pickTargetIfNeeded(
  extensionPath: string,
  ctx: ModuleEditContext
): Promise<string | undefined> {
  if (ctx.inferredTarget) {
    const keep = await vscode.window.showQuickPick(
      [
        {
          label: ctx.inferredTarget,
          description: 'Use target inferred from this module',
        },
        { label: 'Pick another target…', description: 'Override' },
      ],
      { placeHolder: 'Host target for the new object' }
    );
    if (!keep) return undefined;
    if (keep.label !== 'Pick another target…') return keep.label;
  }

  const catalog = loadCatalog(extensionPath);
  const pick = await vscode.window.showQuickPick(
    catalog.targets.map((t) => ({
      label: t.id,
      description: t.documentation,
    })),
    { placeHolder: 'Host target', matchOnDescription: true }
  );
  return pick?.label;
}

function insertIntoPageRender(body: string, snippet: string): string | null {
  // Insert before the closing of render(el) { … }
  const renderRe = /render\s*\(\s*el\s*\)\s*\{/;
  const m = renderRe.exec(body);
  if (!m) return null;
  const start = m.index + m[0].length;
  let depth = 1;
  let i = start;
  while (i < body.length && depth > 0) {
    const ch = body[i];
    if (ch === '"' || ch === "'" || ch === '`') {
      const q = ch;
      i++;
      while (i < body.length) {
        if (body[i] === '\\') {
          i += 2;
          continue;
        }
        if (body[i] === q) break;
        i++;
      }
    } else if (ch === '{') depth++;
    else if (ch === '}') depth--;
    if (depth === 0) break;
    i++;
  }
  if (depth !== 0) return null;
  // i points at closing } of render
  return body.slice(0, i) + '\n' + snippet + body.slice(i);
}

/**
 * Right-click on a feature module: append a contribute/UI object into that file,
 * into a chosen region (contributions) or page render (pages).
 */
export async function wizardAddObjectInModule(
  extensionPath: string,
  uri?: vscode.Uri
): Promise<void> {
  const ctx = resolveModuleEditContext(uri);
  if (!ctx) {
    vscode.window.showErrorMessage(
      'Open or right-click a module under frontend/pages|menus|contributions/*.js'
    );
    return;
  }

  if (ctx.kind === 'menus') {
    vscode.window.showInformationMessage(
      'Menu modules only register menus. Use “Add Extensions menu…” for another entry, or a contributions module for host UI.'
    );
    return;
  }

  if (ctx.kind === 'pages') {
    const type = await pickObjectType(extensionPath, 'pages');
    if (!type) return;
    const label = await vscode.window.showInputBox({
      prompt: 'Label / text',
      value: type === 'helpText' ? 'Help text' : 'Action',
      validateInput: (v) => (v.trim() ? null : 'Required'),
    });
    if (!label) return;

    const snippet = pageUiStub(type, label.trim());
    const next = insertIntoPageRender(ctx.module.body, snippet);
    if (!next) {
      vscode.window.showErrorMessage(
        'Could not find render(el) { … } in this page module.'
      );
      return;
    }
    writeFeatureModule(ctx.pkg.root, ctx.module.key, next);
    rebuildFrontendBundle(ctx.pkg.root, ctx.pkg.manifest.id);
    const doc = await vscode.workspace.openTextDocument(ctx.module.filePath);
    await vscode.window.showTextDocument(doc);
    vscode.window.showInformationMessage(`Inserted ${type} into ${ctx.module.key}`);
    return;
  }

  // contributions module
  const target = await pickTargetIfNeeded(extensionPath, ctx);
  if (!target) return;

  const region = await pickRegionForModule(extensionPath, {
    ...ctx,
    inferredTarget: target,
  });
  if (!region) return;

  const type = await pickObjectType(extensionPath, 'contributions');
  if (!type) return;

  const label = await vscode.window.showInputBox({
    prompt: 'Label / title',
    value: type === 'panel' ? 'Panel' : type === 'button' ? 'Button' : 'Field',
    validateInput: (v) => (v.trim() ? null : 'Required'),
  });
  if (!label) return;

  const slug = slugify(label) || type;
  const contribId = `${ctx.pkg.manifest.id}.${slug}-${Date.now().toString(36).slice(-4)}`;
  const stub = contributionStub(contribId, target, region, type, label.trim());

  const newBody = `${ctx.module.body.trimEnd()}\n\n${stub}`;
  writeFeatureModule(ctx.pkg.root, ctx.module.key, newBody);
  upsertContribution(ctx.pkg, {
    id: contribId,
    target,
    region: type === 'tab' ? 'tabs' : region,
    type,
    order: 10,
  });
  rebuildFrontendBundle(ctx.pkg.root, ctx.pkg.manifest.id);

  const doc = await vscode.workspace.openTextDocument(ctx.module.filePath);
  await vscode.window.showTextDocument(doc);
  vscode.window.showInformationMessage(
    `Added ${type} → ${target} / ${region} in ${ctx.module.key}`
  );
}
