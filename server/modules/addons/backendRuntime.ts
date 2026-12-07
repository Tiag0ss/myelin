import fs from 'fs';
import path from 'path';
import vm from 'vm';
import { HOST_API_VERSION } from '../../../lib/addons/constants';
import logger from '../../utils/logger';
import { getDevAddonScanRoots, isAddonsDevModeEnabled } from './paths';
import { resolveUnderRoot } from '../../../lib/addons/zipPaths';
import type { AddonManifest } from '../../../lib/addons/manifestValidate';

type BackendLoadableAddon = {
  addonKey: string;
  packageDir: string;
};

function readManifestFromDir(packageDir: string): AddonManifest | null {
  try {
    return JSON.parse(fs.readFileSync(path.join(packageDir, 'manifest.json'), 'utf8')) as AddonManifest;
  } catch {
    return null;
  }
}

type ServerHandler = (payload: unknown) => void | Promise<void>;

type HandlerEntry = { addonKey: string; handler: ServerHandler };

const handlersByAddon = new Map<string, Map<string, Set<ServerHandler>>>();
const handlersByEvent = new Map<string, Set<HandlerEntry>>();
let watchStarted = false;
let watchTimer: ReturnType<typeof setTimeout> | null = null;
let reloadBackendsFn: (() => Promise<void>) | null = null;

function trackHandler(addonKey: string, event: string, handler: ServerHandler): () => void {
  if (!handlersByAddon.has(addonKey)) handlersByAddon.set(addonKey, new Map());
  const byEvent = handlersByAddon.get(addonKey)!;
  if (!byEvent.has(event)) byEvent.set(event, new Set());
  byEvent.get(event)!.add(handler);

  if (!handlersByEvent.has(event)) handlersByEvent.set(event, new Set());
  const entry: HandlerEntry = { addonKey, handler };
  handlersByEvent.get(event)!.add(entry);

  return () => {
    byEvent.get(event)?.delete(handler);
    handlersByEvent.get(event)?.delete(entry);
  };
}

export function unloadBackendAddon(addonKey: string): void {
  const byEvent = handlersByAddon.get(addonKey);
  if (!byEvent) return;
  for (const [event, set] of byEvent) {
    const global = handlersByEvent.get(event);
    if (!global) continue;
    for (const handler of set) {
      for (const entry of Array.from(global)) {
        if (entry.addonKey === addonKey && entry.handler === handler) {
          global.delete(entry);
        }
      }
    }
  }
  handlersByAddon.delete(addonKey);
}

export function unloadAllBackendAddons(): void {
  for (const key of Array.from(handlersByAddon.keys())) {
    unloadBackendAddon(key);
  }
}

export async function emitAddonServerEvent(event: string, payload?: unknown): Promise<void> {
  const set = handlersByEvent.get(event);
  if (!set || set.size === 0) return;
  for (const { addonKey, handler } of Array.from(set)) {
    try {
      await handler(payload);
    } catch (error) {
      logger.error('Addon backend event handler failed', {
        addonKey,
        event,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }
}

function resolveBackendEntry(packageDir: string): string | null {
  const manifest = readManifestFromDir(packageDir);
  const relative =
    manifest?.backend?.entry ||
    (fs.existsSync(path.join(packageDir, 'backend', 'main.js')) ? 'backend/main.js' : null);
  if (!relative) return null;
  const abs = resolveUnderRoot(packageDir, relative);
  if (!abs || !fs.existsSync(abs) || !fs.statSync(abs).isFile()) return null;
  return abs;
}

function loadBackendScript(addon: BackendLoadableAddon): void {
  const entryAbs = resolveBackendEntry(addon.packageDir);
  if (!entryAbs) return;

  unloadBackendAddon(addon.addonKey);

  const code = fs.readFileSync(entryAbs, 'utf8');
  const api = {
    hostApi: HOST_API_VERSION,
    register: (opts: { id?: string; setup: () => void }) => {
      try {
        if (opts.id && opts.id !== addon.addonKey) {
          logger.warn('Addon backend register id mismatch', {
            expected: addon.addonKey,
            got: opts.id,
          });
        }
        opts.setup();
      } catch (error) {
        logger.error('Addon backend setup failed', {
          addonKey: addon.addonKey,
          error: error instanceof Error ? error.message : String(error),
        });
        throw error;
      }
    },
    onServerEvent: (event: string, handler: ServerHandler) => {
      if (!event || typeof handler !== 'function') {
        throw new Error('onServerEvent requires event name and handler');
      }
      return trackHandler(addon.addonKey, String(event), handler);
    },
    log: {
      info: (message: string, meta?: Record<string, unknown>) =>
        logger.info(`[addon:${addon.addonKey}] ${message}`, meta),
      warn: (message: string, meta?: Record<string, unknown>) =>
        logger.warn(`[addon:${addon.addonKey}] ${message}`, meta),
      error: (message: string, meta?: Record<string, unknown>) =>
        logger.error(`[addon:${addon.addonKey}] ${message}`, meta),
    },
  };

  const sandbox: Record<string, unknown> = {
    MyelinAddonBackend: Object.freeze(api),
    console: {
      log: (...args: unknown[]) => logger.info(`[addon:${addon.addonKey}]`, { args }),
      info: (...args: unknown[]) => logger.info(`[addon:${addon.addonKey}]`, { args }),
      warn: (...args: unknown[]) => logger.warn(`[addon:${addon.addonKey}]`, { args }),
      error: (...args: unknown[]) => logger.error(`[addon:${addon.addonKey}]`, { args }),
    },
  };

  try {
    vm.runInNewContext(code, sandbox, {
      filename: entryAbs,
      timeout: 5000,
      displayErrors: true,
    });
    logger.info('Loaded addon backend script', { addonKey: addon.addonKey, entry: entryAbs });
  } catch (error) {
    unloadBackendAddon(addon.addonKey);
    logger.error('Failed to load addon backend script', {
      addonKey: addon.addonKey,
      error: error instanceof Error ? error.message : String(error),
    });
  }
}

export async function reloadBackendAddons(active: BackendLoadableAddon[]): Promise<void> {
  unloadAllBackendAddons();
  for (const addon of active) {
    try {
      loadBackendScript(addon);
    } catch (error) {
      logger.error('Backend addon load error', {
        addonKey: addon.addonKey,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }
}

/** Optional: watch unpacked addon dirs and debounce a full backend reload callback. */
export function startAddonDevWatcher(onChange: () => Promise<void>): void {
  if (watchStarted || !isAddonsDevModeEnabled()) return;
  watchStarted = true;
  reloadBackendsFn = onChange;

  const schedule = () => {
    if (watchTimer) clearTimeout(watchTimer);
    watchTimer = setTimeout(() => {
      void (async () => {
        try {
          if (reloadBackendsFn) await reloadBackendsFn();
        } catch (error) {
          logger.warn('Addon dev watch reload failed', {
            error: error instanceof Error ? error.message : String(error),
          });
        }
      })();
    }, 400);
  };

  for (const root of getDevAddonScanRoots()) {
    if (!fs.existsSync(root)) continue;
    try {
      fs.watch(root, { recursive: true }, (_event, filename) => {
        if (!filename) return;
        const name = String(filename).replace(/\\/g, '/');
        // Ignore the generated bundle write itself looping (main.js) only when
        // a modular source or schema/manifest changed — still watch main.js for
        // non-modular addons edited by hand.
        if (
          name.endsWith('manifest.json') ||
          name.includes('/tables/') ||
          name.endsWith('.json') ||
          /(^|\/)frontend\/(pages|menus|contributions)\/.+\.js$/.test(name) ||
          /(^|\/)frontend\/main\.js$/.test(name) ||
          /(^|\/)backend\/.+\.js$/.test(name)
        ) {
          schedule();
        }
      });
      logger.info('Addon dev watcher started', { root });
    } catch (error) {
      logger.warn('Addon dev watcher unavailable', {
        root,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }
}
