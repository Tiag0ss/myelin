import {
  resolveAddonBoardActionDisplay,
  resolveAddonBoardActionIcon,
} from '@/lib/addons/addonBoardIcons';

describe('addonBoardIcons', () => {
  it('resolves allowlisted icons and aliases', () => {
    expect(resolveAddonBoardActionIcon('Pencil')).toBeTruthy();
    expect(resolveAddonBoardActionIcon('Edit')).toBeTruthy();
    expect(resolveAddonBoardActionIcon('Trash2')).toBeTruthy();
    expect(resolveAddonBoardActionIcon('Delete')).toBeTruthy();
    expect(resolveAddonBoardActionIcon('NotARealIcon')).toBeNull();
  });

  it('defaults display to icon when icon resolves, else text', () => {
    expect(resolveAddonBoardActionDisplay({ id: 'e', label: 'Edit', icon: 'Pencil' })).toBe(
      'icon'
    );
    expect(resolveAddonBoardActionDisplay({ id: 'o', label: 'Open' })).toBe('text');
    expect(
      resolveAddonBoardActionDisplay({ id: 'e', label: 'Edit', icon: 'Pencil', display: 'both' })
    ).toBe('both');
  });
});
