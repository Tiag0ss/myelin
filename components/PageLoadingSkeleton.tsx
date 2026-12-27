'use client';

import { PageLoadingSkeleton as TsuiPageLoadingSkeleton } from '@tiag0ss/tsui';
import { useI18n } from '@/lib/i18n/provider';

/** In-page loading placeholder — keeps AppShell chrome visible (no full-screen blank). */
export default function PageLoadingSkeleton({
  className = '',
}: {
  className?: string;
}) {
  const { t } = useI18n();

  return (
    <div className={`w-full ${className}`.trim()} aria-label={t('lit.loading')}>
      <TsuiPageLoadingSkeleton />
    </div>
  );
}
