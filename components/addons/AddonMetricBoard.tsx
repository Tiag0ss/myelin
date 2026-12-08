'use client';

import { useEffect, useState } from 'react';
import type { AddonContext, ContributionDef } from '@/lib/addons/contributionRegistry';
import type { AddonMetricItem } from '@/lib/addons/boardTypes';
import { emitBoardEvent } from '@/lib/addons/boardEvents';
import { runWithAddonKey } from '@/lib/addons/apiClient';

type Props = { contribution: ContributionDef; ctx: AddonContext };

function asMetrics(raw: unknown): AddonMetricItem[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((m) => m && typeof m === 'object' && (m as AddonMetricItem).id && (m as AddonMetricItem).label != null)
    .map((m) => {
      const item = m as AddonMetricItem & { title?: string; value?: unknown };
      return {
        id: String(item.id),
        label: String(item.label ?? item.title ?? item.id),
        value: item.value as string | number,
        hint: item.hint,
        trend: item.trend,
        color: item.color,
        meta: item.meta,
      };
    });
}

function trendGlyph(trend?: AddonMetricItem['trend']): string {
  if (trend === 'up') return '↑';
  if (trend === 'down') return '↓';
  if (trend === 'flat') return '→';
  return '';
}

export default function AddonMetricBoard({ contribution: c, ctx }: Props) {
  const [metrics, setMetrics] = useState<AddonMetricItem[]>(() => asMetrics(c.items));

  useEffect(() => {
    setMetrics(asMetrics(c.items));
  }, [c.items]);

  const fire = (metric: AddonMetricItem) => {
    const payload = { metricId: metric.id, itemId: metric.id, metric };
    void Promise.resolve(
      runWithAddonKey(c.addonKey, () => {
        c.onItemClick?.(ctx, payload);
        c.onClick?.(ctx, payload);
        c.onChange?.(ctx, { type: 'metric:click', ...payload });
      })
    ).catch((err) => console.error('[MyelinAddon] metric handler failed', c.id, err));
    emitBoardEvent('metric:click', c.id, payload, ctx);
  };

  if (metrics.length === 0) {
    return (
      <p className="text-sm text-gray-500 dark:text-gray-400" data-addon-metric={c.id}>
        No metrics
      </p>
    );
  }

  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4" data-addon-metric={c.id}>
      {metrics.map((m) => (
        <button
          key={m.id}
          type="button"
          className="text-left rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800/60 px-4 py-3 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors"
          style={m.color ? { borderTopWidth: 3, borderTopColor: m.color } : undefined}
          onClick={() => fire(m)}
        >
          <div className="text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400">
            {m.label}
          </div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-2xl font-semibold text-gray-900 dark:text-gray-100 tabular-nums">
              {m.value}
            </span>
            {m.trend ? (
              <span
                className={`text-sm font-medium ${
                  m.trend === 'up'
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : m.trend === 'down'
                      ? 'text-red-600 dark:text-red-400'
                      : 'text-gray-500'
                }`}
                aria-label={`trend ${m.trend}`}
              >
                {trendGlyph(m.trend)}
              </span>
            ) : null}
          </div>
          {m.hint ? (
            <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">{m.hint}</p>
          ) : null}
        </button>
      ))}
    </div>
  );
}
