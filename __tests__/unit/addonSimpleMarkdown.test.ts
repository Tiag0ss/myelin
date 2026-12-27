import {
  badgeVariantClass,
  buttonVariantClass,
  escapeHtml,
  renderSimpleMarkdown,
} from '@/lib/addons/simpleMarkdown';
import { KNOWN_CONTRIBUTION_TYPES } from '@/lib/addons/constants';

describe('addon simpleMarkdown + contribution types', () => {
  it('escapes HTML before formatting', () => {
    expect(escapeHtml('<script>')).toBe('&lt;script&gt;');
    const html = renderSimpleMarkdown('**ok** <b>x</b>');
    expect(html).toContain('<strong>ok</strong>');
    expect(html).not.toContain('<b>');
    expect(html).toContain('&lt;b&gt;');
  });

  it('renders links, emphasis, code, and newlines', () => {
    const html = renderSimpleMarkdown('See [docs](https://example.com) and `code`\nline');
    expect(html).toContain('href="https://example.com"');
    expect(html).toContain('<code');
    expect(html).toContain('<br />');
  });

  it('maps button and badge variants', () => {
    expect(buttonVariantClass('danger')).toContain('bg-red-600');
    expect(buttonVariantClass('secondary')).toContain('bg-gray-200');
    expect(buttonVariantClass(undefined)).toContain('bg-blue-600');
    expect(badgeVariantClass('danger')).toContain('bg-red-100');
  });

  it('includes the expanded contribution type set', () => {
    const types = KNOWN_CONTRIBUTION_TYPES as readonly string[];
    for (const t of [
      'help',
      'heading',
      'divider',
      'link',
      'number',
      'date',
      'datetime',
      'radio',
      'badge',
      'file',
      'multiselect',
      'markdown',
      'json',
      'button',
      'tsui',
      'panel',
    ]) {
      expect(types).toContain(t);
    }
  });
});
