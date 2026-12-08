import type { AddonTreeItem } from './boardTypes';

export type AddonTreeNode = AddonTreeItem & { children: AddonTreeNode[] };

/** Build a forest from flat parentId links (roots = missing/null parent or unknown parent). */
export function buildAddonTreeForest(items: AddonTreeItem[]): AddonTreeNode[] {
  const byId = new Map<string, AddonTreeNode>();
  for (const item of items) {
    byId.set(item.id, { ...item, children: [] });
  }
  const roots: AddonTreeNode[] = [];
  for (const node of byId.values()) {
    const parentId = node.parentId == null || node.parentId === '' ? null : String(node.parentId);
    if (parentId && byId.has(parentId) && parentId !== node.id) {
      byId.get(parentId)!.children.push(node);
    } else {
      roots.push(node);
    }
  }
  return roots;
}

export function collectAddonTreeDescendantIds(rootId: string, items: AddonTreeItem[]): string[] {
  const kids = new Map<string, string[]>();
  for (const item of items) {
    const p = item.parentId == null || item.parentId === '' ? null : String(item.parentId);
    if (!p) continue;
    const list = kids.get(p) || [];
    list.push(item.id);
    kids.set(p, list);
  }
  const out: string[] = [];
  const stack = [...(kids.get(rootId) || [])];
  while (stack.length) {
    const id = stack.pop()!;
    out.push(id);
    for (const c of kids.get(id) || []) stack.push(c);
  }
  return out;
}
