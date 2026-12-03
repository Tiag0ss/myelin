import {
  filterAddonsByUserAccess,
  isAddonEffectivelyEnabledForUser,
} from '../../server/modules/addons/userAccess';

describe('isAddonEffectivelyEnabledForUser', () => {
  it('defaults to enabled when there is no override', () => {
    expect(isAddonEffectivelyEnabledForUser(null)).toBe(true);
    expect(isAddonEffectivelyEnabledForUser(undefined)).toBe(true);
  });

  it('treats IsEnabled=0 as disabled', () => {
    expect(isAddonEffectivelyEnabledForUser(0)).toBe(false);
    expect(isAddonEffectivelyEnabledForUser(false)).toBe(false);
  });

  it('treats IsEnabled=1 as enabled', () => {
    expect(isAddonEffectivelyEnabledForUser(1)).toBe(true);
    expect(isAddonEffectivelyEnabledForUser(true)).toBe(true);
  });
});

describe('filterAddonsByUserAccess', () => {
  const addons = [
    { addonKey: 'sample-task-panel', name: 'Sample' },
    { addonKey: 'other-addon', name: 'Other' },
  ];

  it('returns all addons when no keys are disabled', () => {
    expect(filterAddonsByUserAccess(addons, new Set())).toEqual(addons);
  });

  it('removes disabled addon keys', () => {
    expect(filterAddonsByUserAccess(addons, new Set(['sample-task-panel']))).toEqual([
      { addonKey: 'other-addon', name: 'Other' },
    ]);
  });
});
