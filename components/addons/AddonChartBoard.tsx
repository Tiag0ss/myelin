'use client';

import { useEffect, useMemo, useState } from 'react';
import type { AddonContext, ContributionDef } from '@/lib/addons/contributionRegistry';
import type { AddonChartData } from '@/lib/addons/boardTypes';
import { emitBoardEvent } from '@/lib/addons/boardEvents';
import { runWithAddonKey } from '@/lib/addons/apiClient';

type Props = { contribution: ContributionDef; ctx: AddonContext };

const COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6'];

export default function AddonChartBoard({ contribution: c, ctx }: Props) {
  const [data, setData] = useState<AddonChartData>(() =>
    c.chart || { labels: [], series: [] }
  );

  useEffect(() => {
    setData(c.chart || { labels: [], series: [] });
  }, [c.chart]);

  const max = useMemo(() => {
    let m = 1;
    for (const s of data.series || []) {
      for (const v of s.values || []) m = Math.max(m, Number(v) || 0);
    }
    return m;
  }, [data]);

  const fire = (payload: Record<string, unknown>) => {
    void Promise.resolve(
      runWithAddonKey(c.addonKey, () => {
        c.onItemClick?.(ctx, payload);
        c.onChange?.(ctx, { type: 'click', ...payload });
      })
    ).catch((err) => console.error('[MyelinAddon] chart handler failed', c.id, err));
    emitBoardEvent('chart:pointClick', c.id, payload, ctx);
  };

  const kind = data.kind || 'bar';

  if (kind === 'donut') {
    const values = data.series[0]?.values || [];
    const total = values.reduce((a, b) => a + (Number(b) || 0), 0) || 1;
    let acc = 0;
    const stops = values.map((v, i) => {
      const start = (acc / total) * 100;
      acc += Number(v) || 0;
      const end = (acc / total) * 100;
      return `${COLORS[i % COLORS.length]} ${start}% ${end}%`;
    });
    return (
      <div className="flex items-center gap-4" data-addon-chart={c.id}>
        <div
          className="w-28 h-28 rounded-full"
          style={{ background: `conic-gradient(${stops.join(',')})` }}
        />
        <ul className="text-sm space-y-1">
          {(data.labels || []).map((label, i) => (
            <li key={label}>
              <button
                type="button"
                className="flex items-center gap-2"
                onClick={() =>
                  fire({ label, index: i, value: values[i], seriesName: data.series[0]?.name })
                }
              >
                <span
                  className="inline-block w-2.5 h-2.5 rounded-sm"
                  style={{ background: COLORS[i % COLORS.length] }}
                />
                {label}: {values[i] ?? 0}
              </button>
            </li>
          ))}
        </ul>
      </div>
    );
  }

  return (
    <div className="space-y-2" data-addon-chart={c.id}>
      {(data.labels || []).map((label, i) => (
        <div key={label} className="flex items-center gap-2">
          <div className="w-24 truncate text-xs text-gray-600 dark:text-gray-400">{label}</div>
          <div className="flex-1 space-y-1">
            {(data.series || []).map((s, si) => {
              const v = Number(s.values?.[i] || 0);
              const pct = Math.round((v / max) * 100);
              return (
                <button
                  key={s.name}
                  type="button"
                  className="block w-full h-4 rounded bg-gray-100 dark:bg-gray-800 overflow-hidden text-left"
                  title={`${s.name}: ${v}`}
                  onClick={() => fire({ label, index: i, value: v, seriesName: s.name })}
                >
                  <span
                    className="block h-full"
                    style={{
                      width: `${pct}%`,
                      background: s.color || COLORS[si % COLORS.length],
                    }}
                  />
                </button>
              );
            })}
          </div>
        </div>
      ))}
      {(data.labels || []).length === 0 && (
        <p className="text-sm text-gray-500 dark:text-gray-400">No chart data</p>
      )}
    </div>
  );
}
