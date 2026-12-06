'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { getApiUrl } from '@/lib/api/config';
import {
  tasksApi,
  type SubtaskPlanningAction,
  type Task,
} from '@/lib/api/tasks';
import {
  assertChildHoursMatchParent,
  parentNeedsSubtaskPlanningChoice,
  sumHours,
  SUBTASK_HOURS_EPSILON,
} from '@/lib/planning/subtaskPlanning';
import { decimalHoursToHMS } from '@/lib/formatHours';
import { useI18n } from '@/lib/i18n/provider';

export type AddSubtasksComposerMode = 'create' | 'redistribute';

export type AddSubtasksRow = {
  key: string;
  taskId?: number;
  taskName: string;
  estimatedHours: string;
};

type AllocationHeaderSummary = {
  Id: number;
  UserId: number;
  Username?: string;
  PlannedHours?: number | null;
  PlannedStartDate?: string | null;
  PlannedEndDate?: string | null;
  AllocatedHours?: number;
};

type Props = {
  isOpen: boolean;
  parentTask: Task;
  token: string;
  mode?: AddSubtasksComposerMode;
  /** Existing direct children count — when > 0, append without first-breakdown mode chooser. */
  existingChildCount?: number;
  initialRows?: AddSubtasksRow[];
  onClose: () => void;
  onSuccess: () => void;
  onError?: (message: string) => void;
};

function newRow(): AddSubtasksRow {
  return {
    key: `row-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    taskName: '',
    estimatedHours: '',
  };
}

function parseRowHours(row: AddSubtasksRow): number {
  const raw = row.estimatedHours.trim();
  if (raw === '') return 0;
  const n = Number(raw);
  return Number.isFinite(n) ? n : 0;
}

export default function AddSubtasksComposer({
  isOpen,
  parentTask,
  token,
  mode = 'create',
  existingChildCount = 0,
  initialRows,
  onClose,
  onSuccess,
  onError,
}: Props) {
  const { t } = useI18n();
  const estimatedHours = parseFloat(String(parentTask.EstimatedHours || 0)) || 0;
  const parentEstimateMode =
    String(parentTask.EstimateMode || 'rollup') === 'fixed' ? 'fixed' : 'rollup';
  const parentEstimateModeLabel =
    parentEstimateMode === 'fixed' ? t('lit.fixedBudget') : t('lit.rollupSumOfChildren');
  const isAppending = mode === 'create' && existingChildCount > 0;

  const defaultActionForOpen = (): SubtaskPlanningAction => {
    if (mode === 'redistribute') return 'distribute';
    if (isAppending) return parentEstimateMode === 'fixed' ? 'keep' : 'rollup';
    return estimatedHours > 0 ? 'distribute' : 'rollup';
  };

  const buildOpenRows = (): AddSubtasksRow[] => {
    const seeded = (initialRows || []).map((row) => ({ ...row }));
    if (mode === 'redistribute') {
      return seeded.length > 0 ? seeded : [newRow()];
    }
    // Append: show existing children (read-only) plus one blank row for new work.
    if (seeded.length > 0 && existingChildCount > 0) {
      return [...seeded, newRow()];
    }
    return seeded.length > 0 ? seeded : [newRow()];
  };

  const [action, setAction] = useState<SubtaskPlanningAction>(defaultActionForOpen);
  const [rows, setRows] = useState<AddSubtasksRow[]>(buildOpenRows);
  const [removedExistingIds, setRemovedExistingIds] = useState<number[]>([]);
  const [saving, setSaving] = useState(false);
  const [headers, setHeaders] = useState<AllocationHeaderSummary[]>([]);
  const [showHeaders, setShowHeaders] = useState(false);
  const wasOpenRef = useRef(false);
  const initialExistingSnapshotRef = useRef<Map<number, { taskName: string; estimatedHours: string }>>(
    new Map()
  );

  useEffect(() => {
    if (!isOpen) {
      wasOpenRef.current = false;
      return;
    }
    // Reset form only when the dialog opens, not on every parent re-render.
    if (!wasOpenRef.current) {
      setAction(defaultActionForOpen());
      const openRows = buildOpenRows();
      setRows(openRows);
      setRemovedExistingIds([]);
      setShowHeaders(false);
      const snapshot = new Map<number, { taskName: string; estimatedHours: string }>();
      for (const row of openRows) {
        if (row.taskId != null && Number(row.taskId) > 0) {
          snapshot.set(Number(row.taskId), {
            taskName: row.taskName,
            estimatedHours: row.estimatedHours,
          });
        }
      }
      initialExistingSnapshotRef.current = snapshot;
    }
    wasOpenRef.current = true;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only reset on open
  }, [isOpen, mode, estimatedHours, existingChildCount, parentEstimateMode, initialRows]);

  useEffect(() => {
    // First breakdown only: classic rollup is not offered when the parent already has allocations.
    if (!isAppending && mode === 'create' && headers.length > 0 && action === 'rollup') {
      setAction('distribute');
    }
  }, [headers.length, action, isAppending, mode]);

  useEffect(() => {
    if (!isOpen || !token || !parentTask.Id) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`${getApiUrl()}/api/task-allocations/task/${parentTask.Id}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        const data = await res.json().catch(() => ({}));
        if (cancelled || !res.ok) return;
        const allocs = Array.isArray(data.allocations) ? data.allocations : [];
        const headerRows = Array.isArray(data.headers) ? data.headers : [];
        const byHeader = new Map<number, AllocationHeaderSummary>();

        for (const header of headerRows) {
          const headerId = Number(header.Id || 0);
          if (!headerId) continue;
          byHeader.set(headerId, {
            Id: headerId,
            UserId: Number(header.UserId || 0),
            Username: header.Username,
            PlannedHours: header.PlannedHours != null ? Number(header.PlannedHours) : null,
            PlannedStartDate: header.PlannedStartDate || null,
            PlannedEndDate: header.PlannedEndDate || null,
            AllocatedHours: 0,
          });
        }

        for (const row of allocs) {
          const headerId = Number(row.TaskAllocationHeaderId || 0);
          if (!headerId) continue;
          const existing = byHeader.get(headerId) || {
            Id: headerId,
            UserId: Number(row.UserId || 0),
            Username: row.Username || row.AssigneeName,
            PlannedHours: row.PlannedHours != null ? Number(row.PlannedHours) : null,
            PlannedStartDate: row.AllocationDate || null,
            PlannedEndDate: row.AllocationDate || null,
            AllocatedHours: 0,
          };
          existing.AllocatedHours =
            (existing.AllocatedHours || 0) + (parseFloat(String(row.AllocatedHours || 0)) || 0);
          const dateKey = String(row.AllocationDate || '').split('T')[0];
          if (dateKey) {
            if (!existing.PlannedStartDate || dateKey < String(existing.PlannedStartDate).split('T')[0]) {
              existing.PlannedStartDate = dateKey;
            }
            if (!existing.PlannedEndDate || dateKey > String(existing.PlannedEndDate).split('T')[0]) {
              existing.PlannedEndDate = dateKey;
            }
          }
          byHeader.set(headerId, existing);
        }
        setHeaders(Array.from(byHeader.values()));
      } catch {
        if (!cancelled) setHeaders([]);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isOpen, parentTask.Id, token]);

  // Use actual TaskAllocations hours (not header PlannedHours) — that is the redistribute budget.
  const allocatedSum = useMemo(
    () => headers.reduce((sum, header) => sum + (header.AllocatedHours || 0), 0),
    [headers]
  );

  // Allocations always win: redistribute/distribute must consume the planned pool, not a stale estimate.
  const distributeTargetHours =
    allocatedSum > SUBTASK_HOURS_EPSILON
      ? allocatedSum
      : estimatedHours;

  const existingRows = useMemo(
    () => rows.filter((row) => row.taskId != null && Number(row.taskId) > 0),
    [rows]
  );
  const newRows = useMemo(
    () => rows.filter((row) => row.taskId == null || !(Number(row.taskId) > 0)),
    [rows]
  );
  const namedRows = useMemo(
    () => rows.filter((row) => row.taskName.trim().length > 0),
    [rows]
  );
  const namedNewRows = useMemo(
    () => newRows.filter((row) => row.taskName.trim().length > 0),
    [newRows]
  );
  const namedHours = useMemo(() => namedRows.map(parseRowHours), [namedRows]);
  const existingHoursSum = useMemo(
    () => sumHours(existingRows.map(parseRowHours)),
    [existingRows]
  );
  const newHoursSum = useMemo(
    () => sumHours(namedNewRows.map(parseRowHours)),
    [namedNewRows]
  );
  const hoursSum = sumHours(namedHours);
  const match = assertChildHoursMatchParent(distributeTargetHours, namedHours);
  const needsFirstBreakdownChoice =
    !isAppending &&
    parentNeedsSubtaskPlanningChoice({
      childCount: existingChildCount,
      estimatedHours: estimatedHours,
      allocationHeaderCount: headers.length,
    });
  // With allocations, child hours must always match the pool (keep or distribute / append).
  const appendRequiresPoolTotals = isAppending && headers.length > 0;
  const appendShouldRedistribute =
    isAppending && parentEstimateMode === 'rollup' && headers.length > 0;
  const requiresDistributeTotals =
    mode === 'redistribute' ||
    (!isAppending && action === 'distribute') ||
    (!isAppending && action === 'keep' && headers.length > 0) ||
    appendRequiresPoolTotals;

  const existingRowsChanged = useMemo(() => {
    const snapshot = initialExistingSnapshotRef.current;
    for (const row of existingRows) {
      const id = Number(row.taskId);
      const original = snapshot.get(id);
      if (!original) continue;
      if (original.taskName !== row.taskName || original.estimatedHours !== row.estimatedHours) {
        return true;
      }
    }
    return false;
  }, [existingRows]);

  const remainingChildCount = existingRows.length + namedNewRows.length;
  const hasRemovals = removedExistingIds.length > 0;

  const blockReason = useMemo(() => {
    if (saving) return null;
    if (mode === 'create' && isAppending) {
      if (namedNewRows.length === 0 && !existingRowsChanged && !hasRemovals) {
        return t('lit.addEditOrRemoveSubtaskToSave');
      }
      if (existingRows.some((row) => !row.taskName.trim())) {
        return t('lit.existingSubtasksNeedAName');
      }
      if (newRows.some((row) => row.estimatedHours.trim() !== '' && !row.taskName.trim())) {
        return t('lit.everyNewRowWithHoursNeedsASubtaskName');
      }
      // Removing every child is allowed (parent becomes a leaf again).
      if (requiresDistributeTotals && remainingChildCount > 0) {
        const rowsForMatch = [...existingRows, ...namedNewRows];
        if (rowsForMatch.some((row) => parseRowHours(row) <= 0)) {
          return t('lit.withAllocationsEveryNamedSubtaskNeedsHours');
        }
        if (!match.ok) {
          const remaining = match.remaining;
          return remaining > 0
            ? t('lit.hoursMustTotalStillMissing', {
                target: distributeTargetHours,
                remaining,
              })
            : t('lit.hoursMustTotalOver', {
                target: distributeTargetHours,
                over: Math.abs(remaining),
              });
        }
      }
      return null;
    }
    if (namedRows.length === 0) return t('lit.addAtLeastOneSubtaskName');
    if (rows.some((row) => row.estimatedHours.trim() !== '' && !row.taskName.trim())) {
      return t('lit.everyRowWithHoursNeedsASubtaskName');
    }
    if (requiresDistributeTotals) {
      if (namedHours.some((h) => h <= 0)) {
        return t('lit.distributeRequiresHoursOnEveryNamedSubtask');
      }
      if (!match.ok) {
        const remaining = match.remaining;
        return remaining > 0
          ? t('lit.hoursMustTotalStillMissing', {
              target: distributeTargetHours,
              remaining,
            })
          : t('lit.hoursMustTotalOver', {
              target: distributeTargetHours,
              over: Math.abs(remaining),
            });
      }
    }
    return null;
  }, [
    saving,
    mode,
    isAppending,
    namedNewRows,
    existingRowsChanged,
    hasRemovals,
    remainingChildCount,
    existingRows,
    newRows,
    namedRows.length,
    rows,
    requiresDistributeTotals,
    namedHours,
    match,
    distributeTargetHours,
    t,
  ]);

  const removeRow = (row: AddSubtasksRow) => {
    const id = row.taskId != null ? Number(row.taskId) : 0;
    if (Number.isFinite(id) && id > 0) {
      setRemovedExistingIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
    }
    setRows((prev) => prev.filter((r) => r.key !== row.key));
  };

  const canSubmit = !saving && !blockReason;

  if (!isOpen) return null;

  const updateRow = (key: string, patch: Partial<AddSubtasksRow>) => {
    setRows((prev) => prev.map((row) => (row.key === key ? { ...row, ...patch } : row)));
  };

  const assignRemainderToRow = (key: string) => {
    const remaining = distributeTargetHours - hoursSum;
    if (Math.abs(remaining) <= SUBTASK_HOURS_EPSILON) return;
    setRows((prev) =>
      prev.map((row) => {
        if (row.key !== key) return row;
        const current = parseRowHours(row);
        return { ...row, estimatedHours: String(Math.round((current + remaining) * 100) / 100) };
      })
    );
  };

  const handleSubmit = async () => {
    if (!canSubmit) return;
    setSaving(true);
    try {
      if (mode === 'redistribute') {
        await tasksApi.redistributeSubtasks(
          parentTask.Id,
          namedRows.map((row) => ({
            taskId: Number(row.taskId),
            estimatedHours: parseRowHours(row),
          })),
          token
        );
      } else if (isAppending) {
        for (const id of removedExistingIds) {
          await tasksApi.delete(id, token, { deleteSubtasks: true });
        }

        const snapshot = initialExistingSnapshotRef.current;
        for (const row of existingRows) {
          const id = Number(row.taskId);
          const original = snapshot.get(id);
          const nextName = row.taskName.trim();
          const nextHoursRaw = row.estimatedHours.trim();
          const nextHours = nextHoursRaw === '' ? null : parseRowHours(row);
          const nameChanged = !original || original.taskName !== row.taskName;
          const hoursChanged = !original || original.estimatedHours !== row.estimatedHours;
          if (!nameChanged && !hoursChanged) continue;
          await tasksApi.update(
            id,
            {
              ...(nameChanged ? { taskName: nextName } : {}),
              ...(hoursChanged ? { estimatedHours: nextHours } : {}),
            },
            token
          );
        }

        let createdChildren: Task[] = [];
        if (namedNewRows.length > 0) {
          const effectiveAction: SubtaskPlanningAction =
            parentEstimateMode === 'fixed' ? 'keep' : 'rollup';
          const created = await tasksApi.createSubtasksBatch(
            parentTask.Id,
            {
              subtaskPlanningAction: effectiveAction,
              subtasks: namedNewRows.map((row) => ({
                taskName: row.taskName.trim(),
                estimatedHours: row.estimatedHours.trim() === '' ? null : parseRowHours(row),
              })),
            },
            token
          );
          createdChildren = created.data?.children || [];
        }

        if (appendShouldRedistribute && remainingChildCount > 0) {
          const createdByName = new Map<string, number>();
          for (const child of createdChildren) {
            const name = String(child.TaskName || '').trim().toLowerCase();
            if (name && !createdByName.has(name)) {
              createdByName.set(name, Number(child.Id));
            }
          }
          const redistributeChildren = [
            ...existingRows.map((row) => ({
              taskId: Number(row.taskId),
              estimatedHours: parseRowHours(row),
            })),
            ...namedNewRows.map((row) => {
              const id = createdByName.get(row.taskName.trim().toLowerCase()) || 0;
              return {
                taskId: id,
                estimatedHours: row.estimatedHours.trim() === '' ? 0 : parseRowHours(row),
              };
            }),
          ].filter((row) => Number.isFinite(row.taskId) && row.taskId > 0);

          await tasksApi.redistributeSubtasks(parentTask.Id, redistributeChildren, token);
        }
      } else {
        await tasksApi.createSubtasksBatch(
          parentTask.Id,
          {
            subtaskPlanningAction: action,
            subtasks: namedRows.map((row) => ({
              taskName: row.taskName.trim(),
              estimatedHours: row.estimatedHours.trim() === '' ? null : parseRowHours(row),
            })),
          },
          token
        );
      }
      onSuccess();
      onClose();
    } catch (error) {
      onError?.(error instanceof Error ? error.message : t('lit.failedToSaveSubtasks'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-[130] p-4">
      <div className="bg-white dark:bg-gray-800 rounded-lg shadow-xl w-full max-w-2xl max-h-[min(92vh,100%)] overflow-hidden flex flex-col">
        <div className="px-4 py-3 border-b border-gray-200 dark:border-gray-700 flex items-center justify-between gap-3">
          <div>
            <h3 className="text-lg font-semibold text-gray-900 dark:text-white">
              {t('lit.addSubtasks')}
            </h3>
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5 truncate">
              {t('lit.parentLabel', { name: parentTask.TaskName })}
              {isAppending && mode === 'create'
                ? ` · ${t('lit.addingMoreMode', { mode: parentEstimateModeLabel })}`
                : ` · ${t('lit.targetHours', { hours: decimalHoursToHMS(distributeTargetHours) })}${
                    allocatedSum > SUBTASK_HOURS_EPSILON ? ` ${t('lit.fromAllocations')}` : ''
                  }`}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 rounded"
            aria-label={t('common.close')}
            title={t('common.close')}
          >
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <div className="p-4 space-y-4 overflow-y-auto flex-1">
          {mode === 'create' && isAppending && (
            <p className="text-xs text-gray-600 dark:text-gray-300 rounded-lg border border-gray-200 dark:border-gray-700 px-3 py-2">
              {t('lit.appendSubtasksHintIntro', { mode: parentEstimateModeLabel })}
              {appendRequiresPoolTotals
                ? appendShouldRedistribute
                  ? t('lit.appendPoolMatchResplit')
                  : t('lit.appendPoolMatchKeepGantt')
                : '.'}
            </p>
          )}

          {mode === 'create' &&
            !isAppending &&
            (needsFirstBreakdownChoice || estimatedHours > 0 || headers.length > 0) && (
            <fieldset className="space-y-2">
              <legend className="text-sm font-medium text-gray-900 dark:text-white">
                {t('lit.planningMode')}
              </legend>
              {(
                [
                  {
                    value: 'keep' as const,
                    label: t('lit.keepCurrentPlanning'),
                    hint:
                      headers.length > 0
                        ? t('lit.keepCurrentPlanningHintWithAllocations')
                        : t('lit.keepCurrentPlanningHint'),
                  },
                  {
                    value: 'distribute' as const,
                    label: t('lit.distributePlanning'),
                    hint: t('lit.distributePlanningHint'),
                  },
                  ...(headers.length === 0
                    ? [
                        {
                          value: 'rollup' as const,
                          label: t('lit.recalculateFromSubtasksClassic'),
                          hint: t('lit.recalculateFromSubtasksClassicHint'),
                        },
                      ]
                    : []),
                ] as Array<{ value: SubtaskPlanningAction; label: string; hint: string }>
              ).map((option) => (
                <label
                  key={option.value}
                  className={`flex gap-3 p-3 rounded-lg border cursor-pointer ${
                    action === option.value
                      ? 'border-blue-500 bg-blue-50 dark:bg-blue-900/20'
                      : 'border-gray-200 dark:border-gray-700'
                  }`}
                >
                  <input
                    type="radio"
                    name="subtaskPlanningAction"
                    value={option.value}
                    checked={action === option.value}
                    onChange={() => setAction(option.value)}
                    className="mt-1"
                  />
                  <span>
                    <span className="block text-sm font-medium text-gray-900 dark:text-white">{option.label}</span>
                    <span className="block text-xs text-gray-500 dark:text-gray-400 mt-0.5">{option.hint}</span>
                  </span>
                </label>
              ))}
            </fieldset>
          )}

          {headers.length > 0 && (
            <div className="rounded-lg border border-gray-200 dark:border-gray-700">
              <button
                type="button"
                className="w-full px-3 py-2 text-left text-sm font-medium text-gray-800 dark:text-gray-100 flex justify-between"
                onClick={() => setShowHeaders((v) => !v)}
              >
                <span>
                  {t('lit.allocationHeadersPlannedPool', {
                    count: headers.length,
                    hours: decimalHoursToHMS(allocatedSum),
                  })}
                </span>
                <span className="text-xs text-gray-500">
                  {showHeaders ? t('lit.hide') : t('lit.show')}
                </span>
              </button>
              {showHeaders && (
                <ul className="border-t border-gray-200 dark:border-gray-700 divide-y divide-gray-200 dark:divide-gray-700">
                  {headers.map((header) => (
                    <li key={header.Id} className="px-3 py-2 text-xs text-gray-600 dark:text-gray-300">
                      {t('lit.headerNumber', { id: header.Id })}
                      {header.Username
                        ? ` · ${header.Username}`
                        : ` · ${t('lit.userIdLabel', { id: header.UserId })}`}
                      {header.PlannedStartDate || header.PlannedEndDate
                        ? ` · ${String(header.PlannedStartDate || '').split('T')[0]} → ${String(header.PlannedEndDate || '').split('T')[0]}`
                        : ''}
                      {' · '}
                      {decimalHoursToHMS(header.AllocatedHours || 0)}
                    </li>
                  ))}
                </ul>
              )}
              {estimatedHours > SUBTASK_HOURS_EPSILON &&
                allocatedSum > SUBTASK_HOURS_EPSILON &&
                Math.abs(allocatedSum - estimatedHours) > SUBTASK_HOURS_EPSILON && (
                <p className="px-3 py-2 text-xs text-amber-700 dark:text-amber-300 border-t border-gray-200 dark:border-gray-700">
                  {t('lit.estimateDiffersFromAllocationPool', {
                    estimate: decimalHoursToHMS(estimatedHours),
                    pool: decimalHoursToHMS(allocatedSum),
                  })}
                </p>
              )}
            </div>
          )}

          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-sm font-medium text-gray-900 dark:text-white">{t('lit.subtasks')}</h4>
              <p
                className={`text-xs font-medium ${
                  requiresDistributeTotals
                    ? match.ok
                      ? 'text-green-600 dark:text-green-400'
                      : 'text-red-600 dark:text-red-400'
                    : 'text-gray-500 dark:text-gray-400'
                }`}
              >
                {requiresDistributeTotals
                  ? `${decimalHoursToHMS(hoursSum)} / ${decimalHoursToHMS(distributeTargetHours)}`
                  : isAppending
                    ? t('lit.existingHoursNewHoursTotal', {
                        existing: decimalHoursToHMS(existingHoursSum),
                        newHours: decimalHoursToHMS(newHoursSum),
                        total: decimalHoursToHMS(hoursSum),
                      })
                    : t('lit.hoursValue', { hours: decimalHoursToHMS(hoursSum) })}
                {requiresDistributeTotals && !match.ok && match.remaining > 0
                  ? t('lit.remainingHoursSuffix', {
                      hours: decimalHoursToHMS(match.remaining),
                    })
                  : ''}
              </p>
            </div>

            {isAppending && (existingRows.length > 0 || hasRemovals) && (
              <p className="text-xs text-gray-500 dark:text-gray-400">
                {t('lit.existingSubtasksEditHint')}
                {hasRemovals
                  ? ` ${t('lit.markedForRemovalCount', { count: removedExistingIds.length })}`
                  : ''}
              </p>
            )}

            {rows.map((row) => {
              const isExisting = row.taskId != null && Number(row.taskId) > 0;
              const nameLocked = mode === 'redistribute';
              const canRemoveRow =
                mode === 'create' &&
                (isExisting || newRows.length > 1 || (isAppending && existingRows.length > 0));
              return (
                <div key={row.key} className="grid grid-cols-12 gap-2 items-start">
                  <input
                    type="text"
                    value={row.taskName}
                    onChange={(e) => updateRow(row.key, { taskName: e.target.value })}
                    placeholder={
                      isAppending && !isExisting ? t('lit.newSubtaskName') : t('lit.subtaskName')
                    }
                    disabled={nameLocked}
                    className={`col-span-7 px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-600 text-sm text-gray-900 dark:text-white disabled:opacity-70 ${
                      nameLocked
                        ? 'bg-gray-50 dark:bg-gray-900/40'
                        : 'bg-white dark:bg-gray-700'
                    }`}
                  />
                  <div className="col-span-3 flex gap-1">
                    <input
                      type="number"
                      min="0"
                      step="0.25"
                      value={row.estimatedHours}
                      onChange={(e) => updateRow(row.key, { estimatedHours: e.target.value })}
                      placeholder={t('lit.hours2')}
                      className="w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-sm text-gray-900 dark:text-white"
                    />
                  </div>
                  <div className="col-span-2 flex gap-1 justify-end">
                    {requiresDistributeTotals && (
                      <button
                        type="button"
                        title={t('lit.assignRemainingHoursToThisRow')}
                        onClick={() => assignRemainderToRow(row.key)}
                        className="p-2 text-xs text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-900/30 rounded"
                      >
                        {t('lit.remShort')}
                      </button>
                    )}
                    {canRemoveRow && (
                      <button
                        type="button"
                        title={isExisting ? t('lit.removeSubtask') : t('lit.removeRow')}
                        aria-label={isExisting ? t('lit.removeSubtask') : t('lit.removeRow')}
                        onClick={() => removeRow(row)}
                        className="p-2 text-red-500 hover:bg-red-50 dark:hover:bg-red-900/30 rounded"
                      >
                        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                        </svg>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}

            {mode === 'create' && (
              <button
                type="button"
                onClick={() => setRows((prev) => [...prev, newRow()])}
                className="text-sm text-blue-600 dark:text-blue-400 hover:underline"
              >
                {t('lit.addAnotherSubtask')}
              </button>
            )}
          </div>
        </div>

        <div className="px-4 py-3 border-t border-gray-200 dark:border-gray-700 space-y-2">
          {blockReason && (
            <p className="text-xs text-amber-700 dark:text-amber-300">{blockReason}</p>
          )}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg text-sm font-medium text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-700"
            >
              {t('common.cancel')}
            </button>
            <button
              type="button"
              disabled={!canSubmit}
              onClick={handleSubmit}
              className="px-4 py-2 rounded-lg text-sm font-medium bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white"
            >
              {saving
                ? t('lit.saving')
                : isAppending
                  ? t('lit.saveChanges')
                  : t('lit.createSubtasks')}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
