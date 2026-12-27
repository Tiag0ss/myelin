'use client';
import { useI18n } from '@/lib/i18n/provider';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@tiag0ss/tsui';
import { KanbanBoard, type KanbanItem, type KanbanMovePayload } from '@tiag0ss/tsui/kanban';
import { Task } from '@/lib/api/tasks';
import { Project } from '@/lib/api/projects';
import { statusValuesApi, StatusValue } from '@/lib/api/statusValues';
import { tasksApi } from '@/lib/api/tasks';
import { TaskTypeIconMark } from '@/lib/taskTypeIcons';
import { decimalHoursToHMS } from '@/lib/formatHours';
import {
  filterVisibleStatuses,
  getHiddenStatusIdsForOrg,
  getHiddenStatusesByOrgFromCookie,
  setHiddenStatusesByOrgCookie,
  withHiddenStatusToggled,
  type HiddenStatusesByOrg,
} from '@/lib/dashboardKanbanPrefs';
import {
  buildKanbanAssigneeOptions,
  KANBAN_UNASSIGNED_ASSIGNEE_ID,
  taskMatchesKanbanAssignee,
} from '@/lib/projectKanbanFilters';
import { SearchableSelect } from '@/components/projects/ProjectInlineFields';
import { useColorVision } from '@/hooks/useColorVision';

export function KanbanTab({
  tasks,
  project,
  onTaskUpdated,
  onError,
  onCreateTask,
  onEditTask,
  token,
  canCreate,
  canManage,
}: {
  tasks: Task[];
  project: Project;
  onTaskUpdated: () => void;
  onError: (message: string) => void;
  onCreateTask: () => void;
  onEditTask: (task: Task) => void;
  token: string;
  canCreate: boolean;
  canManage: boolean;
}) {
  const { t } = useI18n();
  const { pillStyle, borderLeftStyle } = useColorVision();
  const [taskStatuses, setTaskStatuses] = useState<StatusValue[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [localTasks, setLocalTasks] = useState<Task[]>(tasks);
  const [hiddenStatusesByOrg, setHiddenStatusesByOrg] = useState<HiddenStatusesByOrg>({});
  const [statusPickerOpen, setStatusPickerOpen] = useState(false);
  const statusPickerRef = useRef<HTMLDivElement | null>(null);
  const [filterAssignee, setFilterAssignee] = useState<number | undefined>(undefined);

  const assigneeOptions = useMemo(() => buildKanbanAssigneeOptions(localTasks), [localTasks]);

  useEffect(() => {
    setLocalTasks(tasks);
  }, [tasks]);

  useEffect(() => {
    setHiddenStatusesByOrg(getHiddenStatusesByOrgFromCookie());
  }, []);

  useEffect(() => {
    if (!statusPickerOpen) return;
    const onPointerDown = (event: MouseEvent) => {
      const target = event.target as Node | null;
      if (statusPickerRef.current && target && !statusPickerRef.current.contains(target)) {
        setStatusPickerOpen(false);
      }
    };
    window.addEventListener('mousedown', onPointerDown);
    return () => window.removeEventListener('mousedown', onPointerDown);
  }, [statusPickerOpen]);

  useEffect(() => {
    const loadTaskStatuses = async () => {
      try {
        const res = await statusValuesApi.getTaskStatuses(project.OrganizationId, token);
        setTaskStatuses(res.statuses);
      } catch (err) {
        console.error('Failed to load task statuses:', err);
      } finally {
        setIsLoading(false);
      }
    };
    void loadTaskStatuses();
  }, [project.OrganizationId, token]);

  const toggleStatusVisibility = (statusId: number, visible: boolean) => {
    setHiddenStatusesByOrg((prev) => {
      const next = withHiddenStatusToggled(prev, project.OrganizationId, statusId, !visible);
      setHiddenStatusesByOrgCookie(next);
      return next;
    });
  };

  const persistMove = async (payload: KanbanMovePayload) => {
    const srcId = Number(payload.itemId);
    const srcTask = localTasks.find((task) => task.Id === srcId);
    if (!srcTask) return;

    const newStatus = Number(payload.toColumnId);
    const columnTasks = payload.items
      .filter((item) => item.columnId === payload.toColumnId)
      .map((item) => localTasks.find((task) => String(task.Id) === item.id))
      .filter((task): task is Task => !!task);

    const updates = columnTasks.map((task, index) => ({
      taskId: task.Id,
      displayOrder: (index + 1) * 10,
      status: newStatus,
    }));

    const prev = localTasks;
    setLocalTasks((current) => {
      const movedIds = new Set(columnTasks.map((task) => task.Id));
      const updated = columnTasks.map((task, index) => ({
        ...task,
        Status: newStatus,
        DisplayOrder: (index + 1) * 10,
      }));
      return [...current.filter((task) => !movedIds.has(task.Id)), ...updated];
    });

    try {
      await tasksApi.reorderKanban(updates, token);
      onError('');
      if (srcTask.Status !== newStatus) onTaskUpdated();
    } catch (err: unknown) {
      setLocalTasks(prev);
      onError(err instanceof Error ? err.message : t('lit.failedToReorderTasks'));
    }
  };

  if (isLoading) {
    return <div className="py-12 text-center">{t('common.loading')}</div>;
  }

  const allStatuses =
    taskStatuses.length > 0
      ? [...taskStatuses].sort((a, b) => a.SortOrder - b.SortOrder)
      : ([
          { Id: -1, StatusName: 'To Do', SortOrder: 0 },
          { Id: -2, StatusName: 'In Progress', SortOrder: 1 },
          { Id: -3, StatusName: 'Done', SortOrder: 2 },
        ] as StatusValue[]);

  const hiddenIds = getHiddenStatusIdsForOrg(hiddenStatusesByOrg, project.OrganizationId);
  const statuses = filterVisibleStatuses(allStatuses, hiddenIds);
  const hiddenCount = allStatuses.length - statuses.length;

  const items: KanbanItem[] = localTasks
    .filter((task) => task.Status != null && taskMatchesKanbanAssignee(task, filterAssignee))
    .filter((task) => statuses.some((status) => status.Id === task.Status))
    .sort((a, b) => a.DisplayOrder - b.DisplayOrder)
    .map((task) => ({
      id: String(task.Id),
      columnId: String(task.Status),
      title: task.TaskName,
      subtitle: task.Description ? task.Description.replace(/<[^>]*>/g, '').trim() : undefined,
      color: task.PriorityColor || undefined,
      meta: { task },
    }));

  return (
    <div className="flex h-[calc(100vh-220px)] min-h-[560px] flex-col">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-wrap items-end gap-3">
          <div ref={statusPickerRef} className="relative min-w-[160px]">
            <span className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">
              {t('lit.statuses')}
            </span>
            <button
              type="button"
              onClick={() => setStatusPickerOpen((open) => !open)}
              className="h-9 w-full min-w-[10rem] rounded-lg border border-gray-300 bg-white px-3 text-left text-sm text-gray-900 dark:border-gray-600 dark:bg-gray-800 dark:text-white"
              aria-expanded={statusPickerOpen}
              aria-haspopup="dialog"
            >
              {hiddenCount === 0 ? t('lit.allStatuses') : `${statuses.length}/${allStatuses.length} visible`}
            </button>
            {statusPickerOpen && (
              <div
                role="dialog"
                aria-label={t('lit.kanbanStatusVisibility')}
                className="absolute z-30 mt-1 max-h-72 w-72 overflow-y-auto rounded-lg border border-gray-200 bg-white p-2 shadow-lg dark:border-gray-600 dark:bg-gray-800"
              >
                <p className="px-1 pb-2 text-[11px] text-gray-500 dark:text-gray-400">
                  {t('lit.chooseWhichStatusColumnsToShow')}
                </p>
                {allStatuses.map((status) => {
                  const visible = !hiddenIds.includes(Number(status.Id));
                  return (
                    <label
                      key={`project-kanban-status-toggle-${status.Id}`}
                      className="flex cursor-pointer items-center gap-2 rounded px-1 py-1.5 text-sm text-gray-800 hover:bg-gray-50 dark:text-gray-100 dark:hover:bg-gray-700/60"
                    >
                      <input
                        type="checkbox"
                        checked={visible}
                        onChange={(e) => toggleStatusVisibility(Number(status.Id), e.target.checked)}
                      />
                      <span
                        className="truncate"
                        style={status.ColorCode ? { color: status.ColorCode } : undefined}
                      >
                        {status.StatusName}
                      </span>
                    </label>
                  );
                })}
              </div>
            )}
          </div>

          <div className="w-56 min-w-[12rem]">
            <span className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">
              {t('lit.assignee')}
            </span>
            <SearchableSelect
              value={filterAssignee}
              onChange={setFilterAssignee}
              options={[
                { id: KANBAN_UNASSIGNED_ASSIGNEE_ID, label: t('lit.unassigned') },
                ...assigneeOptions.map((assignee) => ({ id: assignee.id, label: assignee.name })),
              ]}
              placeholder={t('lit.allAssignees')}
              className="w-full"
            />
          </div>
        </div>

        {canCreate && (
          <Button onClick={onCreateTask}>
            + {t('lit.newTask')}
          </Button>
        )}
      </div>

      {statuses.length === 0 ? (
        <div className="flex flex-1 items-center justify-center rounded-lg border border-dashed border-gray-300 p-8 text-sm text-gray-500 dark:border-gray-600 dark:text-gray-400">
          {t('lit.noStatusColumnsVisibleUseStatusesToShowAtLeastOneColumn')}
        </div>
      ) : (
        <div className="min-h-0 flex-1">
          <KanbanBoard
            columns={statuses.map((status) => ({
              id: String(status.Id),
              label: status.StatusName,
              color: status.ColorCode || undefined,
            }))}
            items={items}
            showToolbar={false}
            showColumnPicker={false}
            canDrag={() => canManage}
            onItemClick={(item) => {
              const task = localTasks.find((row) => String(row.Id) === item.id);
              if (task && canManage) onEditTask(task);
            }}
            onItemMove={(payload) => {
              void persistMove(payload);
            }}
            renderCard={(item) => {
              const task = item.meta?.task as Task | undefined;
              if (!task) return item.title;
              const subtasks = tasks.filter((row) => row.ParentTaskId === task.Id);
              const completedSubtasks = subtasks.filter((row) => row.StatusIsClosed === 1).length;
              const parentTask = task.ParentTaskId ? tasks.find((row) => row.Id === task.ParentTaskId) : null;
              return (
                <div style={borderLeftStyle(task.PriorityColor) ?? { borderLeft: '4px solid #d1d5db' }}>
                  {parentTask && (
                    <div className="mb-2 border-b border-gray-200 pb-2 dark:border-gray-600">
                      <div className="flex items-center gap-1 text-xs text-gray-500 dark:text-gray-400">
                        <span>↳</span>
                        <span className="font-medium">{t('lit.subtaskOf')}</span>
                        <span className="truncate text-blue-600 dark:text-blue-400">{parentTask.TaskName}</span>
                      </div>
                    </div>
                  )}
                  <h4 className="mb-2 flex min-w-0 items-center gap-1.5 text-sm font-semibold text-gray-900 dark:text-white">
                    <TaskTypeIconMark
                      name={task.TaskTypeName}
                      iconSvg={task.TaskTypeIconSvg}
                      color={task.TaskTypeColor}
                      className="h-3.5 w-3.5"
                    />
                    <span className="truncate">{task.TaskName}</span>
                  </h4>
                  {item.subtitle ? (
                    <p className="mb-2 line-clamp-2 text-xs text-gray-600 dark:text-gray-400">{item.subtitle}</p>
                  ) : null}
                  <div className="mb-2 flex flex-wrap items-center gap-2 text-xs">
                    <span className="rounded px-2 py-1" style={pillStyle(task.PriorityColor, { alpha: '20' })}>
                      {task.PriorityName || t('lit.noPriority')}
                    </span>
                    {task.EstimatedHours ? (
                      <span className="text-gray-500 dark:text-gray-400">
                        {decimalHoursToHMS(Number(task.EstimatedHours))}
                      </span>
                    ) : null}
                    {task.DueDate ? (
                      <span className="text-gray-500 dark:text-gray-400">
                        {new Date(task.DueDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                      </span>
                    ) : null}
                  </div>
                  {!task.ParentTaskId && subtasks.length > 0 && (
                    <div className="mb-2 mt-2">
                      <div className="flex items-center gap-2">
                        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-gray-200 dark:bg-gray-600">
                          <div
                            className="h-full bg-green-500 transition-all"
                            style={{ width: `${(completedSubtasks / subtasks.length) * 100}%` }}
                          />
                        </div>
                        <span className="text-xs text-gray-500 dark:text-gray-400">
                          {completedSubtasks}/{subtasks.length}
                        </span>
                      </div>
                    </div>
                  )}
                  {task.Assignees && task.Assignees.length > 0 ? (
                    <div className="mt-1 flex flex-wrap gap-1">
                      {task.Assignees.map((assignee) => (
                        <span key={assignee.UserId} className="inline-flex items-center text-xs text-gray-600 dark:text-gray-400">
                          {assignee.Username}
                        </span>
                      ))}
                    </div>
                  ) : task.AssigneeName ? (
                    <div className="text-xs text-gray-600 dark:text-gray-400">{task.AssigneeName}</div>
                  ) : null}
                </div>
              );
            }}
            labels={{
              search: t('lit.search'),
              allColumns: t('lit.allStatuses'),
            }}
          />
        </div>
      )}
    </div>
  );
}
