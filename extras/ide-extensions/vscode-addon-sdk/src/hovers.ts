import * as vscode from 'vscode';
import { isAddonJsDocument, loadCatalog, type AddonSdkCatalog } from './catalog';
import { API_MEMBER_DOCS, PROPERTY_DOCS } from './propertyDocs';

function wordAt(
  document: vscode.TextDocument,
  position: vscode.Position
): { word: string; range: vscode.Range } | undefined {
  const range = document.getWordRangeAtPosition(position, /[A-Za-z0-9_.-]+/);
  if (!range) return undefined;
  return { word: document.getText(range), range };
}

function stringLiteralAt(
  document: vscode.TextDocument,
  position: vscode.Position
): { value: string; range: vscode.Range; key: string | null } | undefined {
  const line = document.lineAt(position.line).text;
  const re = /\b(target|region|type|id|tabId|path|href|title|label)\s*:\s*(['"`])([^'"`]*)\2/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(line))) {
    const quote = m[2];
    const value = m[3];
    const key = m[1];
    const valueStartCol = m.index + m[0].indexOf(quote) + 1;
    const valueEndCol = valueStartCol + value.length;
    if (position.character >= valueStartCol && position.character <= valueEndCol) {
      return {
        value,
        key,
        range: new vscode.Range(
          position.line,
          valueStartCol,
          position.line,
          valueEndCol
        ),
      };
    }
  }

  // .on('event')
  const onRe = /\.on\s*\(\s*(['"`])([^'"`]*)\1/g;
  while ((m = onRe.exec(line))) {
    const quote = m[1];
    const value = m[2];
    const valueStartCol = m.index + m[0].indexOf(quote) + 1;
    const valueEndCol = valueStartCol + value.length;
    if (position.character >= valueStartCol && position.character <= valueEndCol) {
      return {
        value,
        key: 'event',
        range: new vscode.Range(
          position.line,
          valueStartCol,
          position.line,
          valueEndCol
        ),
      };
    }
  }
  return undefined;
}

function lookupValueDoc(
  catalog: AddonSdkCatalog,
  key: string | null,
  value: string
): string | undefined {
  if (key === 'target') {
    return catalog.targets.find((t) => t.id === value)?.documentation;
  }
  if (key === 'region') {
    const fixed = catalog.regions.find((r) => r.id === value)?.documentation;
    if (fixed) return fixed;
    if (/^tab\./i.test(value)) {
      return `Dynamic tab region \`${value}\` (mounted where AddonTabBodyHosts is present).`;
    }
  }
  if (key === 'type') {
    return catalog.types.find((t) => t.id === value)?.documentation;
  }
  if (key === 'event') {
    return catalog.events.find((e) => e.id === value)?.documentation;
  }
  return undefined;
}

export function registerHoverProvider(context: vscode.ExtensionContext): void {
  const catalog = loadCatalog(context.extensionPath);

  const provider: vscode.HoverProvider = {
    provideHover(document, position) {
      if (!isAddonJsDocument(document)) return undefined;

      const str = stringLiteralAt(document, position);
      if (str) {
        const docText = lookupValueDoc(catalog, str.key, str.value);
        if (docText) {
          const md = new vscode.MarkdownString();
          md.appendMarkdown(`**\`${str.value}\`**`);
          if (str.key) md.appendMarkdown(` _(contribute \`${str.key}\`)_`);
          md.appendMarkdown(`\n\n${docText}`);
          return new vscode.Hover(md, str.range);
        }
      }

      const w = wordAt(document, position);
      if (!w) return undefined;

      // Property name before `:`
      const line = document.lineAt(position.line).text;
      const after = line.slice(w.range.end.character).trimStart();
      if (after.startsWith(':') && PROPERTY_DOCS[w.word]) {
        const md = new vscode.MarkdownString();
        md.appendMarkdown(`**\`${w.word}\`** — Addon contribution / page / menu field\n\n`);
        md.appendMarkdown(PROPERTY_DOCS[w.word]);
        return new vscode.Hover(md, w.range);
      }

      // MyelinAddon.member
      if (API_MEMBER_DOCS[w.word]) {
        const prefix = line.slice(Math.max(0, w.range.start.character - 12), w.range.start.character);
        if (/MyelinAddon\s*\.\s*$/.test(prefix) || prefix.endsWith('.')) {
          const md = new vscode.MarkdownString();
          md.appendMarkdown(`**\`MyelinAddon.${w.word}\`**\n\n`);
          md.appendMarkdown(API_MEMBER_DOCS[w.word]);
          return new vscode.Hover(md, w.range);
        }
      }

      if (w.word === 'MyelinAddon') {
        const md = new vscode.MarkdownString(
          '**`MyelinAddon`** — host API injected at runtime (`hostApi` ' +
            `${catalog.hostApi}` +
            '). See `docs/ADDONS.md`.'
        );
        return new vscode.Hover(md, w.range);
      }

      return undefined;
    },
  };

  context.subscriptions.push(
    vscode.languages.registerHoverProvider(
      [
        { language: 'javascript', scheme: 'file' },
        { language: 'typescript', scheme: 'file' },
      ],
      provider
    )
  );
}
