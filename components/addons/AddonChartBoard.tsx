'use client';

import { useEffect, useMemo, useState, type ReactNode } from 'react';
import type { AddonContext, ContributionDef } from '@/lib/addons/contributionRegistry';
import type { AddonChartData } from '@/lib/addons/boardTypes';
import { emitBoardEvent } from '@/lib/addons/boardEvents';
import { runWithAddonKey } from '@/lib/addons/apiClient';

type Props = { contribution: ContributionDef; ctx: AddonContext };
type ChartKind = 'bar' | 'line' | 'donut';

const COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6'];
const ALL_KINDS: ChartKind[] = ['bar', 'line', 'donut'];

function asKinds(raw: unknown): ChartKind[] {
  if (!Array.isArray(raw) || raw.length === 0) return ALL_KINDS;
  const allowed = new Set(ALL_KINDS);
  const next = raw.filter((k): k is ChartKind => typeof k === 'string' && allowed.has(k as ChartKind));
  return next.length > 0 ? next : ALL_KINDS;
}

export default function AddonChartBoard({ contribution: c, ctx }: Props) {
  const [data, setData] = useState<AddonChartData>(() =>
    c.chart || { labels: [], series: [] }
  );
  const kinds = asKinds(c.chartKinds);
  const showKindPicker = c.showKindPicker !== false && kinds.length > 1;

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

  const kind: ChartKind = (data.kind && kinds.includes(data.kind) ? data.kind : kinds[0]) || 'bar';

  const firePoint = (payload: Record<string, unknown>) => {
    void Promise.resolve(
      runWithAddonKey(c.addonKey, () => {
        c.onItemClick?.(ctx, payload);
        c.onChange?.(ctx, { type: 'click', ...payload });
      })
    ).catch((err) => console.error('[MyelinAddon] chart handler failed', c.id, err));
    emitBoardEvent('chart:pointClick', c.id, payload, ctx);
  };

  const setKind = (next: ChartKind) => {
    if (next === kind) return;
    setData((prev) => ({ ...prev, kind: next }));
    void Promise.resolve(
      runWithAddonKey(c.addonKey, () => {
        c.onKindChange?.(ctx, { kind: next });
        c.onChange?.(ctx, { type: 'kindChange', kind: next });
      })
    ).catch((err) => console.error('[MyelinAddon] chart kind handler failed', c.id, err));
    emitBoardEvent('chart:kindChange', c.id, { kind: next }, ctx);
  };

  const legend = (
    <div className="flex flex-wrap gap-3 text-xs text-gray-600 dark:text-gray-400">
      {(data.series || []).map((s, si) => (
        <span key={s.name} className="inline-flex items-center gap-1.5">
          <span
            className="inline-block w-2.5 h-2.5 rounded-sm"
            style={{ background: s.color || COLORS[si % COLORS.length] }}
          />
          {s.name}
        </span>
      ))}
    </div>
  );

  let body: ReactNode = null;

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
    body = (
      <div className="flex items-center gap-4">
        <div
          className="w-28 h-28 rounded-full shrink-0"
          style={{ background: `conic-gradient(${stops.join(',')})` }}
          aria-hidden
        />
        <ul className="text-sm space-y-1">
          {(data.labels || []).map((label, i) => (
            <li key={label}>
              <button
                type="button"
                className="flex items-center gap-2"
                onClick={() =>
                  firePoint({
                    label,
                    index: i,
                    value: values[i],
                    seriesName: data.series[0]?.name,
                    kind,
                  })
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
  } else if (kind === 'line') {
    const labels = data.labels || [];
    const w = 320;
    const h = 120;
    const padX = 8;
    const padY = 12;
    const plotW = w - padX * 2;
    const plotH = h - padY * 2;
    const n = Math.max(labels.length, 1);
    const xAt = (i: number) => padX + (n <= 1 ? plotW / 2 : (i / (n - 1)) * plotW);
    const yAt = (v: number) => padY + plotH - (Math.max(0, Number(v) || 0) / max) * plotH;

    body = (
      <div className="space-y-2">
        <svg viewBox={`0 0 ${w} ${h}`} className="w-full max-w-md h-32" role="img">
          <line
            x1={padX}
            y1={padY + plotH}
            x2={padX + plotW}
            y2={padY + plotH}
            className="stroke-gray-200 dark:stroke-gray-700"
            strokeWidth={1}
          />
          {(data.series || []).map((s, si) => {
            const color = s.color || COLORS[si % COLORS.length];
            const pts = (s.values || []).map((v, i) => `${xAt(i)},${yAt(v)}`).join(' ');
            return (
              <g key={s.name}>
                <polyline
                  fill="none"
                  stroke={color}
                  strokeWidth={2}
                  strokeLinejoin="round"
                  strokeLinecap="round"
                  points={pts}
                />
                {(s.values || []).map((v, i) => (
                  <circle
                    key={`${s.name}-${i}`}
                    cx={xAt(i)}
                    cy={yAt(v)}
                    r={3.5}
                    fill={color}
                    className="cursor-pointer"
                    onClick={() =>
                      firePoint({
                        label: labels[i],
                        index: i,
                        value: v,
                        seriesName: s.name,
                        kind,
                      })
                    }
                  />
                ))}
              </g>
            );
          })}
        </svg>
        <div className="flex justify-between text-[10px] text-gray-500 dark:text-gray-400 max-w-md px-1">
          {labels.map((label) => (
            <span key={label} className="truncate max-w-[4rem] text-center">
              {label}
            </span>
          ))}
        </div>
        {legend}
      </div>
    );
  } else {
    // bar — vertical columns
    const labels = data.labels || [];
    const series = data.series || [];
    body = (
      <div className="space-y-2">
        <div className="flex items-end gap-3 h-36 max-w-lg">
          {labels.map((label, i) => (
            <div key={label} className="flex-1 min-w-0 flex flex-col items-center gap-1 h-full">
              <div className="flex-1 w-full flex items-end justify-center gap-0.5">
                {series.map((s, si) => {
                  const v = Number(s.values?.[i] || 0);
                  const pct = Math.round((v / max) * 100);
                  return (
                    <button
                      key={s.name}
                      type="button"
                      title={`${s.name}: ${v}`}
                      className="w-full max-w-[1.25rem] rounded-t bg-gray-100 dark:bg-gray-800 overflow-hidden flex items-end"
                      style={{ height: '100%' }}
                      onClick={() =>
                        firePoint({ label, index: i, value: v, seriesName: s.name, kind })
                      }
                    >
                      <span
                        className="block w-full rounded-t"
                        style={{
                          height: `${pct}%`,
                          background: s.color || COLORS[si % COLORS.length],
                          minHeight: v > 0 ? 4 : 0,
                        }}
                      />
                    </button>
                  );
                })}
              </div>
              <span className="text-[10px] text-gray-500 dark:text-gray-400 truncate w-full text-center">
                {label}
              </span>
            </div>
          ))}
        </div>
        {legend}
        {labels.length === 0 && (
          <p className="text-sm text-gray-500 dark:text-gray-400">No chart data</p>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-3" data-addon-chart={c.id} data-chart-kind={kind}>
      {showKindPicker && (
        <div
          className="inline-flex rounded-lg border border-gray-200 dark:border-gray-700 p-0.5 gap-0.5"
          role="group"
          aria-label="Chart type"
        >
          {kinds.map((k) => (
            <button
              key={k}
              type="button"
              className={`px-2.5 py-1 text-xs font-medium rounded-md capitalize transition-colors ${
                k === kind
                  ? 'bg-blue-600 text-white'
                  : 'text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800'
              }`}
              onClick={() => setKind(k)}
            >
              {k}
            </button>
          ))}
        </div>
      )}
      {body}
    </div>
  );
}
