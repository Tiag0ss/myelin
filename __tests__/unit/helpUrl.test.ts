import {
  DEFAULT_USER_MANUAL_HREF,
  resolveUserManualLink,
} from '../../lib/helpUrl';

describe('resolveUserManualLink', () => {
  it('falls back to /docs when empty or whitespace', () => {
    expect(resolveUserManualLink(undefined)).toEqual({
      href: DEFAULT_USER_MANUAL_HREF,
      external: false,
    });
    expect(resolveUserManualLink('')).toEqual({
      href: DEFAULT_USER_MANUAL_HREF,
      external: false,
    });
    expect(resolveUserManualLink('   ')).toEqual({
      href: DEFAULT_USER_MANUAL_HREF,
      external: false,
    });
  });

  it('treats http(s) URLs as external', () => {
    expect(resolveUserManualLink('https://docs.example.com/help')).toEqual({
      href: 'https://docs.example.com/help',
      external: true,
    });
    expect(resolveUserManualLink('http://intranet/manual')).toEqual({
      href: 'http://intranet/manual',
      external: true,
    });
  });

  it('keeps same-origin absolute paths internal', () => {
    expect(resolveUserManualLink('/custom-docs')).toEqual({
      href: '/custom-docs',
      external: false,
    });
  });

  it('rejects non-url strings and falls back', () => {
    expect(resolveUserManualLink('not a url')).toEqual({
      href: DEFAULT_USER_MANUAL_HREF,
      external: false,
    });
    expect(resolveUserManualLink('javascript:alert(1)')).toEqual({
      href: DEFAULT_USER_MANUAL_HREF,
      external: false,
    });
  });
});
