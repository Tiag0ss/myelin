import { notFound } from 'next/navigation';
import ManualPageShell from '@/app/docs/_components/ManualPageShell';
import { slugFromPathSegments } from '@/lib/docs/manualCatalog';
import { readManualNote } from '@/lib/docs/manualFs.server';

type Props = {
  params: Promise<{ slug: string[] }>;
};

export default async function DocsNotePage({ params }: Props) {
  const { slug } = await params;
  const noteSlug = slugFromPathSegments(slug);
  if (!readManualNote(noteSlug)) notFound();
  return <ManualPageShell slug={noteSlug} />;
}
