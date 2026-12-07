import * as path from 'path';
import * as vscode from 'vscode';
import { findAddonRootFromPath, type AddonPackage } from './addonRoot';
import {
  kindFromKey,
  parseModuleFile,
  type FeatureKind,
  type FeatureModule,
} from './codegen/featureModule';

export type ModuleEditContext = {
  pkg: AddonPackage;
  module: FeatureModule;
  kind: FeatureKind;
  /** Best-effort host target from file body or filename */
  inferredTarget?: string;
  /** Best-effort region from file body or filename */
  inferredRegion?: string;
};

function mostCommon(values: string[]): string | undefined {
  if (!values.length) return undefined;
  const counts = new Map<string, number>();
  for (const v of values) counts.set(v, (counts.get(v) || 0) + 1);
  return Array.from(counts.entries()).sort((a, b) => b[1] - a[1])[0]?.[0];
}

function inferFromBody(body: string): { target?: string; region?: string } {
  const targets = Array.from(body.matchAll(/\btarget\s*:\s*['"`]([^'"`]+)['"`]/g)).map(
    (m) => m[1]
  );
  const regions = Array.from(body.matchAll(/\bregion\s*:\s*['"`]([^'"`]+)['"`]/g)).map(
    (m) => m[1]
  );
  return {
    target: mostCommon(targets),
    region: mostCommon(regions.filter((r) => r !== 'tabs')),
  };
}

/** Reverse contributionFileSlug-ish: task_detail__sidebar__notes → target/region. */
function inferFromModuleKey(key: string): { target?: string; region?: string } {
  if (!key.startsWith('contributions/')) return {};
  const base = key.slice('contributions/'.length);
  const parts = base.split('__');
  if (parts.length < 2) return {};
  const target = parts[0].replace(/_/g, '.');
  const region = parts[1].replace(/_/g, '.');
  return { target, region };
}

export function isAddonModulePath(fsPath: string): boolean {
  return /frontend[/\\](pages|menus|contributions)[/\\].+\.js$/i.test(fsPath);
}

export function resolveModuleEditContext(
  uri?: vscode.Uri
): ModuleEditContext | null {
  const fsPath =
    uri?.fsPath ||
    vscode.window.activeTextEditor?.document.uri.fsPath ||
    '';
  if (!fsPath || !isAddonModulePath(fsPath)) return null;

  const pkg = findAddonRootFromPath(fsPath);
  if (!pkg) return null;

  const module = parseModuleFile(fsPath);
  if (!module) return null;

  const fromBody = inferFromBody(module.body);
  const fromKey = inferFromModuleKey(module.key);

  return {
    pkg,
    module,
    kind: kindFromKey(module.key),
    inferredTarget: fromBody.target || fromKey.target,
    inferredRegion: fromBody.region || fromKey.region,
  };
}

export function moduleResourceWhen(): string {
  return 'resourcePath =~ /frontend[/\\\\](pages|menus|contributions)[/\\\\].+\\.js$/';
}
