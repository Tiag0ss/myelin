import DocsManualFrame from '@/app/docs/_components/DocsManualFrame';
import DocsChrome from '@/components/DocsChrome';
import ScrollToTopButton from '@/components/ScrollToTopButton';
import AddonPageChrome from '@/components/addons/AddonPageChrome';
import { groupManualNotes } from '@/lib/docs/manualCatalog';
import { listManualNotes } from '@/lib/docs/manualFs.server';
import type { ReactNode } from 'react';

export default function DocsLayout({ children }: { children: ReactNode }) {
  const groups = groupManualNotes(listManualNotes());

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900">
      <DocsChrome />
      <AddonPageChrome target="docs.page" />
      <DocsManualFrame groups={groups}>{children}</DocsManualFrame>
      <ScrollToTopButton />
    </div>
  );
}
