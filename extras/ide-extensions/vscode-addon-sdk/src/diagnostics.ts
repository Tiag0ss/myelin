import * as vscode from 'vscode';
import { isAddonJsDocument, loadCatalog, type AddonSdkCatalog } from './catalog';
import { isValidRegion } from './propertyDocs';

const COLLECTION = 'myelinAddon';

type StringHit = {
  key: string;
  value: string;
  valueStart: number;
  valueEnd: number;
};

/** Find `key: 'value'` / `key: "value"` occurrences in text. */
function findStringProps(text: string): StringHit[] {
  const hits: StringHit[] = [];
  const re =
    /\b(target|region|type|id|tabId|path|href)\s*:\s*(['"`])([^'"`\n]*)\2/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    const full = m[0];
    const key = m[1];
    const quote = m[2];
    const value = m[3];
    const keyIdx = m.index;
    const valueLiteralStart = keyIdx + full.indexOf(quote) + 1;
    hits.push({
      key,
      value,
      valueStart: valueLiteralStart,
      valueEnd: valueLiteralStart + value.length,
    });
  }
  return hits;
}

/**
 * Brace depth of the contribute({ … }) config object at `offset`.
 * 1 = top-level props (id/target/region/type). Nested callbacks / toast({ type })
 * are depth >= 2 and must not use contribution-type rules.
 */
function getContributeConfigDepth(text: string, offset: number): number | null {
  const before = text.slice(0, offset);
  let searchFrom = before.length;
  while (searchFrom > 0) {
    const idx = before.lastIndexOf('contribute', searchFrom - 1);
    if (idx < 0) return null;
    const after = before.slice(idx);
    const callMatch = after.match(/^contribute\s*\(/);
    if (!callMatch) {
      searchFrom = idx;
      continue;
    }
    let i = idx + callMatch[0].length;
    while (i < offset && /\s/.test(text[i] || '')) i++;
    if (text[i] !== '{') {
      searchFrom = idx;
      continue;
    }
    const objStart = i;
    let depth = 0;
    for (let j = objStart; j < offset; j++) {
      const ch = text[j];
      if (ch === '"' || ch === "'" || ch === '`') {
        const q = ch;
        j++;
        while (j < offset) {
          if (text[j] === '\\') {
            j += 2;
            continue;
          }
          if (text[j] === q) break;
          j++;
        }
        continue;
      }
      if (ch === '/' && text[j + 1] === '/') {
        j += 2;
        while (j < offset && text[j] !== '\n') j++;
        continue;
      }
      if (ch === '{') depth++;
      else if (ch === '}') depth--;
    }
    if (depth >= 1) return depth;
    searchFrom = idx;
  }
  return null;
}

function inContributeCall(text: string, offset: number): boolean {
  return getContributeConfigDepth(text, offset) !== null;
}

/** Only top-level contribute({ type/target/region }) — not toast({ type: 'info' }). */
function inContributeTopLevelProp(text: string, offset: number): boolean {
  return getContributeConfigDepth(text, offset) === 1;
}

function inOnCall(text: string, offset: number): boolean {
  const before = text.slice(Math.max(0, offset - 120), offset);
  return /\.on\s*\(\s*$/.test(before.replace(/['"`][^'"`]*$/, '')) ||
    /\.on\s*\(\s*['"`][^'"`]*$/.test(before);
}

function rangeFromOffsets(
  doc: vscode.TextDocument,
  start: number,
  end: number
): vscode.Range {
  return new vscode.Range(doc.positionAt(start), doc.positionAt(end));
}

function validateDocument(
  doc: vscode.TextDocument,
  catalog: AddonSdkCatalog,
  collection: vscode.DiagnosticCollection
): void {
  if (!isAddonJsDocument(doc)) {
    collection.delete(doc.uri);
    return;
  }

  const text = doc.getText();
  const diagnostics: vscode.Diagnostic[] = [];
  const targets = new Set(catalog.targets.map((t) => t.id));
  const regions = new Set(catalog.regions.map((r) => r.id));
  const types = new Set(catalog.types.map((t) => t.id));
  const events = new Set(catalog.events.map((e) => e.id));

  for (const hit of findStringProps(text)) {
    const range = rangeFromOffsets(doc, hit.valueStart, hit.valueEnd);

    if (hit.key === 'target' && inContributeTopLevelProp(text, hit.valueStart)) {
      if (hit.value && !targets.has(hit.value)) {
        const d = new vscode.Diagnostic(
          range,
          `Unknown contribution target '${hit.value}'. Use a known host target (see Myelin Addon catalog).`,
          vscode.DiagnosticSeverity.Error
        );
        d.source = COLLECTION;
        d.code = 'unknown-target';
        diagnostics.push(d);
      }
    }

    if (hit.key === 'region' && inContributeTopLevelProp(text, hit.valueStart)) {
      if (hit.value && !isValidRegion(hit.value, regions)) {
        const d = new vscode.Diagnostic(
          range,
          `Unknown contribution region '${hit.value}'. Use a fixed region or tab.<tabId>.`,
          vscode.DiagnosticSeverity.Error
        );
        d.source = COLLECTION;
        d.code = 'unknown-region';
        diagnostics.push(d);
      }
    }

    if (hit.key === 'type' && inContributeTopLevelProp(text, hit.valueStart)) {
      if (hit.value && !types.has(hit.value)) {
        const d = new vscode.Diagnostic(
          range,
          `Unknown contribution type '${hit.value}'. Expected: ${[...types].join(', ')}.`,
          vscode.DiagnosticSeverity.Error
        );
        d.source = COLLECTION;
        d.code = 'unknown-type';
        diagnostics.push(d);
      }
    }

    if (hit.key === 'href' && hit.value) {
      if (!hit.value.startsWith('/addons/')) {
        const d = new vscode.Diagnostic(
          range,
          `Menu href should stay under /addons/<addonId>/… (got '${hit.value}').`,
          vscode.DiagnosticSeverity.Warning
        );
        d.source = COLLECTION;
        d.code = 'href-prefix';
        diagnostics.push(d);
      }
    }
  }

  // MyelinAddon.on('eventName'
  const onRe = /\.on\s*\(\s*(['"`])([^'"`\n]*)\1/g;
  let om: RegExpExecArray | null;
  while ((om = onRe.exec(text))) {
    const value = om[2];
    const quote = om[1];
    const valueStart = om.index + om[0].indexOf(quote) + 1;
    if (!value) continue;
    // Allow unknown custom events as info-only? Prefer warn for typos of known patterns
    const looksKnownFamily =
      /:(beforeSave|afterSave|saved|opened|closed|tabChanged|saveFailed)$/.test(value) ||
      /^(kanban|gantt|table|list|chart):/.test(value) ||
      events.has(value);
    if (looksKnownFamily && !events.has(value)) {
      const d = new vscode.Diagnostic(
        rangeFromOffsets(doc, valueStart, valueStart + value.length),
        `Event '${value}' is not in the known Addon event catalog (may still work if you emit it yourself).`,
        vscode.DiagnosticSeverity.Warning
      );
      d.source = COLLECTION;
      d.code = 'unknown-event';
      diagnostics.push(d);
    }
  }

  // contribute({ … }) missing required keys (best-effort per call site)
  const contributeRe = /MyelinAddon\.contribute\s*\(\s*\{([\s\S]*?)\}\s*\)/g;
  let cm: RegExpExecArray | null;
  while ((cm = contributeRe.exec(text))) {
    const body = cm[1];
    const blockStart = cm.index;
    const required = ['id', 'target', 'region', 'type'] as const;
    for (const key of required) {
      const has = new RegExp(`\\b${key}\\s*:`).test(body);
      if (!has) {
        // Point at contribute(
        const d = new vscode.Diagnostic(
          rangeFromOffsets(doc, blockStart, blockStart + 'MyelinAddon.contribute'.length),
          `contribute() is missing required property '${key}'.`,
          vscode.DiagnosticSeverity.Warning
        );
        d.source = COLLECTION;
        d.code = 'missing-prop';
        diagnostics.push(d);
      }
    }
    if (/\btype\s*:\s*['"`]tab['"`]/.test(body) && !/\btabId\s*:/.test(body)) {
      const d = new vscode.Diagnostic(
        rangeFromOffsets(doc, blockStart, blockStart + 'MyelinAddon.contribute'.length),
        `type: 'tab' usually requires tabId.`,
        vscode.DiagnosticSeverity.Warning
      );
      d.source = COLLECTION;
      d.code = 'tab-needs-tabId';
      diagnostics.push(d);
    }
  }

  void inContributeCall;
  void inOnCall; // reserved for future tighter scoping
  collection.set(doc.uri, diagnostics);
}

export function registerDiagnostics(
  context: vscode.ExtensionContext
): void {
  const catalog = loadCatalog(context.extensionPath);
  const collection = vscode.languages.createDiagnosticCollection(COLLECTION);
  context.subscriptions.push(collection);

  const run = (doc: vscode.TextDocument | undefined) => {
    if (!doc) return;
    validateDocument(doc, catalog, collection);
  };

  if (vscode.window.activeTextEditor) {
    run(vscode.window.activeTextEditor.document);
  }

  context.subscriptions.push(
    vscode.workspace.onDidOpenTextDocument((doc) => run(doc)),
    vscode.workspace.onDidChangeTextDocument((e) => run(e.document)),
    vscode.workspace.onDidCloseTextDocument((doc) => collection.delete(doc.uri)),
    vscode.window.onDidChangeActiveTextEditor((ed) => run(ed?.document))
  );

  for (const doc of vscode.workspace.textDocuments) {
    run(doc);
  }
}
