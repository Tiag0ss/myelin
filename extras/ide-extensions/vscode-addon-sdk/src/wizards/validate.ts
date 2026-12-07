import * as fs from 'fs';
import * as path from 'path';
import * as vscode from 'vscode';
import { resolveAddonPackage, type AddonPackage } from '../addonRoot';
import { loadCatalog, type AddonSdkCatalog } from '../catalog';
import { discoverFeatureModules } from '../codegen/featureModule';
import { isValidAddonTableName } from '../naming';

export type ValidationIssue = {
  severity: 'error' | 'warning';
  message: string;
};

const packageDiagnostics = vscode.languages.createDiagnosticCollection('myelinAddon.package');

function isKnownRegion(catalog: AddonSdkCatalog, region: string): boolean {
  if (catalog.regions.some((r) => r.id === region)) return true;
  return /^tab\.[a-z0-9][a-z0-9._-]*$/i.test(region);
}

export function validateAddonPackage(
  pkg: AddonPackage,
  extensionPath: string
): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const catalog = loadCatalog(extensionPath);
  const m = pkg.manifest;
  const coreTables = new Set(
    (catalog.coreTables || []).map((t) => t.toLowerCase())
  );

  if (m.hostApi !== catalog.hostApi) {
    issues.push({
      severity: 'error',
      message: `hostApi must be ${catalog.hostApi} (found ${m.hostApi})`,
    });
  }
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(m.id)) {
    issues.push({ severity: 'error', message: `Invalid addon id slug: ${m.id}` });
  }

  const entry = m.frontend?.entry || 'frontend/main.js';
  if (!fs.existsSync(path.join(pkg.root, entry))) {
    issues.push({ severity: 'error', message: `Missing frontend entry: ${entry}` });
  }

  for (const menu of m.menus || []) {
    const href = String((menu as { href?: string }).href || '');
    if (href && !href.startsWith(`/addons/${m.id}/`)) {
      issues.push({
        severity: 'error',
        message: `Menu href must stay under /addons/${m.id}/: ${href}`,
      });
    }
  }

  for (const c of m.contributions || []) {
    const target = String((c as { target?: string }).target || '');
    const region = String((c as { region?: string }).region || '');
    const type = String((c as { type?: string }).type || '');
    if (target && !catalog.targets.some((t) => t.id === target)) {
      issues.push({ severity: 'warning', message: `Unknown contribution target: ${target}` });
    }
    if (region && !isKnownRegion(catalog, region)) {
      issues.push({ severity: 'warning', message: `Unknown contribution region: ${region}` });
    }
    if (type && !catalog.types.some((t) => t.id === type)) {
      issues.push({ severity: 'warning', message: `Unknown contribution type: ${type}` });
    }
  }

  const tablesDir = path.join(pkg.root, 'tables');
  if (fs.existsSync(tablesDir)) {
    for (const name of fs.readdirSync(tablesDir)) {
      if (!name.endsWith('.json')) continue;
      const file = path.join(tablesDir, name);
      try {
        const table = JSON.parse(fs.readFileSync(file, 'utf8')) as {
          TableName?: string;
        };
        const tn = table.TableName || path.basename(name, '.json');
        if (!isValidAddonTableName(tn, m.id)) {
          issues.push({
            severity: 'error',
            message: `Table ${tn} must start with Addon_<AddonToken>_… for id ${m.id}`,
          });
        }
        if (coreTables.has(tn.toLowerCase())) {
          issues.push({
            severity: 'error',
            message: `Table ${tn} collides with a core system table name`,
          });
        }
      } catch {
        issues.push({ severity: 'error', message: `Invalid table JSON: ${name}` });
      }
    }
  }

  const modules = discoverFeatureModules(pkg.root);
  if (!modules.length) {
    issues.push({
      severity: 'warning',
      message: 'No feature modules under frontend/pages|menus|contributions',
    });
  }

  return issues;
}

function publishProblems(pkg: AddonPackage, issues: ValidationIssue[]): void {
  const uri = vscode.Uri.file(pkg.manifestPath);
  const diagnostics: vscode.Diagnostic[] = issues.map((issue) => {
    const d = new vscode.Diagnostic(
      new vscode.Range(0, 0, 0, 1),
      issue.message,
      issue.severity === 'error'
        ? vscode.DiagnosticSeverity.Error
        : vscode.DiagnosticSeverity.Warning
    );
    d.source = 'myelinAddon.package';
    return d;
  });
  packageDiagnostics.set(uri, diagnostics);
}

export function registerPackageDiagnostics(
  context: vscode.ExtensionContext
): void {
  context.subscriptions.push(packageDiagnostics);
}

export async function wizardValidate(
  extensionPath: string,
  uri?: vscode.Uri
): Promise<void> {
  const pkg = await resolveAddonPackage(uri);
  if (!pkg) return;

  const channel = vscode.window.createOutputChannel('Myelin Addon SDK');
  const issues = validateAddonPackage(pkg, extensionPath);
  publishProblems(pkg, issues);
  channel.clear();
  channel.appendLine(`Validate ${pkg.manifest.id} @ ${pkg.root}`);
  channel.appendLine('---');
  if (!issues.length) {
    channel.appendLine('OK — no issues found.');
    channel.show(true);
    vscode.window.showInformationMessage(`Addon ${pkg.manifest.id}: OK`);
    return;
  }
  for (const issue of issues) {
    channel.appendLine(`${issue.severity.toUpperCase()}: ${issue.message}`);
  }
  channel.show(true);
  const errors = issues.filter((i) => i.severity === 'error').length;
  const warnings = issues.filter((i) => i.severity === 'warning').length;
  vscode.window.showWarningMessage(
    `Addon ${pkg.manifest.id}: ${errors} error(s), ${warnings} warning(s) — see Problems + Output`
  );
}
