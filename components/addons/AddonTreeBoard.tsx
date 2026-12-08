'use client';

import { useEffect, useMemo, useState } from 'react';
import type { AddonContext, ContributionDef } from '@/lib/addons/contributionRegistry';
import type { AddonTreeItem } from '@/lib/addons/boardTypes';
import { buildAddonTreeForest, type AddonTreeNode } from '@/lib/addons/addonTreeLayout';
import { emitBoardEvent } from '@/lib/addons/boardEvents';
import { runWithAddonKey } from '@/lib/addons/apiClient';
import { ChevronDown, ChevronRight } from 'lucide-react';

type Props = { contribution: ContributionDef; ctx: AddonContext };

function asTreeItems(raw: unknown): AddonTreeItem[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((i) => i && typeof i === 'object' && (i as AddonTreeItem).id)
    .map((i) => {
      const item = i as AddonTreeItem & { title?: string };
      return {
        id: String(item.id),
        label: String(item.label ?? item.title ?? item.id),
        subtitle: item.subtitle,
        parentId: item.parentId ?? null,
        expanded: item.expanded,
        color: item.color,
        badge: item.badge,
        meta: item.meta,
      };
    });
}

export default function AddonTreeBoard({ contribution: c, ctx }: Props) {
  const [items, setItems] = useState<AddonTreeItem[]>(() => asTreeItems(c.items));
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set());

  useEffect(() => {
    const next = asTreeItems(c.items);
    setItems(next);
    setCollapsed((prev) => {
      const init = new Set(prev);
      for (const item of next) {
        if (item.expanded === false) init.add(item.id);
        else if (item.expanded === true) init.delete(item.id);
      }
      return init;
    });
  }, [c.items]);

  const forest = useMemo(() => buildAddonTreeForest(items), [items]);

  const fire = (event: 'tree:select' | 'tree:toggle', payload: Record<string, unknown>) => {
    void Promise.resolve(
      runWithAddonKey(c.addonKey, () => {
        if (event === 'tree:select') c.onItemClick?.(ctx, payload);
        c.onChange?.(ctx, { type: event, ...payload });
      })
    ).catch((err) => console.error('[MyelinAddon] tree handler failed', c.id, err));
    emitBoardEvent(event, c.id, payload, ctx);
  };

  const toggle = (node: AddonTreeNode) => {
    const wasCollapsed = collapsed.has(node.id);
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (wasCollapsed) next.delete(node.id);
      else next.add(node.id);
      return next;
    });
    fire('tree:toggle', {
      itemId: node.id,
      expanded: wasCollapsed,
      item: node,
      items,
    });
  };

  const select = (node: AddonTreeNode) => {
    setSelectedId(node.id);
    fire('tree:select', { itemId: node.id, item: node, items });
  };

  const renderNode = (node: AddonTreeNode, depth: number) => {
    const hasKids = node.children.length > 0;
    const isCollapsed = collapsed.has(node.id);
    const selected = selectedId === node.id;
    return (
      <li key={node.id}>
        <div
          className={`flex items-center gap-1 rounded-md px-2 py-1.5 text-sm cursor-pointer ${
            selected
              ? 'bg-blue-50 dark:bg-blue-950/40 text-blue-900 dark:text-blue-100'
              : 'hover:bg-gray-50 dark:hover:bg-gray-800/60 text-gray-800 dark:text-gray-200'
          }`}
          style={{ paddingLeft: 8 + depth * 16 }}
          onClick={() => select(node)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              select(node);
            }
          }}
          role="treeitem"
          aria-selected={selected}
          aria-expanded={hasKids ? !isCollapsed : undefined}
          tabIndex={0}
        >
          {hasKids ? (
            <button
              type="button"
              className="p-0.5 rounded hover:bg-gray-200 dark:hover:bg-gray-700 shrink-0"
              aria-label={isCollapsed ? 'Expand' : 'Collapse'}
              onClick={(e) => {
                e.stopPropagation();
                toggle(node);
              }}
            >
              {isCollapsed ? (
                <ChevronRight className="h-3.5 w-3.5" aria-hidden />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" aria-hidden />
              )}
            </button>
          ) : (
            <span className="w-4 shrink-0" />
          )}
          {node.color ? (
            <span
              className="inline-block w-2 h-2 rounded-full shrink-0"
              style={{ background: node.color }}
              aria-hidden
            />
          ) : null}
          <span className="min-w-0 flex-1 truncate font-medium">{node.label}</span>
          {node.subtitle ? (
            <span className="text-xs text-gray-500 dark:text-gray-400 truncate max-w-[40%]">
              {node.subtitle}
            </span>
          ) : null}
          {node.badge ? (
            <span className="text-[10px] px-1.5 py-0.5 rounded bg-gray-100 dark:bg-gray-700 shrink-0">
              {node.badge}
            </span>
          ) : null}
        </div>
        {hasKids && !isCollapsed ? (
          <ul role="group">{node.children.map((child) => renderNode(child, depth + 1))}</ul>
        ) : null}
      </li>
    );
  };

  return (
    <div
      className="rounded-lg border border-gray-200 dark:border-gray-700 overflow-hidden"
      data-addon-tree={c.id}
    >
      {forest.length === 0 ? (
        <p className="text-sm text-gray-500 dark:text-gray-400 p-3">No items</p>
      ) : (
        <ul role="tree" className="py-1">
          {forest.map((node) => renderNode(node, 0))}
        </ul>
      )}
    </div>
  );
}
