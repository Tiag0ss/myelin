import {
  HOST_API_VERSION,
  KNOWN_CONTRIBUTION_REGIONS,
  KNOWN_CONTRIBUTION_TARGETS,
  KNOWN_CONTRIBUTION_TYPES,
  MAX_ADDON_ZIP_BYTES,
  TAB_REGION_PREFIX,
} from '../../../lib/addons/constants';
import { ADDON_SAVE_ENTITIES } from '../../../lib/addons/lifecycleEvents';
import { parseAddonManifest, parseTableJson } from '../../../lib/addons/manifestValidate';

export type McpTextResult = {
  content: { type: 'text'; text: string }[];
  isError?: boolean;
};

function textResult(data: unknown, isError = false): McpTextResult {
  return {
    content: [{ type: 'text' as const, text: JSON.stringify(data, null, 2) }],
    isError,
  };
}

/** Truthy query values for `/api/mcp?addonSdk=…` opt-in. */
export function isAddonSdkOptIn(raw: unknown): boolean {
  if (raw == null) return false;
  const values = Array.isArray(raw) ? raw : [raw];
  return values.some((v) => {
    const s = String(v).trim().toLowerCase();
    return s === '1' || s === 'true' || s === 'yes';
  });
}

const HOST_METHODS = [
  'hostApi',
  'register',
  'contribute',
  'registerPage',
  'registerMenu',
  'on',
  'emit',
  'getContext',
  'api.get',
  'api.post',
  'api.put',
  'api.patch',
  'api.delete',
  'api.addonData.list',
  'api.addonData.get',
  'api.addonData.create',
  'api.addonData.update',
  'api.addonData.delete',
  'ui.toast',
  'ui.confirm',
  'ui.button',
  'ui.textField',
  'ui.textarea',
  'ui.select',
  'ui.checkbox',
  'ui.helpText',
] as const;

export function buildAddonSdkCatalog() {
  const saveEvents = ADDON_SAVE_ENTITIES.flatMap((entity) => [
    `${entity}:beforeSave`,
    `${entity}:afterSave`,
    `${entity}:saved`,
  ]);
  return {
    hostApi: HOST_API_VERSION,
    maxZipBytes: MAX_ADDON_ZIP_BYTES,
    targets: [...KNOWN_CONTRIBUTION_TARGETS],
    regions: [...KNOWN_CONTRIBUTION_REGIONS],
    tabRegionPrefix: TAB_REGION_PREFIX,
    regionNotes: {
      dynamicTabRegions: `${TAB_REGION_PREFIX}<tabId> (e.g. tab.overview) — in addition to fixed regions`,
      legacyAliases: ['fields', 'sidebar'],
    },
    contributionTypes: [...KNOWN_CONTRIBUTION_TYPES],
    saveEntities: [...ADDON_SAVE_ENTITIES],
    events: [...saveEvents, 'task:saveFailed'],
    hostMethods: [...HOST_METHODS],
    docs: {
      addons: 'docs/ADDONS.md',
      sample: 'extras/addons/sample-task-panel/',
      vscodeHelper: 'extras/ide-extensions/vscode-addon-sdk/',
    },
  };
}

const ADDON_SDK_GUIDE = {
  summary:
    'Myelin Addon SDK — author unpacked packages under extras/addons/<id>/ (dev) or upload a ZIP. Plain JS frontend; window.MyelinAddon host. No npm required inside the addon package.',
  packageLayout: [
    'manifest.json (required)',
    'frontend/main.js (typical entry)',
    'backend/main.js (optional)',
    'tables/*.json (optional Addon_* schemas)',
    'assets/** (optional)',
  ],
  hostApi: HOST_API_VERSION,
  checklist: [
    'manifest.id is a lowercase slug; version is semver; hostApi must equal host major.',
    'permissions[] are /api/... path prefixes for MyelinAddon.api (own /api/addons/<id>/data/... always allowed).',
    'TableName must start with Addon_ and include a token from the addon key (e.g. Addon_SampleTaskPanel_Notes).',
    'Menu hrefs must stay under /addons/<id>/....',
    'Use MyelinAddon.register({ id, setup }) then contribute / registerPage / registerMenu / on.',
    'Time display and ConfirmAlertModal rules apply in host UI kit — no alert()/confirm().',
    'Dev: place under extras/addons/<id>/, activate in Administration → Addons, use Reload dev addons after edits.',
  ],
  sample: 'extras/addons/sample-task-panel/',
  docs: 'docs/ADDONS.md',
  mcpOptIn: 'Append ?addonSdk=1 to the MCP URL to expose these reference tools (off by default).',
};

export function toolAddonSdkCatalog(): McpTextResult {
  return textResult({ success: true, data: buildAddonSdkCatalog() });
}

export function toolAddonSdkGuide(): McpTextResult {
  return textResult({ success: true, data: ADDON_SDK_GUIDE });
}

export function toolValidateAddonManifest(args: Record<string, unknown>): McpTextResult {
  let manifestRaw: unknown = args.manifest;
  if (typeof manifestRaw === 'string') {
    try {
      manifestRaw = JSON.parse(manifestRaw);
    } catch {
      return textResult(
        { success: false, message: 'manifest must be a JSON object or a JSON string' },
        true
      );
    }
  }
  if (manifestRaw == null || typeof manifestRaw !== 'object') {
    return textResult({ success: false, message: 'manifest is required' }, true);
  }

  const parsed = parseAddonManifest(manifestRaw);
  if (!parsed.ok) {
    return textResult({ success: false, errors: [parsed.message] }, true);
  }

  const warnings: string[] = [];
  const errors: string[] = [];
  const tablesRaw = args.tables;

  if (tablesRaw !== undefined) {
    if (!Array.isArray(tablesRaw)) {
      return textResult({ success: false, errors: ['tables must be an array of table JSON objects'] }, true);
    }
    const core = new Set<string>();
    const seen = new Set<string>();
    for (let i = 0; i < tablesRaw.length; i++) {
      const result = parseTableJson(tablesRaw[i], parsed.manifest.id, core, seen);
      if (!result.ok) {
        errors.push(`tables[${i}]: ${result.message}`);
      } else {
        seen.add(result.table.TableName);
      }
    }
    const declared = parsed.manifest.tables ?? [];
    for (const name of declared) {
      if (!seen.has(name)) {
        warnings.push(`manifest.tables lists "${name}" but no matching tables[] entry was validated`);
      }
    }
  }

  if (errors.length > 0) {
    return textResult({ success: false, errors, warnings: warnings.length ? warnings : undefined }, true);
  }

  return textResult({
    success: true,
    data: { manifest: parsed.manifest },
    warnings: warnings.length ? warnings : undefined,
  });
}
