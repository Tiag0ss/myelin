'use client';

import ManualNav from '@/app/docs/_components/ManualNav';
import { slugFromDocsPathname, type ManualNavGroup } from '@/lib/docs/manualCatalog';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';

type Props = {
  groups: ManualNavGroup[];
  children: ReactNode;
};

export default function DocsManualFrame({ groups, children }: Props) {
  const pathname = usePathname() || '/docs';
  const activeSlug = slugFromDocsPathname(pathname);

  return (
    <div className="w-full px-4 py-6 sm:px-6">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:order-2 lg:col-span-9">{children}</div>
        <aside className="lg:order-1 lg:col-span-3">
          <div
            data-docs-nav-scroll=""
            className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm dark:border-gray-700 dark:bg-gray-800 lg:sticky lg:top-20 lg:max-h-[calc(100vh-6rem)] lg:overflow-y-auto"
          >
            <h2 className="mb-3 text-lg font-semibold text-gray-900 dark:text-white">Contents</h2>
            <ManualNav groups={groups} activeSlug={activeSlug} />
          </div>
        </aside>
      </div>
    </div>
  );
}
