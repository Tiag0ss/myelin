import * as vscode from 'vscode';
import { isAddonJsDocument, loadCatalog, type CatalogItem } from './catalog';

type FieldKind = 'target' | 'region' | 'type' | 'event';

function detectField(linePrefix: string): FieldKind | null {
  if (/\btarget\s*:\s*['"`]?[^'"`]*$/.test(linePrefix)) return 'target';
  if (/\bregion\s*:\s*['"`]?[^'"`]*$/.test(linePrefix)) return 'region';
  if (/\btype\s*:\s*['"`]?[^'"`]*$/.test(linePrefix)) return 'type';
  // MyelinAddon.on('…'  or .on("…
  if (/\.on\s*\(\s*['"`][^'"`]*$/.test(linePrefix)) return 'event';
  return null;
}

/** True when the cursor is already inside a string literal on this line. */
function insideStringLiteral(linePrefix: string): boolean {
  return /['"`][^'"`]*$/.test(linePrefix);
}

function toItems(
  list: CatalogItem[],
  kind: FieldKind,
  linePrefix: string
): vscode.CompletionItem[] {
  const quoted = insideStringLiteral(linePrefix);
  return list.map((entry, index) => {
    const item = new vscode.CompletionItem(entry.id, vscode.CompletionItemKind.EnumMember);
    item.detail = `Myelin Addon ${kind}`;
    item.documentation = new vscode.MarkdownString(entry.documentation);
    item.sortText = String(index).padStart(4, '0');
    item.insertText = quoted ? entry.id : `'${entry.id}'`;
    return item;
  });
}

export function registerCompletionProvider(
  context: vscode.ExtensionContext
): void {
  const catalog = loadCatalog(context.extensionPath);

  const provider: vscode.CompletionItemProvider = {
    provideCompletionItems(document, position) {
      if (!isAddonJsDocument(document)) return undefined;

      const linePrefix = document
        .lineAt(position)
        .text.slice(0, position.character);
      const kind = detectField(linePrefix);
      if (!kind) return undefined;

      if (kind === 'target') return toItems(catalog.targets, kind, linePrefix);
      if (kind === 'region') {
        const extras: CatalogItem[] = [
          {
            id: 'tab.overview',
            documentation: 'Example dynamic tab region (tab.<tabId>)',
          },
          {
            id: 'tab.checklist',
            documentation: 'Example dynamic tab region (tab.<tabId>)',
          },
        ];
        return toItems([...catalog.regions, ...extras], kind, linePrefix);
      }
      if (kind === 'type') return toItems(catalog.types, kind, linePrefix);
      return toItems(catalog.events, kind, linePrefix);
    },
  };

  context.subscriptions.push(
    vscode.languages.registerCompletionItemProvider(
      [
        { language: 'javascript', scheme: 'file' },
        { language: 'typescript', scheme: 'file' },
      ],
      provider,
      "'",
      '"',
      '`',
      ':',
      ' '
    )
  );
}
