'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  getAddonFieldValues,
  listContributions,
  subscribeRegistryAndCatchUp,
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
import { renderSimpleMarkdown } from '@/lib/addons/simpleMarkdown';
import AddonContributionField from '@/components/addons/AddonContributionField';
import { AddonTsuiContribution } from '@/components/addons/AddonTsuiTree';
import { AddonUiBadge, AddonUiButton } from '@/components/addons/AddonUiButton';
import { Divider, Link } from '@tiag0ss/tsui';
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

  useEffect(() => subscribeRegistryAndCatchUp(() => bump((n) => n + 1)), []);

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
            <AddonUiButton
              key={c.id}
              label={c.label || c.id}
              variant={c.variant}
              onClick={() => runClick(c, ctx)}
            />
          );
        }

        if (c.type === 'link') {
          const href = c.href || '#';
          return (
            <Link
              key={c.id}
              href={href}
              onClick={(e) => {
                if (c.onClick) {
                  e.preventDefault();
                  runClick(c, ctx, href);
                }
              }}
            >
              {c.label || href}
            </Link>
          );
        }

        if (c.type === 'help') {
          return (
            <p key={c.id} className="text-sm text-[var(--pm-muted)]">
              {c.content || c.label || ''}
            </p>
          );
        }

        if (c.type === 'heading') {
          return (
            <h3 key={c.id} className="text-sm font-semibold text-[var(--pm-text)]">
              {c.content || c.label || c.id}
            </h3>
          );
        }

        if (c.type === 'divider') {
          return <Divider key={c.id} />;
        }

        if (c.type === 'badge') {
          return (
            <AddonUiBadge
              key={c.id}
              label={c.content || c.label || c.id}
              variant={c.variant}
            />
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

        if (
          c.type === 'text' ||
          c.type === 'textarea' ||
          c.type === 'number' ||
          c.type === 'date' ||
          c.type === 'datetime' ||
          c.type === 'select' ||
          c.type === 'multiselect' ||
          c.type === 'radio' ||
          c.type === 'checkbox' ||
          c.type === 'file' ||
          c.type === 'json'
        ) {
          return <AddonContributionField key={c.id} contribution={c} ctx={ctx} />;
        }

        if (c.type === 'tsui') {
          return (
            <AddonTsuiContribution
              key={c.id}
              component={c.component}
              props={c.props}
              children={c.children}
              content={c.content}
            />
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
  useEffect(() => subscribeRegistryAndCatchUp(() => bump((n) => n + 1)), []);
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
  useEffect(() => subscribeRegistryAndCatchUp(() => bump((n) => n + 1)), []);
  const ctx = { ...getAddonHostContext(), ...(context || {}) };
  const regionList = Array.isArray(regions) ? regions : [regions];
  return regionList.flatMap((r) => listContributions(target, r).filter((c) => isVisible(c, ctx)));
}
