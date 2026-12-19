import ManualArticle from '@/app/docs/_components/ManualArticle';
import { listManualNotes, readManualNote } from '@/lib/docs/manualFs.server';
import { renderManualHtml } from '@/lib/docs/renderManualMarkdown';

type Props = {
  slug: string;
};

export default function ManualPageShell({ slug }: Props) {
  const notes = listManualNotes();
  const note = readManualNote(slug);

  if (!note) {
    return (
      <p className="text-sm text-gray-600 dark:text-gray-300">This manual page was not found.</p>
    );
  }

  const html = renderManualHtml(note.markdown, notes);

  return (
    <main className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm dark:border-gray-700 dark:bg-gray-800">
      <ManualArticle html={html} />
    </main>
  );
}
