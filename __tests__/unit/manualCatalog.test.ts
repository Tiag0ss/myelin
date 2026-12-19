import {
  groupManualNotes,
  isSafeManualSlug,
  isSafeMediaFileName,
  nextSidebarScrollTop,
  noteHref,
  resolveWikiSlug,
  rewriteManualMarkdown,
  slugFromDocsPathname,
  slugFromPathSegments,
  titleFromMarkdown,
} from '@/lib/docs/manualCatalog';

const notes = [
  { slug: 'start', title: 'Myelin manual', folder: null },
  { slug: '01-getting-started/choose-your-role', title: 'Choose your role', folder: '01-getting-started' },
  { slug: '03-modules/dashboard', title: 'Dashboard', folder: '03-modules' },
];

describe('manualCatalog', () => {
  it('rejects path traversal slugs', () => {
    expect(isSafeManualSlug('03-modules/dashboard')).toBe(true);
    expect(isSafeManualSlug('../etc/passwd')).toBe(false);
    expect(isSafeManualSlug('media/foo')).toBe(true);
  });

  it('accepts only screenshot file names', () => {
    expect(isSafeMediaFileName('docs-dashboard-overview.png')).toBe(true);
    expect(isSafeMediaFileName('../secret.png')).toBe(false);
    expect(isSafeMediaFileName('note.md')).toBe(false);
  });

  it('maps start to /docs and other notes to nested paths', () => {
    expect(noteHref('start')).toBe('/docs');
    expect(noteHref('03-modules/dashboard')).toBe('/docs/03-modules/dashboard');
    expect(slugFromPathSegments(undefined)).toBe('start');
    expect(slugFromPathSegments(['03-modules', 'dashboard'])).toBe('03-modules/dashboard');
    expect(slugFromDocsPathname('/docs')).toBe('start');
    expect(slugFromDocsPathname('/docs/03-modules/dashboard')).toBe('03-modules/dashboard');
  });

  it('keeps the active sidebar item visible without jumping when it already is', () => {
    expect(
      nextSidebarScrollTop({
        scrollTop: 400,
        containerTop: 80,
        containerBottom: 780,
        itemTop: 200,
        itemBottom: 240,
      })
    ).toBe(400);
    expect(
      nextSidebarScrollTop({
        scrollTop: 0,
        containerTop: 80,
        containerBottom: 780,
        itemTop: 900,
        itemBottom: 940,
      })
    ).toBe(168);
  });

  it('resolves wiki targets by full path or unique leaf', () => {
    expect(resolveWikiSlug('03-modules/dashboard', notes)).toBe('03-modules/dashboard');
    expect(resolveWikiSlug('dashboard', notes)).toBe('03-modules/dashboard');
    expect(resolveWikiSlug('missing', notes)).toBeNull();
  });

  it('rewrites wiki links and relative media images', () => {
    const md = 'See [[03-modules/dashboard|Dashboard]] and ![Dash](../media/docs-dashboard-overview.png).';
    const out = rewriteManualMarkdown(md, notes);
    expect(out).toContain('[Dashboard](/docs/03-modules/dashboard)');
    expect(out).toContain('![Dash](/docs/media/docs-dashboard-overview.png)');
  });

  it('reads the first heading as the note title', () => {
    expect(titleFromMarkdown('# First login\n\nBody', 'fallback')).toBe('First login');
  });

  it('groups notes with overview first', () => {
    const groups = groupManualNotes(notes);
    expect(groups[0].id).toBe('overview');
    expect(groups[1].label).toBe('Getting started');
  });
});
