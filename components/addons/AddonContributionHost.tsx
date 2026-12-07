'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  getAddonFieldValues,
  listContributions,
  setAddonFieldValue,
  subscribeRegistry,
  type AddonContext,
  type ContributionDef,
} from '@/lib/addons/contributionRegistry';
import { getAddonHostContext } from '@/lib/addons/host';
import {
  registerHostMount,
  setFocusedHostMount,
  unregisterHostMount,
} from '@/lib/addons/hostFocus';
import { runWithAddonKey } from '@/lib/addons/apiClient';

type Props = {
  target: string;
  /** Single placement slot. Prefer `regions` when mounting aliases together. */
  region?: string;
  /** One or more placement slots (merged, deduped by contribution id, sorted by order). */
  regions?: string[];
  context?: AddonContext;
  className?: string;
  /** When set, only render tab panels whose tabId/id matches. */
  activeTabId?: string;
};

function isVisible(c: ContributionDef, ctx: AddonContext): boolean {
  if (!c.when) return true;
  try {
    return !!runWithAddonKey(c.addonKey, () => c.when!(ctx));
  } catch {
    return false;
  }
}

function resolveRegionList(region?: string, regions?: string[]): string[] {
  if (regions && regions.length > 0) return regions;
  if (region) return [region];
  return [];
}

export default function AddonContributionHost({
  target,
  region,
  regions,
  context,
  className,
  activeTabId,
}: Props) {
  const [, bump] = useState(0);
  const panelRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const mountIdRef = useRef(
    `host-${target}-${Math.random().toString(36).slice(2, 10)}`
  );
  const regionList = resolveRegionList(region, regions);
  const regionKey = regionList.join('|');

  useEffect(() => subscribeRegistry(() => bump((n) => n + 1)), []);

  useEffect(() => {
    const mountId = mountIdRef.current;
    registerHostMount({
      mountId,
      target,
      regions: resolveRegionList(region, regions),
      activeTabId,
    });
    return () => unregisterHostMount(mountId);
  }, [target, region, regions, regionKey, activeTabId]);

  const ctx: AddonContext = useMemo(
    () => ({
      ...getAddonHostContext(),
      ...(context || {}),
      addonFieldValues: getAddonFieldValues(),
    }),
    [context, bump]
  );

  const items = useMemo(() => {
    const byId = new Map<string, ContributionDef>();
    for (const r of regionList) {
      for (const c of listContributions(target, r)) {
        if (!byId.has(c.id)) byId.set(c.id, c);
      }
    }
    return Array.from(byId.values())
      .filter((c) => isVisible(c, ctx))
      .filter((c) => {
        if (!regionList.includes('tabs') || c.type !== 'tab') return true;
        if (!activeTabId) return true;
        return (c.tabId || c.id) === activeTabId;
      })
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || a.id.localeCompare(b.id));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target, regionKey, ctx, activeTabId, bump]);

  useEffect(() => {
    const cleanups: Array<() => void> = [];
    for (const c of items) {
      if ((c.type !== 'panel' && c.type !== 'tab') || !c.render) continue;
      const el = panelRefs.current.get(c.id);
      if (!el) continue;
      el.innerHTML = '';
      try {
        const maybeCleanup = runWithAddonKey(c.addonKey, () => c.render!(el, ctx));
        if (typeof maybeCleanup === 'function') cleanups.push(maybeCleanup);
      } catch (error) {
        console.error('[MyelinAddon] panel render failed', c.id, error);
      }
    }
    return () => {
      for (const fn of cleanups) {
        try {
          fn();
        } catch {
          // ignore
        }
      }
    };
  }, [items, ctx]);

  if (items.length === 0) return null;

  return (
    <div
      className={className || 'space-y-3'}
      data-addon-host={target}
      data-addon-regions={regionKey}
      onPointerDownCapture={() => setFocusedHostMount(mountIdRef.current)}
    >
      {items.map((c) => {
        if (c.type === 'button') {
          return (
            <button
              key={c.id}
              type="button"
              className="inline-flex items-center h-10 px-4 rounded-lg text-sm font-medium bg-blue-600 hover:bg-blue-700 text-white"
              onClick={() => {
                void Promise.resolve(runWithAddonKey(c.addonKey, () => c.onClick?.(ctx))).catch((err) =>
                  console.error('[MyelinAddon] onClick failed', c.id, err)
                );
              }}
            >
              {c.label || c.id}
            </button>
          );
        }
        if (c.type === 'text' || c.type === 'textarea') {
          const shared = {
            className:
              'w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 text-sm',
            placeholder: c.placeholder,
            defaultValue: String(getAddonFieldValues()[c.id] ?? ''),
            onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
              setAddonFieldValue(c.id, e.target.value);
              void Promise.resolve(c.onChange?.(ctx, e.target.value)).catch((err) =>
                console.error('[MyelinAddon] onChange failed', c.id, err)
              );
            },
          };
          return (
            <div key={c.id}>
              {c.label && (
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                  {c.label}
                </label>
              )}
              {c.type === 'textarea' ? (
                <textarea {...shared} className={shared.className + ' min-h-[80px]'} />
              ) : (
                <input type="text" {...shared} />
              )}
            </div>
          );
        }
        if (c.type === 'select') {
          return (
            <div key={c.id}>
              {c.label && (
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                  {c.label}
                </label>
              )}
              <select
                className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 text-sm"
                defaultValue={String(getAddonFieldValues()[c.id] ?? '')}
                onChange={(e) => {
                  setAddonFieldValue(c.id, e.target.value);
                  void Promise.resolve(c.onChange?.(ctx, e.target.value)).catch((err) =>
                    console.error('[MyelinAddon] onChange failed', c.id, err)
                  );
                }}
              >
                {(c.options || []).map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </div>
          );
        }
        if (c.type === 'checkbox') {
          return (
            <label key={c.id} className="flex items-center gap-2 text-sm text-gray-700 dark:text-gray-300">
              <input
                type="checkbox"
                defaultChecked={!!getAddonFieldValues()[c.id]}
                onChange={(e) => {
                  setAddonFieldValue(c.id, e.target.checked);
                  void Promise.resolve(c.onChange?.(ctx, e.target.checked)).catch((err) =>
                    console.error('[MyelinAddon] onChange failed', c.id, err)
                  );
                }}
              />
              {c.label || c.id}
            </label>
          );
        }
        if (c.type === 'panel' || c.type === 'tab') {
          return (
            <div
              key={c.id}
              ref={(el) => {
                if (el) panelRefs.current.set(c.id, el);
                else panelRefs.current.delete(c.id);
              }}
            />
          );
        }
        return null;
      })}
    </div>
  );
}

export function useAddonTabContributions(target: string, context?: AddonContext) {
  const [, bump] = useState(0);
  useEffect(() => subscribeRegistry(() => bump((n) => n + 1)), []);
  const ctx = { ...getAddonHostContext(), ...(context || {}) };
  return listContributions(target, 'tabs').filter((c) => c.type === 'tab' && isVisible(c, ctx));
}

/** Visible contributions for one or more regions (for conditional host chrome). */
export function useAddonContributions(
  target: string,
  regions: string | string[],
  context?: AddonContext
) {
  const [, bump] = useState(0);
  useEffect(() => subscribeRegistry(() => bump((n) => n + 1)), []);
  const ctx = { ...getAddonHostContext(), ...(context || {}) };
  const regionList = Array.isArray(regions) ? regions : [regions];
  return regionList.flatMap((r) => listContributions(target, r).filter((c) => isVisible(c, ctx)));
}
