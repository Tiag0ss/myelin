import {
  addonUiTabButtonClass,
  resolveAddonUiTabsActiveId,
} from '@/lib/addons/uiTabs';

describe('resolveAddonUiTabsActiveId', () => {
  const tabs = [
    { id: 'a', label: 'A' },
    { id: 'b', label: 'B' },
    { id: 'c', label: 'C', disabled: true },
  ];

  it('returns null for empty tabs', () => {
    expect(resolveAddonUiTabsActiveId([])).toBeNull();
  });

  it('prefers the requested enabled tab', () => {
    expect(resolveAddonUiTabsActiveId(tabs, 'b')).toBe('b');
  });

  it('falls back when preferred is disabled or missing', () => {
    expect(resolveAddonUiTabsActiveId(tabs, 'c')).toBe('a');
    expect(resolveAddonUiTabsActiveId(tabs, 'missing')).toBe('a');
  });

  it('uses first enabled when no preferred', () => {
    expect(resolveAddonUiTabsActiveId([{ id: 'x', disabled: true }, { id: 'y' }])).toBe(
      'y'
    );
  });
});

describe('addonUiTabButtonClass', () => {
  it('marks active and disabled states', () => {
    expect(addonUiTabButtonClass(true)).toContain('bg-[var(--pm-surface-2)]');
    expect(addonUiTabButtonClass(false, true)).toContain('opacity-40');
  });
});
