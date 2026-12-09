import { ADDON_MENU_ICONS, resolveAddonMenuIcon } from '@/lib/addons/addonMenuIcons';

describe('addonMenuIcons', () => {
  it('resolves allowlisted Lucide names', () => {
    expect(resolveAddonMenuIcon('Rocket')).toBe(ADDON_MENU_ICONS.Rocket);
    expect(resolveAddonMenuIcon('Flag')).toBe(ADDON_MENU_ICONS.Flag);
    expect(resolveAddonMenuIcon('Package')).toBe(ADDON_MENU_ICONS.Package);
    expect(resolveAddonMenuIcon('Puzzle')).toBe(ADDON_MENU_ICONS.Puzzle);
  });

  it('falls back to Puzzle for missing or unknown names', () => {
    expect(resolveAddonMenuIcon()).toBe(ADDON_MENU_ICONS.Puzzle);
    expect(resolveAddonMenuIcon(null)).toBe(ADDON_MENU_ICONS.Puzzle);
    expect(resolveAddonMenuIcon('')).toBe(ADDON_MENU_ICONS.Puzzle);
    expect(resolveAddonMenuIcon('NotARealIcon')).toBe(ADDON_MENU_ICONS.Puzzle);
  });

  it('trims whitespace before lookup', () => {
    expect(resolveAddonMenuIcon('  Rocket  ')).toBe(ADDON_MENU_ICONS.Rocket);
  });
});
