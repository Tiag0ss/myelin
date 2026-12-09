import {
  contributionTabId,
  filterTabContributions,
  isAddonNestedTab,
} from '@/lib/addons/nestedPageTabs';
import type { ContributionDef } from '@/lib/addons/contributionRegistry';

function tab(partial: Partial<ContributionDef> & Pick<ContributionDef, 'id'>): ContributionDef {
  return {
    target: 'organization.detail',
    region: 'tab.statuses',
    type: 'tab',
    ...partial,
  } as ContributionDef;
}

describe('nestedPageTabs', () => {
  it('prefers tabId over id for the PageTabs key', () => {
    expect(contributionTabId(tab({ id: 'addon.a', tabId: 'custom' }))).toBe('custom');
    expect(contributionTabId(tab({ id: 'addon.b' }))).toBe('addon.b');
  });

  it('keeps only type:tab contributions', () => {
    const items = [
      tab({ id: 'a', type: 'tab' }),
      { ...tab({ id: 'b' }), type: 'panel' as const },
    ];
    expect(filterTabContributions(items).map((c) => c.id)).toEqual(['a']);
  });

  it('detects when the active id is an addon nested tab', () => {
    const addonTabs = [tab({ id: 'addon.x', tabId: 'extra' })];
    expect(isAddonNestedTab(addonTabs, 'extra')).toBe(true);
    expect(isAddonNestedTab(addonTabs, 'project')).toBe(false);
  });
});
