import { HOST_API_VERSION } from './constants';
import { emitEvent, onEvent } from './eventBus';
export { emitEvent, onEvent };
import {
  contribute,
  registerMenu,
  registerPage,
  type AddonContext,
  type ContributionController,
  type ContributionDef,
  type MenuDef,
  type PageDef,
} from './contributionRegistry';
import {
  addonApi,
  getCurrentAddonKey,
  markAddonLoaded,
  runWithAddonKey,
  unmarkAddonLoaded,
} from './apiClient';
import { unloadAddonRegistrations } from './contributionRegistry';
import { addonUi } from './uiKit';
import { menuHrefAllowed } from './manifestValidate';
import { addonForm } from './formBridge';
import { addonHostActions } from './hostActions';
import { createAddonI18nApi } from './addonI18n';
import { bindBoardEventContext } from './boardEvents';

export type MyelinAddonHost = {
  hostApi: number;
  register: (opts: { id: string; setup: () => void }) => void;
  on: (event: string, handler: (payload: unknown) => void | Promise<void>) => () => void;
  emit: typeof emitEvent;
  contribute: (
    def: Omit<ContributionDef, 'addonKey'> & { addonKey?: string }
  ) => ContributionController;
  registerPage: (def: Omit<PageDef, 'addonKey'> & { addonKey?: string }) => () => void;
  registerMenu: (def: Omit<MenuDef, 'addonKey'> & { addonKey?: string }) => () => void;
  getContext: () => AddonContext;
  api: typeof addonApi;
  ui: typeof addonUi;
  form: typeof addonForm;
  i18n: ReturnType<typeof createAddonI18nApi>;
  navigate: typeof addonHostActions.navigate;
  openTask: typeof addonHostActions.openTask;
  openTicket: typeof addonHostActions.openTicket;
  openProject: typeof addonHostActions.openProject;
};

let contextSnapshot: AddonContext = {};
const erroredAddons = new Set<string>();

export function setAddonHostContext(ctx: AddonContext): void {
  contextSnapshot = { ...contextSnapshot, ...ctx };
}

export function getAddonHostContext(): AddonContext {
  return { ...contextSnapshot };
}

export function markAddonError(addonKey: string): void {
  erroredAddons.add(addonKey);
}

export function clearAddonError(addonKey: string): void {
  erroredAddons.delete(addonKey);
}

export function isAddonErrored(addonKey: string): boolean {
  return erroredAddons.has(addonKey);
}

export function listErroredAddonKeys(): string[] {
  return Array.from(erroredAddons);
}

function bindContributionHandlers(
  def: ContributionDef,
  addonKey: string
): ContributionDef {
  const wrapFn = <A extends unknown[], R>(fn?: (...args: A) => R): ((...args: A) => R) | undefined => {
    if (!fn) return undefined;
    return (...args: A) => runWithAddonKey(addonKey, () => fn(...args));
  };

  return {
    ...def,
    addonKey,
    when: wrapFn(def.when),
    onClick: wrapFn(def.onClick),
    onChange: wrapFn(def.onChange),
    onSubmit: wrapFn(def.onSubmit),
    onItemClick: wrapFn(def.onItemClick),
    onItemMove: wrapFn(def.onItemMove),
    onItemResize: wrapFn(def.onItemResize),
    onToolbarAction: wrapFn(def.onToolbarAction),
    onFilterChange: wrapFn(def.onFilterChange),
    onColumnVisibilityChange: wrapFn(def.onColumnVisibilityChange),
    onRowAction: wrapFn(def.onRowAction),
    onKindChange: wrapFn(def.onKindChange),
    onScaleChange: wrapFn(def.onScaleChange),
    onRangeChange: wrapFn(def.onRangeChange),
    renderToolbar: wrapFn(def.renderToolbar),
    render: wrapFn(def.render),
  };
}

export function createMyelinAddonHost(): MyelinAddonHost {
  bindBoardEventContext(() => getAddonHostContext());

  const i18n = createAddonI18nApi({
    getAddonKey: getCurrentAddonKey,
    getLocale: () => String(getAddonHostContext().locale || 'en'),
  });

  const host: MyelinAddonHost = {
    hostApi: HOST_API_VERSION,
    register: ({ id, setup }) => {
      try {
        runWithAddonKey(id, () => {
          setup();
        });
        markAddonLoaded(id);
        clearAddonError(id);
      } catch (error) {
        unmarkAddonLoaded(id);
        unloadAddonRegistrations(id);
        markAddonError(id);
        console.error(`[MyelinAddon] register failed for ${id}`, error);
        addonUi.toast({ type: 'error', message: `Addon ${id} failed to load` });
      }
    },
    on: (event, handler) => {
      const addonKey = getCurrentAddonKey();
      if (!addonKey) {
        return onEvent(event, handler);
      }
      return onEvent(event, (payload) => runWithAddonKey(addonKey, () => handler(payload)));
    },
    emit: emitEvent,
    contribute: (def) => {
      const addonKey = def.addonKey || getCurrentAddonKey();
      if (!addonKey) throw new Error('contribute() requires an active addon context');
      return contribute(bindContributionHandlers({ ...def, addonKey }, addonKey));
    },
    registerPage: (def) => {
      const addonKey = def.addonKey || getCurrentAddonKey();
      if (!addonKey) throw new Error('registerPage() requires an active addon context');
      const render = def.render;
      return registerPage({
        ...def,
        addonKey,
        render: (el, ctx) => runWithAddonKey(addonKey, () => render(el, ctx)),
      });
    },
    registerMenu: (def) => {
      const addonKey = def.addonKey || getCurrentAddonKey();
      if (!addonKey) throw new Error('registerMenu() requires an active addon context');
      if (!menuHrefAllowed(addonKey, def.href)) {
        throw new Error(`Menu href must stay under /addons/${addonKey}`);
      }
      const when = def.when;
      return registerMenu({
        ...def,
        addonKey,
        when: when ? (ctx) => runWithAddonKey(addonKey, () => when(ctx)) : undefined,
      });
    },
    getContext: () => getAddonHostContext(),
    api: addonApi,
    ui: addonUi,
    form: addonForm,
    i18n,
    navigate: addonHostActions.navigate,
    openTask: addonHostActions.openTask,
    openTicket: addonHostActions.openTicket,
    openProject: addonHostActions.openProject,
  };
  return host;
}

export function installMyelinAddonGlobal(): MyelinAddonHost {
  const host = createMyelinAddonHost();
  if (typeof window !== 'undefined') {
    (window as unknown as { MyelinAddon: MyelinAddonHost }).MyelinAddon = host;
  }
  return host;
}

declare global {
  interface Window {
    MyelinAddon?: MyelinAddonHost;
  }
}
