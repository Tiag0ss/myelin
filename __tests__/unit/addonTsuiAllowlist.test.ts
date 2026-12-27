import {
  ADDON_TSUI_COMPONENTS,
  isAddonTsuiComponent,
  listAddonTsuiComponents,
  normalizeAddonTsuiNode,
  sanitizeAddonTsuiProps,
} from '@/lib/addons/tsuiAllowlist';
import { KNOWN_CONTRIBUTION_TYPES } from '@/lib/addons/constants';

describe('addon TSUI allowlist', () => {
  it('exposes form and overlay components and excludes host shell mutators', () => {
    expect(isAddonTsuiComponent('FloatLabel')).toBe(true);
    expect(isAddonTsuiComponent('TextBox')).toBe(true);
    expect(isAddonTsuiComponent('SearchableSelect')).toBe(true);
    expect(isAddonTsuiComponent('Banner')).toBe(true);
    expect(isAddonTsuiComponent('ThemeProvider')).toBe(false);
    expect(isAddonTsuiComponent('Sidebar')).toBe(false);
    expect(listAddonTsuiComponents()).toEqual([...ADDON_TSUI_COMPONENTS]);
  });

  it('strips unsafe React props from addon trees', () => {
    expect(
      sanitizeAddonTsuiProps({
        label: 'Title',
        dangerouslySetInnerHTML: { __html: '<b>x</b>' },
        ref: () => undefined,
        onChange: 'keep-fn-name',
      })
    ).toEqual({ label: 'Title', onChange: 'keep-fn-name' });
  });

  it('normalizes nested children and array roots', () => {
    const node = normalizeAddonTsuiNode({
      component: 'FloatLabel',
      props: { label: 'Name', dangerouslySetInnerHTML: { __html: 'nope' } },
      children: { component: 'TextBox', props: { placeholder: ' ' } },
    });
    expect(node).toMatchObject({
      component: 'FloatLabel',
      props: { label: 'Name' },
      children: { component: 'TextBox', props: { placeholder: ' ' } },
    });

    const stack = normalizeAddonTsuiNode([
      { component: 'Badge', children: 'Draft' },
      'plain',
    ]);
    expect(stack).toMatchObject({ component: 'Stack' });
  });

  it('adds tsui as a contribution type', () => {
    expect(KNOWN_CONTRIBUTION_TYPES).toContain('tsui');
  });
});
