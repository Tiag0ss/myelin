import * as fs from 'fs';
import * as path from 'path';
import * as vscode from 'vscode';
import { findAddonRootFromPath, resolveAddonPackage, type AddonPackage } from './addonRoot';
import { deleteFeatureModule, discoverFeatureModules } from './codegen/featureModule';
import { rebuildFrontendBundle } from './codegen/mainJs';
import { wizardContributeToView } from './wizards/contribute';
import { wizardAddMenu } from './wizards/menus';
import { wizardAddPage } from './wizards/pages';
import { wizardTables } from './wizards/tables';

type NodeKind = 'root' | 'group' | 'module' | 'table';

export class AddonTreeItem extends vscode.TreeItem {
  constructor(
    public readonly kind: NodeKind,
    label: string,
    public readonly pkgRoot: string,
    public readonly resource?: string,
    collapsible?: vscode.TreeItemCollapsibleState
  ) {
    super(
      label,
      collapsible ??
        (kind === 'root' || kind === 'group'
          ? vscode.TreeItemCollapsibleState.Collapsed
          : vscode.TreeItemCollapsibleState.None)
    );
    this.contextValue = kind;
    if (resource && (kind === 'module' || kind === 'table')) {
      this.resourceUri = vscode.Uri.file(resource);
      this.command = {
        command: 'vscode.open',
        title: 'Open',
        arguments: [this.resourceUri],
      };
    }
  }
}

export class AddonTreeProvider implements vscode.TreeDataProvider<AddonTreeItem> {
  private readonly _onDidChange = new vscode.EventEmitter<AddonTreeItem | undefined | null>();
  readonly onDidChangeTreeData = this._onDidChange.event;

  refresh(): void {
    this._onDidChange.fire(undefined);
  }

  getTreeItem(element: AddonTreeItem): vscode.TreeItem {
    return element;
  }

  async getChildren(element?: AddonTreeItem): Promise<AddonTreeItem[]> {
    if (!element) {
      const pkgs = await this.listPackages();
      return pkgs.map(
        (p) =>
          new AddonTreeItem(
            'root',
            p.manifest.id,
            p.root,
            p.manifestPath,
            vscode.TreeItemCollapsibleState.Expanded
          )
      );
    }

    if (element.kind === 'root') {
      return [
        new AddonTreeItem('group', 'pages', element.pkgRoot),
        new AddonTreeItem('group', 'menus', element.pkgRoot),
        new AddonTreeItem('group', 'contributions', element.pkgRoot),
        new AddonTreeItem('group', 'tables', element.pkgRoot),
      ];
    }

    if (element.kind === 'group') {
      if (element.label === 'tables') {
        const dir = path.join(element.pkgRoot, 'tables');
        if (!fs.existsSync(dir)) return [];
        return fs
          .readdirSync(dir)
          .filter((f) => f.endsWith('.json'))
          .map(
            (f) =>
              new AddonTreeItem(
                'table',
                f.replace(/\.json$/, ''),
                element.pkgRoot,
                path.join(dir, f)
              )
          );
      }
      const modules = discoverFeatureModules(element.pkgRoot).filter((m) =>
        m.key.startsWith(String(element.label) + '/')
      );
      return modules.map(
        (m) => new AddonTreeItem('module', m.key, element.pkgRoot, m.filePath)
      );
    }

    return [];
  }

  private async listPackages(): Promise<AddonPackage[]> {
    const folders = vscode.workspace.workspaceFolders;
    if (!folders?.length) return [];
    const out: AddonPackage[] = [];
    for (const folder of folders) {
      for (const rel of ['extras/addons', 'addons']) {
        const base = path.join(folder.uri.fsPath, rel);
        if (!fs.existsSync(base)) continue;
        for (const name of fs.readdirSync(base)) {
          const dir = path.join(base, name);
          if (!fs.statSync(dir).isDirectory()) continue;
          const found = findAddonRootFromPath(dir);
          if (found) out.push(found);
        }
      }
    }
    return out;
  }
}

export function registerAddonTree(
  context: vscode.ExtensionContext,
  extensionPath: string
): AddonTreeProvider {
  const provider = new AddonTreeProvider();
  context.subscriptions.push(
    vscode.window.registerTreeDataProvider('myelinAddon.packagesView', provider),
    vscode.commands.registerCommand('myelinAddon.tree.refresh', () => provider.refresh()),
    vscode.commands.registerCommand('myelinAddon.tree.addPage', async (item?: AddonTreeItem) => {
      const uri = item ? vscode.Uri.file(item.pkgRoot) : undefined;
      await wizardAddPage(uri);
      provider.refresh();
    }),
    vscode.commands.registerCommand('myelinAddon.tree.addMenu', async (item?: AddonTreeItem) => {
      const uri = item ? vscode.Uri.file(item.pkgRoot) : undefined;
      await wizardAddMenu(uri);
      provider.refresh();
    }),
    vscode.commands.registerCommand(
      'myelinAddon.tree.contribute',
      async (item?: AddonTreeItem) => {
        const uri = item ? vscode.Uri.file(item.pkgRoot) : undefined;
        await wizardContributeToView(extensionPath, uri);
        provider.refresh();
      }
    ),
    vscode.commands.registerCommand('myelinAddon.tree.tables', async (item?: AddonTreeItem) => {
      const uri = item ? vscode.Uri.file(item.pkgRoot) : undefined;
      await wizardTables(uri);
      provider.refresh();
    }),
    vscode.commands.registerCommand(
      'myelinAddon.tree.removeModule',
      async (item?: AddonTreeItem) => {
        if (!item?.resource || item.kind !== 'module') return;
        const key = String(item.label);
        const ok = await vscode.window.showWarningMessage(
          `Remove module ${key}?`,
          { modal: true },
          'Remove'
        );
        if (ok !== 'Remove') return;
        deleteFeatureModule(item.pkgRoot, key);
        const pkg = await resolveAddonPackage(vscode.Uri.file(item.pkgRoot));
        if (pkg) rebuildFrontendBundle(pkg.root, pkg.manifest.id);
        provider.refresh();
      }
    )
  );

  const watcher = vscode.workspace.createFileSystemWatcher('**/extras/addons/**/*');
  watcher.onDidChange(() => provider.refresh());
  watcher.onDidCreate(() => provider.refresh());
  watcher.onDidDelete(() => provider.refresh());
  context.subscriptions.push(watcher);

  return provider;
}
