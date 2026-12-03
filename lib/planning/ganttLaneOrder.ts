/**
 * Resource Gantt vertical order for top-level tasks on a user row:
 * planned allocations → closed unscheduled markers → open unscheduled markers.
 */

export type GanttLaneKind = 'planned' | 'closedUnscheduled' | 'openUnscheduled';

export function ganttLaneKindRank(kind: GanttLaneKind): number {
  switch (kind) {
    case 'planned':
      return 0;
    case 'closedUnscheduled':
      return 1;
    case 'openUnscheduled':
      return 2;
    default:
      return 0;
  }
}

export function resolveGanttLaneKind(input: {
  hasPaintedAllocations: boolean;
  isUnscheduledForUser: boolean;
  hasOpenUnscheduledRelevant: boolean;
}): GanttLaneKind {
  if (input.hasPaintedAllocations) {
    return 'planned';
  }
  if (input.isUnscheduledForUser) {
    return input.hasOpenUnscheduledRelevant ? 'openUnscheduled' : 'closedUnscheduled';
  }
  return 'planned';
}

/**
 * Sort key for the planned-bar "staircase": earlier start first, then earlier end,
 * then stable id. Packing in this order keeps later bars below earlier ones when they collide.
 */
export function compareGanttStaircaseOrder(
  a: { startDate: string | null; endDate: string | null; id: number },
  b: { startDate: string | null; endDate: string | null; id: number }
): number {
  const aStart = a.startDate || '';
  const bStart = b.startDate || '';
  if (aStart !== bStart) {
    if (!aStart) return 1;
    if (!bStart) return -1;
    return aStart.localeCompare(bStart);
  }
  const aEnd = a.endDate || '';
  const bEnd = b.endDate || '';
  if (aEnd !== bEnd) {
    if (!aEnd) return 1;
    if (!bEnd) return -1;
    return aEnd.localeCompare(bEnd);
  }
  return a.id - b.id;
}
