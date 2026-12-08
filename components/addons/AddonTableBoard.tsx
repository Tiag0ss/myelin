'use client';

import { useEffect, useState } from 'react';
import type { AddonContext, ContributionDef } from '@/lib/addons/contributionRegistry';
import type { AddonTableColumn, AddonTableRow } from '@/lib/addons/boardTypes';
import { emitBoardEvent } from '@/lib/addons/boardEvents';
import { runWithAddonKey } from '@/lib/addons/apiClient';

type Props = { contribution: ContributionDef; ctx: AddonContext };

export default function AddonTableBoard({ contribution: c, ctx }: Props) {
  const columns = (Array.isArray(c.columns) ? c.columns : []) as AddonTableColumn[];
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
        c.onItemClick?.(ctx, payload);
        c.onChange?.(ctx, payload);
      })
    ).catch((err) => console.error('[MyelinAddon] table handler failed', c.id, err));
    emitBoardEvent(event, c.id, payload, ctx);
  };

  return (
    <div className="overflow-x-auto rounded-lg border border-gray-200 dark:border-gray-700" data-addon-table={c.id}>
      <table className="min-w-full text-sm">
        <thead className="bg-gray-50 dark:bg-gray-900/50 text-left text-xs uppercase text-gray-500 dark:text-gray-400">
          <tr>
            <th className="px-2 py-2 w-8" />
            {columns.map((col) => (
              <th key={col.id} className="px-3 py-2 font-semibold" style={{ width: col.width }}>
                {col.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr
              key={row.id}
              className="border-t border-gray-100 dark:border-gray-800 hover:bg-gray-50 dark:hover:bg-gray-800/50 cursor-pointer"
              onClick={() => fire('table:rowClick', { rowId: row.id, row, rows })}
            >
              <td className="px-2 py-2">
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
                <td key={col.id} className="px-3 py-2 text-gray-800 dark:text-gray-200">
                  {String(row.cells?.[col.id] ?? '')}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {rows.length === 0 && (
        <p className="text-sm text-gray-500 dark:text-gray-400 p-3">No rows</p>
      )}
    </div>
  );
}
