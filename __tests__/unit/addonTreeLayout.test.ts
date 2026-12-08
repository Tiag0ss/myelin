import { buildAddonTreeForest, collectAddonTreeDescendantIds } from '@/lib/addons/addonTreeLayout';

describe('addonTreeLayout', () => {
  it('builds a forest from parentId links', () => {
    const forest = buildAddonTreeForest([
      { id: 'root', label: 'Root' },
      { id: 'a', label: 'A', parentId: 'root' },
      { id: 'b', label: 'B', parentId: 'root' },
      { id: 'a1', label: 'A1', parentId: 'a' },
      { id: 'orphan', label: 'Orphan', parentId: 'missing' },
    ]);
    expect(forest.map((n) => n.id).sort()).toEqual(['orphan', 'root']);
    const root = forest.find((n) => n.id === 'root')!;
    expect(root.children.map((c) => c.id).sort()).toEqual(['a', 'b']);
    expect(root.children.find((c) => c.id === 'a')!.children.map((c) => c.id)).toEqual(['a1']);
  });

  it('collects descendant ids', () => {
    const items = [
      { id: 'root', label: 'Root' },
      { id: 'a', label: 'A', parentId: 'root' },
      { id: 'a1', label: 'A1', parentId: 'a' },
      { id: 'b', label: 'B', parentId: 'root' },
    ];
    expect(collectAddonTreeDescendantIds('root', items).sort()).toEqual(['a', 'a1', 'b']);
    expect(collectAddonTreeDescendantIds('a', items)).toEqual(['a1']);
  });
});
