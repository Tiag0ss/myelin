import * as path from 'path';
import * as vscode from 'vscode';
import { findAddonRootFromPath } from './addonRoot';
import { deleteFeatureModule, moduleKeyToRelPath } from './codegen/featureModule';
import { rebuildFrontendBundle } from './codegen/mainJs';

const MODULE_CALL_RE = /MyelinAddonModules\[(['"`])([^'"`]+)\1\]\s*\(\s*MyelinAddon\s*\)/g;

export class AddonBundleCodeLensProvider implements vscode.CodeLensProvider {
  private readonly _onDidChange = new vscode.EventEmitter<void>();
  readonly onDidChangeCodeLenses = this._onDidChange.event;

  refresh(): void {
    this._onDidChange.fire();
  }

  provideCodeLenses(document: vscode.TextDocument): vscode.CodeLens[] {
    if (!document.fileName.endsWith(`${path.sep}main.js`) && !document.fileName.endsWith('/main.js')) {
      return [];
    }
    if (!document.fileName.includes(`${path.sep}frontend${path.sep}`)) return [];
    const pkg = findAddonRootFromPath(document.fileName);
    if (!pkg) return [];

    const text = document.getText();
    const lenses: vscode.CodeLens[] = [];
    let m: RegExpExecArray | null;
    MODULE_CALL_RE.lastIndex = 0;
    while ((m = MODULE_CALL_RE.exec(text))) {
      const key = m[2];
      const start = document.positionAt(m.index);
      const range = new vscode.Range(start, start);
      lenses.push(
        new vscode.CodeLens(range, {
          title: 'Open module',
          command: 'myelinAddon.openModuleKey',
          arguments: [pkg.root, key],
        })
      );
      lenses.push(
        new vscode.CodeLens(range, {
          title: 'Remove',
          command: 'myelinAddon.removeModuleKey',
          arguments: [pkg.root, key, pkg.manifest.id],
        })
      );
    }
    return lenses;
  }
}

export function registerCodeLens(context: vscode.ExtensionContext): AddonBundleCodeLensProvider {
  const provider = new AddonBundleCodeLensProvider();
  context.subscriptions.push(
    vscode.languages.registerCodeLensProvider(
      [{ language: 'javascript', pattern: '**/frontend/main.js' }],
      provider
    ),
    vscode.commands.registerCommand(
      'myelinAddon.openModuleKey',
      async (addonRoot: string, key: string) => {
        const file = path.join(addonRoot, moduleKeyToRelPath(key));
        const doc = await vscode.workspace.openTextDocument(file);
        await vscode.window.showTextDocument(doc);
      }
    ),
    vscode.commands.registerCommand(
      'myelinAddon.removeModuleKey',
      async (addonRoot: string, key: string, addonId: string) => {
        const ok = await vscode.window.showWarningMessage(
          `Remove module ${key} and rebuild bundle?`,
          { modal: true },
          'Remove'
        );
        if (ok !== 'Remove') return;
        deleteFeatureModule(addonRoot, key);
        rebuildFrontendBundle(addonRoot, addonId);
        provider.refresh();
        vscode.window.showInformationMessage(`Removed ${key}`);
      }
    ),
    vscode.workspace.onDidChangeTextDocument((e) => {
      if (e.document.fileName.endsWith('main.js')) provider.refresh();
    })
  );
  return provider;
}
