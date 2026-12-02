'use client';

import { useI18n } from '@/lib/i18n/provider';
/* Migrated into AppShell — Navbar removed; chrome from AuthenticatedAppGate */
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import AddonPageChrome from '@/components/addons/AddonPageChrome';

/** Legacy route — redirects to the Reporting hub Extract tab. */
export default function ReportsRedirectPage() {
  const { t } = useI18n();
  const router = useRouter();
  useEffect(() => {
    router.replace('/reporting?tab=extract');
  }, [router]);

  return (
    <div className="w-full space-y-3 p-4">
      <AddonPageChrome target="reports.page" />
      <div className="flex items-center justify-center text-gray-600 dark:text-gray-300">
        {t('lit.redirectingToReporting')}
      </div>
    </div>
  );
}
