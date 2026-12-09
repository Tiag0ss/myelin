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
import {
  badgeVariantClass,
  buttonVariantClass,
  renderSimpleMarkdown,
} from '@/lib/addons/simpleMarkdown';
import AddonKanbanBoard from '@/components/addons/AddonKanbanBoard';
import AddonGanttBoard from '@/components/addons/AddonGanttBoard';
import AddonTableBoard from '@/components/addons/AddonTableBoard';
import AddonEmptyState from '@/components/addons/AddonEmptyState';
import AddonMetricBoard from '@/components/addons/AddonMetricBoard';
import AddonTreeBoard from '@/components/addons/AddonTreeBoard';
import AddonTimelineBoard from '@/components/addons/AddonTimelineBoard';
import AddonListBoard from '@/components/addons/AddonListBoard';
import AddonChartBoard from '@/components/addons/AddonChartBoard';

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
  /**
   * When true with `activeTabId`, render only the matching `type: 'tab'` body
   * (skip panels/actions in the same region — use when a parent host already mounts them).
   */
  activeTabOnly?: boolean;
};

const fieldInputClass =
  'w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 text-sm';
const fieldLabelClass = 'block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1';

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

function FieldLabel({ label }: { label?: string }) {
  if (!label) return null;
  return <label className={fieldLabelClass}>{label}</label>;
}

function runChange(c: ContributionDef, ctx: AddonContext, value: unknown) {
  setAddonFieldValue(c.id, value);
  void Promise.resolve(runWithAddonKey(c.addonKey, () => c.onChange?.(ctx, value))).catch((err) =>
    console.error('[MyelinAddon] onChange failed', c.id, err)
  );
}

function runClick(c: ContributionDef, ctx: AddonContext, value?: unknown) {
  void Promise.resolve(runWithAddonKey(c.addonKey, () => c.onClick?.(ctx, value))).catch((err) =>
    console.error('[MyelinAddon] onClick failed', c.id, err)
  );
}

export default function AddonContributionHost({
  target,
  region,
  regions,
  context,
  className,
  activeTabId,
  activeTabOnly = false,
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
        // When a host sets activeTabId, only the matching type:tab body renders
        // (top-level PageTabs use region "tabs"; nested hosts may use tab.*).
        if (!activeTabId) return true;
        if (c.type === 'tab') return (c.tabId || c.id) === activeTabId;
        // Nested tab bodies (StatusesTab) already mount panels via AddonTabBodyHosts.
        return !activeTabOnly;
      })
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || a.id.localeCompare(b.id));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target, regionKey, ctx, activeTabId, activeTabOnly, bump]);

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
              className={buttonVariantClass(c.variant)}
              onClick={() => runClick(c, ctx)}
            >
              {c.label || c.id}
            </button>
          );
        }

        if (c.type === 'link') {
          const href = c.href || '#';
          return (
            <a
              key={c.id}
              href={href}
              className="text-sm text-blue-600 dark:text-blue-400 hover:underline"
              onClick={(e) => {
                if (c.onClick) {
                  e.preventDefault();
                  runClick(c, ctx, href);
                }
              }}
            >
              {c.label || href}
            </a>
          );
        }

        if (c.type === 'help') {
          return (
            <p key={c.id} className="text-sm text-gray-500 dark:text-gray-400">
              {c.content || c.label || ''}
            </p>
          );
        }

        if (c.type === 'heading') {
          return (
            <h3
              key={c.id}
              className="text-sm font-semibold text-gray-900 dark:text-gray-100"
            >
              {c.content || c.label || c.id}
            </h3>
          );
        }

        if (c.type === 'divider') {
          return (
            <hr
              key={c.id}
              className="border-0 border-t border-gray-200 dark:border-gray-700 my-1"
              aria-hidden
            />
          );
        }

        if (c.type === 'badge') {
          return (
            <span key={c.id} className={badgeVariantClass(c.variant)}>
              {c.content || c.label || c.id}
            </span>
          );
        }

        if (c.type === 'markdown') {
          return (
            <div
              key={c.id}
              className="text-sm text-gray-700 dark:text-gray-300 prose-sm"
              dangerouslySetInnerHTML={{
                __html: renderSimpleMarkdown(c.content || c.label || ''),
              }}
            />
          );
        }

        if (c.type === 'text' || c.type === 'textarea' || c.type === 'number') {
          const shared = {
            className: fieldInputClass + (c.type === 'textarea' ? ' min-h-[80px]' : ''),
            placeholder: c.placeholder,
            defaultValue: String(getAddonFieldValues()[c.id] ?? c.content ?? ''),
            min: c.min as number | string | undefined,
            max: c.max as number | string | undefined,
            step: c.step as number | string | undefined,
            onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
              const raw = e.target.value;
              const value = c.type === 'number' ? (raw === '' ? null : Number(raw)) : raw;
              runChange(c, ctx, value);
            },
          };
          return (
            <div key={c.id}>
              <FieldLabel label={c.label} />
              {c.type === 'textarea' ? (
                <textarea {...shared} />
              ) : (
                <input type={c.type === 'number' ? 'number' : 'text'} {...shared} />
              )}
            </div>
          );
        }

        if (c.type === 'date' || c.type === 'datetime') {
          return (
            <div key={c.id}>
              <FieldLabel label={c.label} />
              <input
                type={c.type === 'datetime' ? 'datetime-local' : 'date'}
                className={fieldInputClass}
                defaultValue={String(getAddonFieldValues()[c.id] ?? c.content ?? '')}
                min={c.min != null ? String(c.min) : undefined}
                max={c.max != null ? String(c.max) : undefined}
                onChange={(e) => runChange(c, ctx, e.target.value)}
              />
            </div>
          );
        }

        if (c.type === 'select') {
          return (
            <div key={c.id}>
              <FieldLabel label={c.label} />
              <select
                className={fieldInputClass}
                defaultValue={String(getAddonFieldValues()[c.id] ?? '')}
                onChange={(e) => runChange(c, ctx, e.target.value)}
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

        if (c.type === 'multiselect') {
          const stored = getAddonFieldValues()[c.id];
          const selected = Array.isArray(stored)
            ? stored.map(String)
            : typeof stored === 'string' && stored
              ? stored.split(',')
              : [];
          return (
            <div key={c.id}>
              <FieldLabel label={c.label} />
              <select
                multiple
                className={fieldInputClass + ' min-h-[88px]'}
                defaultValue={selected}
                onChange={(e) => {
                  const values = Array.from(e.target.selectedOptions).map((o) => o.value);
                  runChange(c, ctx, values);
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

        if (c.type === 'radio') {
          const current = String(getAddonFieldValues()[c.id] ?? c.content ?? '');
          return (
            <fieldset key={c.id} className="space-y-1.5">
              {c.label && (
                <legend className={fieldLabelClass}>{c.label}</legend>
              )}
              {(c.options || []).map((o) => (
                <label
                  key={o.value}
                  className="flex items-center gap-2 text-sm text-gray-700 dark:text-gray-300"
                >
                  <input
                    type="radio"
                    name={c.id}
                    value={o.value}
                    defaultChecked={current === o.value}
                    onChange={() => runChange(c, ctx, o.value)}
                  />
                  {o.label}
                </label>
              ))}
            </fieldset>
          );
        }

        if (c.type === 'checkbox') {
          return (
            <label
              key={c.id}
              className="flex items-center gap-2 text-sm text-gray-700 dark:text-gray-300"
            >
              <input
                type="checkbox"
                defaultChecked={!!getAddonFieldValues()[c.id]}
                onChange={(e) => runChange(c, ctx, e.target.checked)}
              />
              {c.label || c.id}
            </label>
          );
        }

        if (c.type === 'file') {
          return (
            <div key={c.id}>
              <FieldLabel label={c.label} />
              <input
                type="file"
                accept={c.accept}
                multiple={!!c.multiple}
                className="block w-full text-sm text-gray-700 dark:text-gray-300 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-blue-600 file:text-white file:text-sm"
                onChange={(e) => {
                  const files = e.target.files ? Array.from(e.target.files) : [];
                  const value = c.multiple ? files : files[0] || null;
                  runChange(c, ctx, value);
                }}
              />
            </div>
          );
        }

        if (c.type === 'json') {
          const stored = getAddonFieldValues()[c.id];
          const initial =
            typeof stored === 'string'
              ? stored
              : stored != null
                ? JSON.stringify(stored, null, 2)
                : c.content || '{\n  \n}';
          return (
            <div key={c.id}>
              <FieldLabel label={c.label} />
              <textarea
                className={fieldInputClass + ' min-h-[120px] font-mono text-xs'}
                placeholder={c.placeholder || '{ }'}
                defaultValue={initial}
                onChange={(e) => {
                  const raw = e.target.value;
                  try {
                    const parsed = JSON.parse(raw);
                    runChange(c, ctx, parsed);
                  } catch {
                    setAddonFieldValue(c.id, raw);
                  }
                }}
              />
            </div>
          );
        }

        if (c.type === 'kanban') {
          return <AddonKanbanBoard key={c.id} contribution={c} ctx={ctx} />;
        }
        if (c.type === 'gantt') {
          return <AddonGanttBoard key={c.id} contribution={c} ctx={ctx} />;
        }
        if (c.type === 'table') {
          return <AddonTableBoard key={c.id} contribution={c} ctx={ctx} />;
        }
        if (c.type === 'list') {
          return <AddonListBoard key={c.id} contribution={c} ctx={ctx} />;
        }
        if (c.type === 'chart') {
          return <AddonChartBoard key={c.id} contribution={c} ctx={ctx} />;
        }
        if (c.type === 'emptyState') {
          return <AddonEmptyState key={c.id} contribution={c} ctx={ctx} />;
        }
        if (c.type === 'metric') {
          return <AddonMetricBoard key={c.id} contribution={c} ctx={ctx} />;
        }
        if (c.type === 'tree') {
          return <AddonTreeBoard key={c.id} contribution={c} ctx={ctx} />;
        }
        if (c.type === 'timeline') {
          return <AddonTimelineBoard key={c.id} contribution={c} ctx={ctx} />;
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
