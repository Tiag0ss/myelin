import * as fs from 'fs';
import * as path from 'path';
import * as vscode from 'vscode';
import { registerCompletionProvider } from './completions';
import { registerDiagnostics } from './diagnostics';
import { registerHoverProvider } from './hovers';
import { scaffoldAddonPackage } from './scaffold';

async function openSdkDocs(): Promise<void> {
  const folders = vscode.workspace.workspaceFolders;
  if (folders?.length) {
    const candidate = path.join(folders[0].uri.fsPath, 'docs', 'ADDONS.md');
    if (fs.existsSync(candidate)) {
      const doc = await vscode.workspace.openTextDocument(candidate);
      await vscode.window.showTextDocument(doc, { preview: false });
      return;
    }
  }
  await vscode.env.openExternal(
    vscode.Uri.parse(
      'https://github.com/search?q=Myelin+ADDONS.md&type=code'
    )
  );
  vscode.window.showInformationMessage(
    'docs/ADDONS.md not found in workspace — opened a search link. Prefer opening the Myelin repo.'
  );
}

/**
 * Copy myelin-addon.d.ts into workspace and ensure a jsconfig reference
 * so IntelliSense works for addon JS without a full TS project.
 */
async function injectTypings(context: vscode.ExtensionContext): Promise<void> {
  const folders = vscode.workspace.workspaceFolders;
  if (!folders?.length) {
    vscode.window.showErrorMessage('Open a workspace folder first.');
    return;
  }
  const root = folders[0].uri.fsPath;
  const src = path.join(context.extensionPath, 'types', 'myelin-addon.d.ts');
  if (!fs.existsSync(src)) {
    vscode.window.showErrorMessage('Extension typings missing (types/myelin-addon.d.ts).');
    return;
  }

  const pick = await vscode.window.showQuickPick(
    [
      {
        label: 'Workspace .myelin/',
        description: 'Copy typings to .myelin/myelin-addon.d.ts + update/create jsconfig',
      },
      {
        label: 'extras/addons only',
        description: 'Copy into each extras/addons/*/ folder',
      },
    ],
    { placeHolder: 'Where to inject MyelinAddon typings?' }
  );
  if (!pick) return;

  if (pick.label.startsWith('Workspace')) {
    const dir = path.join(root, '.myelin');
    fs.mkdirSync(dir, { recursive: true });
    const dest = path.join(dir, 'myelin-addon.d.ts');
    fs.copyFileSync(src, dest);

    const jsconfigPath = path.join(root, 'jsconfig.json');
    let jsconfig: {
      compilerOptions?: Record<string, unknown>;
      include?: string[];
      typeAcquisition?: { include?: string[] };
    } = {};
    if (fs.existsSync(jsconfigPath)) {
      try {
        jsconfig = JSON.parse(fs.readFileSync(jsconfigPath, 'utf8'));
      } catch {
        jsconfig = {};
      }
    }
    const include = new Set(jsconfig.include || ['**/*']);
    include.add('.myelin/myelin-addon.d.ts');
    include.add('extras/addons/**/*.js');
    jsconfig.include = Array.from(include);
    jsconfig.compilerOptions = {
      ...(jsconfig.compilerOptions || {}),
      allowJs: true,
      checkJs: true,
      noEmit: true,
      lib: ['ES2022', 'DOM'],
    };
    fs.writeFileSync(jsconfigPath, JSON.stringify(jsconfig, null, 2) + '\n');
    vscode.window.showInformationMessage(
      'Injected .myelin/myelin-addon.d.ts and updated jsconfig.json'
    );
    return;
  }

  const addonsRoot = path.join(root, 'extras', 'addons');
  if (!fs.existsSync(addonsRoot)) {
    vscode.window.showErrorMessage('extras/addons not found in this workspace.');
    return;
  }
  let count = 0;
  for (const name of fs.readdirSync(addonsRoot)) {
    const dir = path.join(addonsRoot, name);
    if (!fs.statSync(dir).isDirectory()) continue;
    if (!fs.existsSync(path.join(dir, 'manifest.json'))) continue;
    fs.copyFileSync(src, path.join(dir, 'myelin-addon.d.ts'));
    const jc = path.join(dir, 'jsconfig.json');
    if (!fs.existsSync(jc)) {
      fs.writeFileSync(
        jc,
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
    }
    count += 1;
  }
  vscode.window.showInformationMessage(
    `Injected typings into ${count} addon package(s) under extras/addons`
  );
}

export function activate(context: vscode.ExtensionContext): void {
  registerCompletionProvider(context);
  registerHoverProvider(context);
  registerDiagnostics(context);

  context.subscriptions.push(
    vscode.commands.registerCommand('myelinAddon.scaffold', () =>
      scaffoldAddonPackage(context)
    ),
    vscode.commands.registerCommand('myelinAddon.openDocs', () => openSdkDocs()),
    vscode.commands.registerCommand('myelinAddon.injectTypings', () =>
      injectTypings(context)
    )
  );
}

export function deactivate(): void {}
