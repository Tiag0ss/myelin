import { renderManualHtml } from '@/lib/docs/renderManualMarkdown';

const notes = [
  { slug: 'start', title: 'Start', folder: null },
  { slug: '03-modules/dashboard', title: 'Dashboard', folder: '03-modules' },
];

describe('renderManualHtml', () => {
  it('renders wiki links as in-app docs hrefs and keeps relative images', () => {
    const html = renderManualHtml(
      '# Title\n\nSee [[03-modules/dashboard|Dashboard]].\n\n![Dash](../media/docs-dashboard-overview.png)\n',
      notes
    );
    expect(html).toContain('href="/docs/03-modules/dashboard"');
    expect(html).toContain('src="/docs/media/docs-dashboard-overview.png"');
    expect(html).toContain('<h1');
  });

  it('strips script tags from markdown', () => {
    const html = renderManualHtml('Hello <script>alert(1)</script>', notes);
    expect(html).not.toContain('<script>');
  });
});
