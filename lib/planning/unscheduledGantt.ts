/**
 * Unscheduled Gantt markers: ghost chips on done dates, or today if still open.
 * While any relevant leaf is open, only paint today — historical done bars look like
 * planned green bars and collide with openToday on a single lane.
 */

export type UnscheduledRenderEntry = {
  date: string;
  source: 'done' | 'openToday';
  startDate?: string | null;
};

export type DateRange = { startDate: string; endDate: string };

/** Docs: closed → done markers; still open → today only. */
export function selectUnscheduledGanttEntries(
  entries: UnscheduledRenderEntry[],
  hasOpenRelevantTask: boolean
): UnscheduledRenderEntry[] {
  if (hasOpenRelevantTask) {
    return entries.filter((entry) => entry.source === 'openToday');
  }
  return entries.filter((entry) => entry.source === 'done');
}

export function addDaysToDateKey(dateKey: string, days: number): string {
  const d = new Date(`${dateKey}T12:00:00`);
  if (Number.isNaN(d.getTime())) return dateKey;
  d.setDate(d.getDate() + days);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function getUnscheduledPaintRange(entry: UnscheduledRenderEntry): DateRange {
  if (entry.source === 'done') {
    const start =
      entry.startDate && entry.startDate < entry.date ? entry.startDate : entry.date;
    return { startDate: start, endDate: entry.date };
  }
  // openToday: 3-day visual span for readability
  return { startDate: entry.date, endDate: addDaysToDateKey(entry.date, 2) };
}

export function dateRangesOverlap(a: DateRange, b: DateRange): boolean {
  return !(a.endDate < b.startDate || a.startDate > b.endDate);
}

/** Union bounding box of paint ranges (for row packing collision). */
export function unionDateRanges(ranges: DateRange[]): DateRange | null {
  if (ranges.length === 0) return null;
  let startDate = ranges[0].startDate;
  let endDate = ranges[0].endDate;
  for (let i = 1; i < ranges.length; i++) {
    if (ranges[i].startDate < startDate) startDate = ranges[i].startDate;
    if (ranges[i].endDate > endDate) endDate = ranges[i].endDate;
  }
  return { startDate, endDate };
}

/**
 * Collapse unscheduled markers onto one vertical lane only when none of them
 * horizontally overlap. Allocation header segments never collapse.
 */
export function shouldUseSingleVerticalLane(
  segments: Array<{ headerId: number | null; startDate: string; endDate: string }>
): boolean {
  if (segments.length <= 1) return true;
  if (segments.some((segment) => segment.headerId != null)) return false;

  for (let i = 0; i < segments.length; i++) {
    for (let j = i + 1; j < segments.length; j++) {
      if (
        dateRangesOverlap(
          { startDate: segments[i].startDate, endDate: segments[i].endDate },
          { startDate: segments[j].startDate, endDate: segments[j].endDate }
        )
      ) {
        return false;
      }
    }
  }
  return true;
}

/** Greedy lane count for paint ranges (row height reservation). */
export function countVerticalLanesForRanges(ranges: DateRange[]): number {
  if (ranges.length === 0) return 1;
  const sorted = [...ranges].sort((a, b) => {
    if (a.startDate !== b.startDate) return a.startDate.localeCompare(b.startDate);
    return a.endDate.localeCompare(b.endDate);
  });
  const laneEnds: string[] = [];
  for (const range of sorted) {
    let placed = false;
    for (let i = 0; i < laneEnds.length; i++) {
      if (laneEnds[i] < range.startDate) {
        laneEnds[i] = range.endDate;
        placed = true;
        break;
      }
    }
    if (!placed) laneEnds.push(range.endDate);
  }
  return Math.max(1, laneEnds.length);
}
