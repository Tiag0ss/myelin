'use client';
import { useI18n } from '@/lib/i18n/provider';

import Link from 'next/link';
import { useAuth } from '@/contexts/AuthContext';

/** Minimal chrome for the in-app `/docs` manual (no AppShell, no legacy Navbar). */
export default function DocsChrome() {
  const { t } = useI18n();

  const { user } = useAuth();

  return (
    <header className="sticky top-0 z-40 w-full border-b border-gray-200 bg-white shadow-sm dark:border-gray-700 dark:bg-gray-800">
      <div className="flex h-14 w-full items-center justify-between gap-3 px-4 sm:px-6">
        <div className="flex min-w-0 items-center gap-4">
          <Link href="/docs" className="truncate text-sm font-semibold text-gray-900 no-underline dark:text-white">
            {t('chrome.userManual')}
          </Link>
          {user && (
            <Link href="/dashboard" className="text-sm text-gray-600 no-underline hover:text-blue-600 dark:text-gray-300 dark:hover:text-blue-400">
              {t('lit.backToApp')}
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
