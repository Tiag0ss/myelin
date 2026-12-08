'use client';

import { useEffect, useState } from 'react';
import type { AddonContext, ContributionDef } from '@/lib/addons/contributionRegistry';
import type { AddonBoardRowAction, AddonTableColumn, AddonTableRow } from '@/lib/addons/boardTypes';
import type { AddonBoardRowActionDef } from '@/lib/addons/addonBoardIcons';
import { emitBoardEvent } from '@/lib/addons/boardEvents';
import { runWithAddonKey } from '@/lib/addons/apiClient';
import AddonBoardRowActions from '@/components/addons/AddonBoardRowActions';

type Props = { contribution: ContributionDef; ctx: AddonContext };

function asRowActions(raw: unknown): AddonBoardRowActionDef[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter(
    (a) => a && typeof a === 'object' && (a as AddonBoardRowAction).id && (a as AddonBoardRowAction).label
  ) as AddonBoardRowActionDef[];
}

export default function AddonTableBoard({ contribution: c, ctx }: Props) {
  const columns = (Array.isArray(c.columns) ? c.columns : []) as AddonTableColumn[];
  const boardActions = asRowActions(c.rowActions);
  const gridEnhancerEnabled = c.gridEnhancer !== false;
  const [rows, setRows] = useState<AddonTableRow[]>(() =>
    Array.isArray(c.rows) ? (c.rows as AddonTableRow[]) : Array.isArray(c.items) ? (c.items as AddonTableRow[]) : []
  );
  const [selected, setSelected] = useState<string[]>([]);

  useEffect(() => {
    setRows(
      Array.isArray(c.rows)
        ? (c.rows as AddonTableRow[])
        : Array.isArray(c.items)
          ? (c.items as AddonTableRow[])
          : []
    );
  }, [c.rows, c.items]);

  const fire = (event: string, payload: Record<string, unknown>) => {
    void Promise.resolve(
      runWithAddonKey(c.addonKey, () => {
        if (event === 'table:rowAction') {
          c.onRowAction?.(ctx, payload as { actionId: string; rowId?: string; row?: unknown });
        } else {
          c.onItemClick?.(ctx, payload);
        }
        c.onChange?.(ctx, { type: event, ...payload });
      })
    ).catch((err) => console.error('[MyelinAddon] table handler failed', c.id, err));
    emitBoardEvent(event, c.id, payload, ctx);
  };

  const hasActions = boardActions.length > 0 || rows.some((r) => (r.actions || []).length > 0);

  return (
    <div
      className="overflow-x-auto rounded-lg border border-gray-200 dark:border-gray-700"
      data-addon-table={c.id}
      {...(!gridEnhancerEnabled ? { 'data-grid-enhancer-ignore': 'true' } : {})}
    >
      <table
        className="min-w-full text-sm"
        {...(gridEnhancerEnabled
          ? { 'data-grid-key': `addon-table-${c.addonKey || 'ui'}-${c.id}` }
          : {})}
      >
        <thead className="bg-gray-50 dark:bg-gray-900/50 text-left text-xs uppercase text-gray-500 dark:text-gray-400">
          <tr>
            <th className="px-2 py-2 w-8" data-column-key="__select" />
            {columns.map((col) => (
              <th
                key={col.id}
                className="px-3 py-2 font-semibold"
                style={{ width: col.width }}
                data-column-key={col.id}
              >
                {col.label}
              </th>
            ))}
            {hasActions && (
              <th
                className="px-3 py-2 font-semibold text-right w-[1%] whitespace-nowrap"
                data-column-key="__actions"
              >
                Actions
              </th>
            )}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const actions = asRowActions(row.actions?.length ? row.actions : boardActions);
            return (
              <tr
                key={row.id}
                className="border-t border-gray-100 dark:border-gray-800 hover:bg-gray-50 dark:hover:bg-gray-800/50 cursor-pointer"
                onClick={() => fire('table:rowClick', { rowId: row.id, itemId: row.id, row, rows })}
              >
                <td className="px-2 py-2" data-column-key="__select">
                  <input
                    type="checkbox"
                    checked={selected.includes(row.id)}
                    onClick={(e) => e.stopPropagation()}
                    onChange={(e) => {
                      const next = e.target.checked
                        ? [...selected, row.id]
                        : selected.filter((id) => id !== row.id);
                      setSelected(next);
                      fire('table:selectionChange', { selectedIds: next, rows });
                    }}
                  />
                </td>
                {columns.map((col) => (
                  <td
                    key={col.id}
                    className="px-3 py-2 text-gray-800 dark:text-gray-200"
                    data-column-key={col.id}
                  >
                    {String(row.cells?.[col.id] ?? '')}
                  </td>
                ))}
                {hasActions && (
                  <td className="px-3 py-2 text-right" data-column-key="__actions">
                    <AddonBoardRowActions
                      actions={actions}
                      className="inline-flex items-center justify-end gap-1"
                      onAction={(actionId) =>
                        fire('table:rowAction', {
                          actionId,
                          rowId: row.id,
                          itemId: row.id,
                          row,
                          rows,
                        })
                      }
                    />
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
      {rows.length === 0 && (
        <p className="text-sm text-gray-500 dark:text-gray-400 p-3">No rows</p>
      )}
    </div>
  );
}
