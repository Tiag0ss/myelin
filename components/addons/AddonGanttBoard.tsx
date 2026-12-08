'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import type { AddonContext, ContributionDef } from '@/lib/addons/contributionRegistry';
import {
  addDaysIso,
  daysBetween,
  parseIsoDateOnly,
  resizeGanttItem,
  type AddonGanttItem,
} from '@/lib/addons/boardTypes';
import {
  ADDON_GANTT_LABEL_WIDTH_PX,
  addonGanttBarOffset,
  addonGanttCustomDayCount,
  addonGanttDayWidthPx,
  addonGanttNavStepDays,
  addonGanttVisibleDays,
  buildAddonGanttDayColumns,
  clipAddonGanttBar,
  flattenAddonGanttTree,
  formatAddonGanttRangeLabel,
  groupAddonGanttItems,
  groupAddonGanttMonths,
  initialExpandedIds,
  normalizeAddonGanttScale,
  resolveAddonGanttRange,
  shiftAddonGanttRange,
  todayIsoLocal,
  type AddonGanttScale,
  type AddonGanttScaleOption,
} from '@/lib/addons/addonGanttLayout';
import { emitBoardEvent } from '@/lib/addons/boardEvents';
import { runWithAddonKey } from '@/lib/addons/apiClient';
import { buttonVariantClass } from '@/lib/addons/simpleMarkdown';

type Props = {
  contribution: ContributionDef;
  ctx: AddonContext;
};

function asItems(raw: unknown): AddonGanttItem[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((i) => i && typeof i === 'object' && (i as AddonGanttItem).id) as AddonGanttItem[];
}

const DEFAULT_BAR = '#3b82f6';
const DEFAULT_ACCENT = '#1d4ed8';
const SCALE_LABEL: Record<AddonGanttScale, string> = {
  day: 'Day',
  week: 'Week',
  month: 'Month',
  custom: 'Custom dates',
};

const selectClass =
  'rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 text-xs px-2 py-1.5';
const dateInputClass =
  'rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 text-xs px-2 py-1';

export default function AddonGanttBoard({ contribution: c, ctx }: Props) {
  const [items, setItems] = useState(() => asItems(c.items));
  const [drag, setDrag] = useState<null | {
    id: string;
    mode: 'move' | 'resize-start' | 'resize-end';
    originX: number;
    start: string;
    end: string;
  }>(null);
  const [maximized, setMaximized] = useState(false);
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() =>
    initialExpandedIds(asItems(c.items))
  );
  const toolbarSlotRef = useRef<HTMLDivElement | null>(null);
  const todayIso = todayIsoLocal();

  const allowedScales = useMemo<AddonGanttScaleOption[]>(
    () =>
      c.scales && c.scales.length
        ? c.scales
        : (['day', 'week', 'month', 'custom'] as AddonGanttScaleOption[]),
    [c.scales]
  );

  const [scale, setScale] = useState<AddonGanttScale>(() =>
    normalizeAddonGanttScale(c.scale, allowedScales)
  );

  const seeded = useMemo(() => {
    const mode = normalizeAddonGanttScale(c.scale, c.scales);
    if (mode === 'custom' && c.rangeStart && c.rangeEnd) {
      return {
        start: c.rangeStart,
        end: c.rangeEnd,
        days: addonGanttCustomDayCount(c.rangeStart, c.rangeEnd),
      };
    }
    const r = resolveAddonGanttRange(asItems(c.items), mode === 'custom' ? 'week' : mode, todayIsoLocal());
    return {
      start: c.rangeStart || r.start,
      end: addDaysIso(c.rangeStart || r.start, r.days - 1),
      days: r.days,
    };
    // seed once from contribution defaults
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [rangeStart, setRangeStart] = useState(seeded.start);
  const [customFrom, setCustomFrom] = useState(seeded.start);
  const [customTo, setCustomTo] = useState(seeded.end);

  useEffect(() => {
    const nextItems = asItems(c.items);
    setItems(nextItems);
    setExpandedIds(initialExpandedIds(nextItems));
  }, [c.items]);

  useEffect(() => {
    const next = normalizeAddonGanttScale(c.scale, allowedScales);
    setScale(next);
  }, [c.scale, allowedScales]);

  const visibleDays =
    scale === 'custom'
      ? addonGanttCustomDayCount(customFrom, customTo)
      : addonGanttVisibleDays(scale);
  const effectiveStart = scale === 'custom' ? customFrom : rangeStart;
  const dayWidth = addonGanttDayWidthPx(scale, visibleDays);
  const showToolbar = c.showToolbar !== false;

  const columns = useMemo(
    () => buildAddonGanttDayColumns(effectiveStart, visibleDays, todayIso),
    [effectiveStart, visibleDays, todayIso]
  );
  const monthGroups = useMemo(() => groupAddonGanttMonths(columns), [columns]);
  const hasParentLinks = useMemo(
    () => items.some((i) => i.parentId != null && String(i.parentId)),
    [items]
  );
  const flatRows = useMemo(
    () => (hasParentLinks ? flattenAddonGanttTree(items, expandedIds) : null),
    [hasParentLinks, items, expandedIds]
  );
  const grouped = useMemo(
    () => (hasParentLinks ? null : groupAddonGanttItems(items)),
    [hasParentLinks, items]
  );

  const timelineWidth = columns.length * dayWidth;
  const totalWidth = ADDON_GANTT_LABEL_WIDTH_PX + timelineWidth;
  const todayIndex = columns.findIndex((col) => col.isToday);
  const rangeLabel = formatAddonGanttRangeLabel(effectiveStart, visibleDays);

  const fire = (
    kind: 'click' | 'move' | 'resize' | 'scale' | 'range' | 'toolbar',
    payload: Record<string, unknown>
  ) => {
    void Promise.resolve(
      runWithAddonKey(c.addonKey, () => {
        if (kind === 'click') c.onItemClick?.(ctx, payload);
        if (kind === 'move') c.onItemMove?.(ctx, payload);
        if (kind === 'resize') c.onItemResize?.(ctx, payload);
        if (kind === 'scale') c.onScaleChange?.(ctx, payload as { scale: AddonGanttScale });
        if (kind === 'range') {
          c.onRangeChange?.(
            ctx,
            payload as {
              start: string;
              end: string;
              days: number;
              scale: AddonGanttScale;
            }
          );
        }
        if (kind === 'toolbar') {
          c.onToolbarAction?.(ctx, payload as { actionId: string });
        }
        c.onChange?.(ctx, { type: kind, ...payload });
      })
    ).catch((err) => console.error('[MyelinAddon] gantt handler failed', c.id, err));

    const event =
      kind === 'click'
        ? 'gantt:itemClick'
        : kind === 'move'
          ? 'gantt:itemMove'
          : kind === 'resize'
            ? 'gantt:itemResize'
            : kind === 'scale'
              ? 'gantt:scaleChange'
              : kind === 'range'
                ? 'gantt:rangeChange'
                : 'gantt:toolbarAction';
    emitBoardEvent(event, c.id, payload, ctx);
  };

  const emitRange = (start: string, days: number, nextScale: AddonGanttScale = scale) => {
    fire('range', {
      start,
      end: addDaysIso(start, days - 1),
      days,
      scale: nextScale,
    });
  };

  const applyPresetRange = (nextStart: string, nextScale: AddonGanttScale = scale) => {
    const days =
      nextScale === 'custom'
        ? addonGanttCustomDayCount(customFrom, customTo)
        : addonGanttVisibleDays(nextScale);
    setRangeStart(nextStart);
    if (nextScale === 'custom') {
      const end = addDaysIso(nextStart, days - 1);
      setCustomFrom(nextStart);
      setCustomTo(end);
    }
    emitRange(nextStart, days, nextScale);
  };

  const changeScale = (next: AddonGanttScale) => {
    if (next === scale) return;
    if (next === 'custom') {
      const days = addonGanttVisibleDays(scale === 'custom' ? 'week' : scale);
      const end = addDaysIso(rangeStart, days - 1);
      setCustomFrom(rangeStart);
      setCustomTo(end);
      setScale(next);
      fire('scale', { scale: next });
      emitRange(rangeStart, days, next);
      return;
    }
    setScale(next);
    fire('scale', { scale: next });
    emitRange(rangeStart, addonGanttVisibleDays(next), next);
  };

  const applyCustomDates = (from: string, to: string) => {
    let start = from;
    let end = to;
    if (parseIsoDateOnly(end) < parseIsoDateOnly(start)) {
      end = start;
    }
    setCustomFrom(start);
    setCustomTo(end);
    setRangeStart(start);
    const days = addonGanttCustomDayCount(start, end);
    emitRange(start, days, 'custom');
  };

  const navigate = (dir: -1 | 1) => {
    const step = addonGanttNavStepDays(scale, visibleDays) * dir;
    if (scale === 'custom') {
      const nextStart = addDaysIso(customFrom, step);
      const nextEnd = addDaysIso(customTo, step);
      applyCustomDates(nextStart, nextEnd);
      return;
    }
    const next = shiftAddonGanttRange(rangeStart, visibleDays, step);
    applyPresetRange(next.start);
  };

  const goToday = () => {
    if (scale === 'custom') {
      const days = visibleDays;
      const start = addDaysIso(todayIso, -Math.min(3, Math.floor(days / 4)));
      applyCustomDates(start, addDaysIso(start, days - 1));
      return;
    }
    const back = scale === 'month' ? 14 : scale === 'day' ? 3 : 7;
    applyPresetRange(addDaysIso(todayIso, -back));
  };

  useEffect(() => {
    const el = toolbarSlotRef.current;
    if (!el || !c.renderToolbar) return;
    el.innerHTML = '';
    let cleanup: void | (() => void);
    try {
      cleanup = runWithAddonKey(c.addonKey, () => c.renderToolbar!(el, ctx));
    } catch (err) {
      console.error('[MyelinAddon] gantt renderToolbar failed', c.id, err);
    }
    return () => {
      if (typeof cleanup === 'function') {
        try {
          cleanup();
        } catch {
          // ignore
        }
      }
      el.innerHTML = '';
    };
  }, [c.renderToolbar, c.toolbarActions, c.id, c.addonKey, ctx, maximized]);

  const onPointerMove = (clientX: number) => {
    if (!drag) return;
    const deltaDays = Math.round((clientX - drag.originX) / dayWidth);
    if (drag.mode === 'move') {
      const len = daysBetween(drag.start, drag.end);
      const start = addDaysIso(drag.start, deltaDays);
      const end = addDaysIso(start, len);
      setItems((prev) => resizeGanttItem(prev, drag.id, start, end));
    } else if (drag.mode === 'resize-end') {
      const end = addDaysIso(drag.end, deltaDays);
      if (parseIsoDateOnly(end) >= parseIsoDateOnly(drag.start)) {
        setItems((prev) => resizeGanttItem(prev, drag.id, drag.start, end));
      }
    } else {
      const start = addDaysIso(drag.start, deltaDays);
      if (parseIsoDateOnly(drag.end) >= parseIsoDateOnly(start)) {
        setItems((prev) => resizeGanttItem(prev, drag.id, start, drag.end));
      }
    }
  };

  const endDrag = () => {
    if (!drag) return;
    const item = items.find((i) => i.id === drag.id);
    if (item) {
      const kind = drag.mode === 'move' ? 'move' : 'resize';
      fire(kind, {
        itemId: item.id,
        start: item.start,
        end: item.end,
        edge: drag.mode === 'resize-start' ? 'start' : drag.mode === 'resize-end' ? 'end' : undefined,
        item,
        items,
      });
    }
    setDrag(null);
  };

  const dense = scale === 'month' || (scale === 'custom' && visibleDays > 60);

  const dayCellClass = (idx: number, col: (typeof columns)[number], header: boolean) => {
    const weekend = header
      ? 'bg-gray-200 dark:bg-gray-600/70'
      : 'bg-gray-100 dark:bg-gray-700/45';
    return [
      'flex-shrink-0 border-r border-gray-200 dark:border-gray-700',
      col.isWeekend ? weekend : '',
      dense && col.isMonthStart ? 'bg-blue-50 dark:bg-blue-900/20' : '',
      idx === todayIndex ? 'border-l-2 border-l-red-400/70 dark:border-l-red-400/60' : '',
    ]
      .filter(Boolean)
      .join(' ');
  };

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const renderBar = (item: AddonGanttItem, level: number) => {
    const { offsetDays, spanDays } = addonGanttBarOffset(effectiveStart, item.start, item.end);
    const clipped = clipAddonGanttBar(offsetDays, spanDays, visibleDays);
    if (!clipped) return null;
    const fill = item.color || DEFAULT_BAR;
    const accent =
      typeof item.meta?.accent === 'string' ? String(item.meta.accent) : DEFAULT_ACCENT;
    const hours =
      item.meta?.hours != null
        ? String(item.meta.hours)
        : item.badge
          ? String(item.badge)
          : '';
    const borderW = level > 0 ? 3 : 4;
    const barWidthPx = Math.max(4, clipped.widthDays * dayWidth);
    return (
      <div
        key={`bar-${item.id}`}
        className={`absolute top-2 h-6 rounded z-[1] ${
          level > 0 ? 'opacity-60' : 'opacity-75'
        } hover:opacity-100 ${
          drag?.id === item.id ? 'ring-2 ring-blue-400 ring-offset-1 shadow-lg !z-[2]' : ''
        } flex items-center text-white ${level > 0 ? 'text-[10px]' : 'text-xs'} cursor-grab active:cursor-grabbing transition-opacity overflow-hidden`}
        style={{
          left: clipped.leftDays * dayWidth,
          width: barWidthPx,
          height: 24,
          backgroundColor: fill,
          borderLeft: clipped.clippedStart ? undefined : `${borderW}px solid ${accent}`,
          borderTopRightRadius: clipped.clippedEnd ? 0 : undefined,
          borderBottomRightRadius: clipped.clippedEnd ? 0 : undefined,
          borderTopLeftRadius: clipped.clippedStart ? 0 : undefined,
          borderBottomLeftRadius: clipped.clippedStart ? 0 : undefined,
        }}
        title={`${item.label}: ${item.start} → ${item.end}`}
        onClick={() => fire('click', { itemId: item.id, item, items, level })}
        onPointerDown={(e) => {
          if ((e.target as HTMLElement).dataset.resize) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          setDrag({
            id: item.id,
            mode: 'move',
            originX: e.clientX,
            start: item.start,
            end: item.end,
          });
        }}
      >
        {!clipped.clippedStart && (
          <div
            role="presentation"
            data-resize="start"
            className="absolute left-0 top-0 h-full w-2 cursor-ew-resize rounded-l bg-black/20 hover:bg-black/35"
            onPointerDown={(e) => {
              e.stopPropagation();
              e.currentTarget.setPointerCapture(e.pointerId);
              setDrag({
                id: item.id,
                mode: 'resize-start',
                originX: e.clientX,
                start: item.start,
                end: item.end,
              });
            }}
          />
        )}
        <span className="truncate flex-1 min-w-0 px-2 pointer-events-none">{item.label}</span>
        {hours && barWidthPx > 72 ? (
          <span className="mr-2 text-[10px] opacity-80 whitespace-nowrap pointer-events-none">
            {hours}
          </span>
        ) : null}
        {!clipped.clippedEnd && (
          <div
            role="presentation"
            data-resize="end"
            className="absolute right-0 top-0 h-full w-2 cursor-ew-resize rounded-r bg-black/20 hover:bg-black/35"
            onPointerDown={(e) => {
              e.stopPropagation();
              e.currentTarget.setPointerCapture(e.pointerId);
              setDrag({
                id: item.id,
                mode: 'resize-end',
                originX: e.clientX,
                start: item.start,
                end: item.end,
              });
            }}
          />
        )}
      </div>
    );
  };

  const renderLabelCell = (
    item: AddonGanttItem,
    level: number,
    hasChildren: boolean,
    expanded: boolean
  ) => (
    <div className="w-48 min-w-48 max-w-48 flex-none sticky left-0 z-[50] bg-white dark:bg-gray-800 px-2 py-2 border-r border-gray-200 dark:border-gray-700 shadow-[2px_0_0_0_rgba(0,0,0,0.04)] dark:shadow-[2px_0_0_0_rgba(0,0,0,0.25)]">
      <div className="flex items-start gap-1" style={{ marginLeft: level * 14 }}>
        {hasChildren ? (
          <button
            type="button"
            className="text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-gray-100 mt-0.5 text-[10px] w-4 shrink-0"
            style={{ transform: expanded ? 'rotate(90deg)' : 'rotate(0deg)' }}
            aria-label={expanded ? 'Collapse' : 'Expand'}
            onClick={() => toggleExpand(item.id)}
          >
            ▶
          </button>
        ) : (
          <span className="w-4 shrink-0" />
        )}
        {level > 0 && <span className="text-gray-400 mt-0.5 shrink-0">↳</span>}
        <div className="min-w-0">
          <div
            className={`text-sm truncate ${
              level > 0
                ? 'text-gray-800 dark:text-gray-200'
                : 'font-medium text-gray-900 dark:text-white'
            }`}
          >
            {item.label}
          </div>
          {(item.subtitle || item.start) && (
            <div className="text-[11px] text-gray-500 dark:text-gray-400 truncate mt-0.5">
              {item.subtitle || `${item.start} → ${item.end}`}
            </div>
          )}
        </div>
      </div>
    </div>
  );

  const renderTimelineTrack = (item: AddonGanttItem, level: number) => (
    <div
      className="relative z-0 isolate flex-none overflow-hidden"
      style={{ width: timelineWidth, minWidth: timelineWidth, minHeight: 44 }}
    >
      <div className="absolute inset-0 flex">
        {columns.map((col, idx) => (
          <div
            key={col.iso}
            className={dayCellClass(idx, col, false)}
            style={{ width: dayWidth }}
          />
        ))}
      </div>
      {renderBar(item, level)}
    </div>
  );

  const chrome = (
    <div
      className={`flex flex-col bg-white dark:bg-gray-800 overflow-hidden ${
        maximized
          ? 'fixed inset-0 z-[90] rounded-none border-0 shadow-2xl'
          : 'rounded-lg border border-gray-200 dark:border-gray-700 shadow-sm max-h-[480px]'
      }`}
      data-addon-gantt={c.id}
      onPointerMove={(e) => onPointerMove(e.clientX)}
      onPointerUp={endDrag}
      onPointerLeave={endDrag}
    >
      {showToolbar && (
        <div className="flex flex-wrap items-center gap-2 px-2 py-2 border-b border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900/40 shrink-0">
          <div className="flex items-center gap-1">
            <button
              type="button"
              className={buttonVariantClass('secondary') + ' !px-2 !py-1 !text-xs'}
              onClick={() => navigate(-1)}
              aria-label="Previous period"
            >
              ‹
            </button>
            <button
              type="button"
              className={buttonVariantClass('secondary') + ' !px-2 !py-1 !text-xs'}
              onClick={goToday}
            >
              Today
            </button>
            <button
              type="button"
              className={buttonVariantClass('secondary') + ' !px-2 !py-1 !text-xs'}
              onClick={() => navigate(1)}
              aria-label="Next period"
            >
              ›
            </button>
          </div>

          <span className="text-xs font-medium text-gray-700 dark:text-gray-200 tabular-nums">
            {rangeLabel}
          </span>

          <label className="flex items-center gap-1.5 text-xs text-gray-600 dark:text-gray-300">
            <span className="sr-only">View</span>
            <select
              className={selectClass}
              value={scale}
              onChange={(e) => changeScale(e.target.value as AddonGanttScale)}
              aria-label="Gantt view mode"
            >
              {allowedScales.map((mode) => (
                <option key={mode} value={mode}>
                  {SCALE_LABEL[mode]}
                </option>
              ))}
            </select>
          </label>

          {scale === 'custom' && (
            <div className="flex flex-wrap items-center gap-1.5">
              <input
                type="date"
                className={dateInputClass}
                value={customFrom}
                max={customTo}
                onChange={(e) => applyCustomDates(e.target.value, customTo)}
                aria-label="Range start"
              />
              <span className="text-xs text-gray-500 dark:text-gray-400">→</span>
              <input
                type="date"
                className={dateInputClass}
                value={customTo}
                min={customFrom}
                onChange={(e) => applyCustomDates(customFrom, e.target.value)}
                aria-label="Range end"
              />
            </div>
          )}

          <div className="flex-1 min-w-[8rem]" />

          {/* Addon options / actions zone */}
          <div
            className="flex flex-wrap items-center gap-2 min-h-[28px]"
            data-addon-gantt-toolbar={c.id}
          >
            {(c.toolbarActions || []).map((action) => (
              <button
                key={action.id}
                type="button"
                disabled={!!action.disabled}
                className={buttonVariantClass(action.variant || 'secondary') + ' !text-xs !py-1'}
                onClick={() => fire('toolbar', { actionId: action.id })}
              >
                {action.label}
              </button>
            ))}
            <div ref={toolbarSlotRef} className="flex flex-wrap items-center gap-2" />
          </div>

          <button
            type="button"
            className={buttonVariantClass('secondary') + ' !px-2 !py-1 !text-xs'}
            onClick={() => setMaximized((v) => !v)}
            aria-label={maximized ? 'Exit fullscreen' : 'Maximize'}
            title={maximized ? 'Exit fullscreen' : 'Maximize'}
          >
            {maximized ? '⤓' : '⤢'}
          </button>
        </div>
      )}

      <div className="flex-1 min-h-0 overflow-auto">
        <div className="relative" style={{ width: totalWidth, minWidth: totalWidth }}>
          <div className="sticky top-0 z-[60]">
            <div className="flex border-b-2 border-gray-300 dark:border-gray-600 bg-gray-100 dark:bg-gray-800">
              <div className="w-48 min-w-48 max-w-48 flex-none sticky left-0 z-[70] bg-gray-100 dark:bg-gray-800 p-2 font-semibold text-sm text-gray-900 dark:text-white border-r border-gray-200 dark:border-gray-700">
                Month
              </div>
              <div className="flex" style={{ width: timelineWidth, minWidth: timelineWidth }}>
                {monthGroups.map((g) => (
                  <div
                    key={`${g.year}-${g.monthIndex}`}
                    className="border-r border-gray-300 dark:border-gray-600 p-2 text-center font-semibold text-gray-900 dark:text-white text-sm truncate"
                    style={{ width: g.count * dayWidth }}
                  >
                    {g.label}
                  </div>
                ))}
              </div>
            </div>

            <div className="flex border-b border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-700">
              <div className="w-48 min-w-48 max-w-48 flex-none sticky left-0 z-[70] bg-gray-50 dark:bg-gray-700 p-3 font-semibold text-sm text-gray-900 dark:text-white border-r border-gray-200 dark:border-gray-700">
                Item
              </div>
              <div className="flex" style={{ width: timelineWidth, minWidth: timelineWidth }}>
                {columns.map((col, idx) => (
                  <div
                    key={col.iso}
                    className={`p-1 text-center text-[10px] overflow-hidden ${dayCellClass(idx, col, true)}`}
                    style={{ width: dayWidth }}
                  >
                    <div
                      className={`font-semibold leading-tight truncate flex items-center justify-center mx-auto ${
                        col.isToday
                          ? 'bg-red-500 text-white rounded-full min-w-[18px] w-auto px-1 h-[18px] text-[10px]'
                          : 'text-gray-900 dark:text-white'
                      }`}
                      style={{ fontSize: dense && !col.isToday ? '9px' : undefined }}
                    >
                      {col.isToday
                        ? col.dayOfMonth
                        : dense
                          ? col.dayOfMonth
                          : scale === 'day'
                            ? col.weekdayShort
                            : col.weekdayShort}
                    </div>
                    <div
                      className={`leading-tight truncate ${
                        col.isToday
                          ? 'text-red-500 dark:text-red-400 font-semibold'
                          : 'text-gray-600 dark:text-gray-400'
                      }`}
                      style={{ fontSize: dense ? '9px' : undefined }}
                    >
                      {dense
                        ? `${col.monthIndex + 1}`
                        : `${col.dayOfMonth}/${col.monthIndex + 1}`}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {items.length === 0 && (
            <p className="text-sm text-gray-500 dark:text-gray-400 px-4 py-6">No gantt items</p>
          )}

          {flatRows &&
            flatRows.map((row) => (
              <div
                key={row.item.id}
                className={`flex border-b border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-700/50 ${
                  row.level > 0 ? 'bg-gray-50/60 dark:bg-gray-700/30' : ''
                }`}
                style={{ minHeight: 44 }}
              >
                {renderLabelCell(row.item, row.level, row.hasChildren, row.expanded)}
                {renderTimelineTrack(row.item, row.level)}
              </div>
            ))}

          {grouped &&
            grouped.map((section) => (
              <div key={section.group || '__ungrouped'}>
                {section.group && (
                  <div className="flex border-b border-gray-200 dark:border-gray-700 bg-emerald-50/80 dark:bg-emerald-950/40">
                    <div className="w-48 min-w-48 max-w-48 flex-none sticky left-0 z-[50] bg-emerald-50 dark:bg-emerald-950 p-2 text-xs font-semibold text-emerald-900 dark:text-emerald-100 border-r border-gray-200 dark:border-gray-700 truncate shadow-[2px_0_0_0_rgba(0,0,0,0.04)] dark:shadow-[2px_0_0_0_rgba(0,0,0,0.25)]">
                      {section.group}
                    </div>
                    <div
                      className="flex h-8"
                      style={{ width: timelineWidth, minWidth: timelineWidth }}
                    >
                      {columns.map((col, idx) => (
                        <div
                          key={col.iso}
                          className={dayCellClass(idx, col, false)}
                          style={{ width: dayWidth }}
                        />
                      ))}
                    </div>
                  </div>
                )}
                {section.items.map((item) => (
                  <div
                    key={item.id}
                    className="flex border-b border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-700/50"
                    style={{ minHeight: 44 }}
                  >
                    {renderLabelCell(item, 0, false, false)}
                    {renderTimelineTrack(item, 0)}
                  </div>
                ))}
              </div>
            ))}
        </div>
      </div>
    </div>
  );

  return chrome;
}
