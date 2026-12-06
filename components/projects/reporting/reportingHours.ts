/** Leaf-only hour helpers for project reporting (avoid parent+child double-count).
 *  Fixed-budget parents (`EstimateMode=fixed`) contribute once; their descendants do not.
 */

import {
  getEstimateContributingTasks,
  sumEstimateContributingHours,
} from '@/lib/planning/subtaskPlanning';

export type ReportTask = {
  Id: number;
  ParentTaskId?: number | null;
  EstimatedHours?: number | string | null;
  EstimateMode?: string | null;
  TotalAllocated?: number | string | null;
  TotalWorked?: number | string | null;
  [key: string]: unknown;
};

export function getSubtasks<T extends ReportTask>(tasks: T[], parentId: number): T[] {
  return tasks.filter((t) => t.ParentTaskId === parentId);
}

export function getParentTasks<T extends ReportTask>(tasks: T[]): T[] {
  return tasks.filter((t) => !t.ParentTaskId);
}

/** Tasks that have at least one child. */
export function getTaskIdsWithChildren<T extends ReportTask>(tasks: T[]): Set<number> {
  return new Set(
    tasks.filter((t) => t.ParentTaskId).map((t) => t.ParentTaskId as number)
  );
}

/** Leaf tasks only — actual work items without children. */
export function getLeafTasks<T extends ReportTask>(tasks: T[]): T[] {
  const withChildren = getTaskIdsWithChildren(tasks);
  return tasks.filter((t) => !withChildren.has(t.Id));
}

/** Recursive worked hours: leaf returns own TotalWorked; parent sums children. */
export function calculateRecursiveWorked<T extends ReportTask>(
  tasks: T[],
  taskId: number
): number {
  const subtasks = getSubtasks(tasks, taskId);

  if (subtasks.length === 0) {
    const task = tasks.find((t) => t.Id === taskId);
    return parseFloat(String(task?.TotalWorked || 0));
  }

  return subtasks.reduce(
    (sum, subtask) => sum + calculateRecursiveWorked(tasks, subtask.Id),
    0
  );
}

export function sumLeafEstimatedHours<T extends ReportTask>(tasks: T[]): number {
  return sumEstimateContributingHours(
    tasks.map((t) => ({
      Id: t.Id,
      ParentTaskId: t.ParentTaskId,
      EstimatedHours: parseFloat(String(t.EstimatedHours || 0)) || 0,
      EstimateMode: t.EstimateMode != null ? String(t.EstimateMode) : null,
    }))
  );
}

/** Tasks that contribute EstimatedHours to project totals (leaves + fixed parents). */
export function getEstimateTotalTasks<T extends ReportTask>(tasks: T[]): T[] {
  const contributingIds = new Set(
    getEstimateContributingTasks(
      tasks.map((t) => ({
        Id: t.Id,
        ParentTaskId: t.ParentTaskId,
        EstimatedHours: parseFloat(String(t.EstimatedHours || 0)) || 0,
        EstimateMode: t.EstimateMode != null ? String(t.EstimateMode) : null,
      }))
    ).map((t) => t.Id)
  );
  return tasks.filter((t) => contributingIds.has(t.Id));
}

export function sumParentAllocatedHours<T extends ReportTask>(tasks: T[]): number {
  return getParentTasks(tasks).reduce(
    (sum, t) => sum + parseFloat(String(t.TotalAllocated || 0)),
    0
  );
}

export function sumLeafWorkedHours<T extends ReportTask>(tasks: T[]): number {
  return getLeafTasks(tasks).reduce(
    (sum, t) => sum + parseFloat(String(t.TotalWorked || 0)),
    0
  );
}
