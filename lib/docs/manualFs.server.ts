import fs from 'fs';
import path from 'path';
import {
  MANUAL_START_SLUG,
  isSafeManualSlug,
  titleFromMarkdown,
  type ManualNoteMeta,
} from './manualCatalog';

const SKIP_RELATIVE = new Set(['media/README.md']);

export function resolveManualRoot(): string | null {
  const candidates = [
    path.join(process.cwd(), 'docs/synapse-myelin-manual'),
    path.join(process.cwd(), '../docs/synapse-myelin-manual'),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate) && fs.statSync(candidate).isDirectory()) {
      return candidate;
    }
  }
  return null;
}

function walkMarkdown(root: string, dir: string, acc: string[]) {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'media') continue;
      walkMarkdown(root, full, acc);
      continue;
    }
    if (!entry.name.endsWith('.md')) continue;
    const rel = path.relative(root, full).replace(/\\/g, '/');
    if (SKIP_RELATIVE.has(rel)) continue;
    acc.push(rel);
  }
}

export function listManualNotes(): ManualNoteMeta[] {
  const root = resolveManualRoot();
  if (!root) return [];
  const files: string[] = [];
  walkMarkdown(root, root, files);
  return files
    .map((rel) => {
      const slug = rel.replace(/\.md$/i, '');
      const markdown = fs.readFileSync(path.join(root, rel), 'utf8');
      const folder = slug.includes('/') ? slug.split('/')[0] : null;
      return {
        slug,
        title: titleFromMarkdown(markdown, slug.split('/').pop() || slug),
        folder,
      };
    })
    .sort((a, b) => a.slug.localeCompare(b.slug));
}

export function readManualNote(slug: string): { slug: string; title: string; markdown: string } | null {
  const root = resolveManualRoot();
  if (!root) return null;
  const normalized = slug === '' ? MANUAL_START_SLUG : slug;
  if (!isSafeManualSlug(normalized)) return null;
  const filePath = path.resolve(root, `${normalized}.md`);
  const resolvedRoot = path.resolve(root);
  if (!filePath.startsWith(resolvedRoot + path.sep)) return null;
  if (!fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) return null;
  const markdown = fs.readFileSync(filePath, 'utf8');
  return {
    slug: normalized,
    title: titleFromMarkdown(markdown, normalized),
    markdown,
  };
}

export function readManualMedia(fileName: string): { bytes: Buffer; contentType: string } | null {
  const root = resolveManualRoot();
  if (!root) return null;
  const mediaDir = path.resolve(root, 'media');
  const filePath = path.resolve(mediaDir, fileName);
  if (!filePath.startsWith(mediaDir + path.sep)) return null;
  if (!fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) return null;
  const ext = path.extname(fileName).toLowerCase();
  const contentType =
    ext === '.png'
      ? 'image/png'
      : ext === '.jpg' || ext === '.jpeg'
        ? 'image/jpeg'
        : ext === '.gif'
          ? 'image/gif'
          : ext === '.webp'
            ? 'image/webp'
            : ext === '.svg'
              ? 'image/svg+xml'
              : 'application/octet-stream';
  return { bytes: fs.readFileSync(filePath), contentType };
}

export function manualMediaExists(fileName: string): boolean {
  const root = resolveManualRoot();
  if (!root) return false;
  const filePath = path.resolve(root, 'media', fileName);
  return fs.existsSync(filePath) && fs.statSync(filePath).isFile();
}
