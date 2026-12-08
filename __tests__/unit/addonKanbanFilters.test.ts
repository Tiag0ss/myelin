import {
  filterAddonKanbanItems,
  initialAddonKanbanFilterValues,
  itemMatchesAddonKanbanFilters,
} from '@/lib/addons/addonKanbanFilters';
import type { AddonKanbanItem } from '@/lib/addons/boardTypes';

const items: AddonKanbanItem[] = [
  {
    id: '1',
    columnId: 'open',
    title: 'Vendor delay',
    subtitle: 'Logistics',
    badge: 'High',
    meta: { assignee: 'Ada', owner: 'Ada', flagged: true },
  },
  {
    id: '2',
    columnId: 'watching',
    title: 'Scope creep',
    meta: { assignee: 'Bob', owner: 'Bob' },
  },
  {
    id: '3',
    columnId: 'open',
    title: 'API quota',
    badge: 'Low',
    meta: { assignee: 'Ada' },
  },
];

describe('addonKanbanFilters', () => {
  it('initializes default filter values', () => {
    expect(
      initialAddonKanbanFilterValues([
        { id: 'q', label: 'Search', type: 'search' },
        { id: 'owner', label: 'Owner', type: 'select', options: [] },
        { id: 'tags', label: 'Tags', type: 'multiselect', options: [] },
        { id: 'flag', label: 'Flagged', type: 'toggle' },
      ])
    ).toEqual({ q: '', owner: null, tags: [], flag: false });
  });

  it('matches search across title/subtitle/badge', () => {
    const filters = [{ id: 'q', label: 'Search', type: 'search' as const }];
    expect(itemMatchesAddonKanbanFilters(items[0], filters, { q: 'logistics' })).toBe(true);
    expect(itemMatchesAddonKanbanFilters(items[1], filters, { q: 'logistics' })).toBe(false);
  });

  it('matches select on meta field and ignores empty', () => {
    const filters = [
      { id: 'owner', label: 'Owner', type: 'select' as const, field: 'meta.assignee' },
    ];
    expect(filterAddonKanbanItems(items, filters, { owner: null }).map((i) => i.id)).toEqual([
      '1',
      '2',
      '3',
    ]);
    expect(filterAddonKanbanItems(items, filters, { owner: 'Ada' }).map((i) => i.id)).toEqual([
      '1',
      '3',
    ]);
  });

  it('leaves event-only filters inactive for host matching', () => {
    const filters = [{ id: 'ext', label: 'External', type: 'select' as const }];
    expect(itemMatchesAddonKanbanFilters(items[0], filters, { ext: 'anything' })).toBe(true);
  });
});
