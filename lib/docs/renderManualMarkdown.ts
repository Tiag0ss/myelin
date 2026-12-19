import { marked } from 'marked';
import sanitizeHtml from 'sanitize-html';
import { rewriteManualMarkdown, type ManualNoteMeta } from './manualCatalog';

const MANUAL_HTML_OPTIONS: sanitizeHtml.IOptions = {
  allowedTags: [
    'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
    'p', 'br', 'strong', 'b', 'em', 'i', 'u', 's', 'del',
    'ul', 'ol', 'li',
    'blockquote', 'pre', 'code',
    'span', 'a',
    'table', 'thead', 'tbody', 'tr', 'th', 'td',
    'img', 'hr', 'div',
  ],
  allowedAttributes: {
    a: ['href', 'title'],
    img: ['src', 'alt', 'title', 'width', 'height'],
    code: ['class'],
    pre: ['class'],
    div: ['class'],
    span: ['class'],
    th: ['align'],
    td: ['align'],
  },
  allowedSchemes: ['http', 'https', 'mailto'],
  allowedSchemesByTag: {
    img: ['http', 'https'],
  },
  allowProtocolRelative: false,
};

marked.setOptions({ gfm: true, breaks: false });

export function renderManualHtml(markdown: string, notes: ManualNoteMeta[]): string {
  const rewritten = rewriteManualMarkdown(markdown, notes);
  const html = marked.parse(rewritten, { async: false }) as string;
  return sanitizeHtml(html, MANUAL_HTML_OPTIONS);
}
