export const MANUAL_START_SLUG = 'start';

export type ManualNoteMeta = {
  slug: string;
  title: string;
  folder: string | null;
};

export type ManualNavGroup = {
  id: string;
  label: string;
  notes: ManualNoteMeta[];
};

const FOLDER_LABELS: Record<string, string> = {
  '01-getting-started': 'Getting started',
  '02-settings': 'Settings',
  '03-modules': 'Modules',
  '04-workflows': 'Workflows',
  '05-reference': 'Reference',
  '06-install-and-ops': 'Install and ops',
  '07-companions': 'Companions',
  '08-ai-assistant': 'AI assistant',
};

const SAFE_SLUG = /^[a-zA-Z0-9][a-zA-Z0-9/_-]*$/;
const SAFE_MEDIA = /^[a-zA-Z0-9][a-zA-Z0-9._-]*\.(png|jpe?g|gif|webp|svg)$/i;

export function isSafeManualSlug(slug: string): boolean {
  if (!slug || slug.includes('..') || slug.startsWith('/') || slug.includes('\\')) return false;
  return SAFE_SLUG.test(slug);
}

export function isSafeMediaFileName(name: string): boolean {
  return SAFE_MEDIA.test(name) && !name.includes('..') && !name.includes('/') && !name.includes('\\');
}

export function noteHref(slug: string): string {
  if (!slug || slug === MANUAL_START_SLUG) return '/docs';
  return `/docs/${slug}`;
}

export function slugFromPathSegments(segments: string[] | undefined): string {
  if (!segments || segments.length === 0) return MANUAL_START_SLUG;
  return segments.join('/');
}

export function slugFromDocsPathname(pathname: string): string {
  const clean = (pathname || '').replace(/\/+$/, '') || '/';
  if (clean === '/docs') return MANUAL_START_SLUG;
  if (!clean.startsWith('/docs/')) return MANUAL_START_SLUG;
  const slug = clean.slice('/docs/'.length);
  if (!slug || slug === 'media' || slug.startsWith('media/')) return MANUAL_START_SLUG;
  return slug;
}

export function nextSidebarScrollTop(opts: {
  scrollTop: number;
  containerTop: number;
  containerBottom: number;
  itemTop: number;
  itemBottom: number;
  padding?: number;
}): number {
  const padding = opts.padding ?? 8;
  if (opts.itemTop < opts.containerTop + padding) {
    return Math.max(0, opts.scrollTop - (opts.containerTop + padding - opts.itemTop));
  }
  if (opts.itemBottom > opts.containerBottom - padding) {
    return opts.scrollTop + (opts.itemBottom - (opts.containerBottom - padding));
  }
  return opts.scrollTop;
}

export function titleFromMarkdown(markdown: string, fallback: string): string {
  const match = markdown.match(/^#\s+(.+)$/m);
  return (match?.[1] || fallback).trim();
}

export function folderLabel(folder: string | null): string {
  if (!folder) return 'Overview';
  return FOLDER_LABELS[folder] || folder.replace(/^\d+-/, '').replace(/-/g, ' ');
}

export function groupManualNotes(notes: ManualNoteMeta[]): ManualNavGroup[] {
  const byFolder = new Map<string | null, ManualNoteMeta[]>();
  for (const note of notes) {
    const key = note.folder;
    const list = byFolder.get(key) || [];
    list.push(note);
    byFolder.set(key, list);
  }
  const folders = [...byFolder.keys()].sort((a, b) => {
    if (a === null) return -1;
    if (b === null) return 1;
    return a.localeCompare(b);
  });
  return folders.map((folder) => ({
    id: folder || 'overview',
    label: folderLabel(folder),
    notes: (byFolder.get(folder) || []).slice().sort((a, b) => a.title.localeCompare(b.title)),
  }));
}

export function resolveWikiSlug(rawTarget: string, notes: ManualNoteMeta[]): string | null {
  const cleaned = rawTarget.trim().replace(/\.md$/i, '').replace(/^\/+/, '');
  if (!cleaned) return null;
  if (cleaned === MANUAL_START_SLUG || cleaned.toLowerCase() === 'start') return MANUAL_START_SLUG;
  const exact = notes.find((n) => n.slug === cleaned);
  if (exact) return exact.slug;
  const leaf = cleaned.split('/').pop() || cleaned;
  const matches = notes.filter((n) => n.slug === leaf || n.slug.endsWith(`/${leaf}`));
  if (matches.length === 1) return matches[0].slug;
  return null;
}

const WIKI_RE = /\[\[([^\]|#]+)(?:#[^\]|]*)?(?:\|([^\]]+))?\]\]/g;
const MD_IMAGE_RE = /!\[([^\]]*)\]\(([^)]+)\)/g;

export function rewriteManualMarkdown(
  markdown: string,
  notes: ManualNoteMeta[]
): string {
  let out = markdown.replace(WIKI_RE, (_full, target: string, label?: string) => {
    const slug = resolveWikiSlug(target, notes);
    const text = (label || target).trim();
    if (!slug) return text;
    return `[${text}](${noteHref(slug)})`;
  });

  out = out.replace(MD_IMAGE_RE, (_full, alt: string, src: string) => {
    const file = src.trim().split('/').pop() || '';
    if (!isSafeMediaFileName(file)) return `![${alt}](${src})`;
    return `![${alt}](/docs/media/${file})`;
  });

  return out;
}

export function mediaFileFromHref(src: string): string | null {
  const file = src.trim().split('/').pop() || '';
  return isSafeMediaFileName(file) ? file : null;
}
