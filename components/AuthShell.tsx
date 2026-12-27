'use client';

import type { ReactNode } from 'react';
import { AuthShell as TsuiAuthShell, ToolbarSelect } from '@tiag0ss/tsui';
import { useI18n } from '@/lib/i18n/provider';
import { LOCALES, LOCALE_LABELS, type Locale } from '@/lib/i18n/config';

export const authLinkClass = 'tsui-link tsui-link-hover';

type AuthShellProps = {
  title: string;
  description?: string;
  companyName?: string;
  companyLogoUrl?: string;
  maxWidthClassName?: string;
  footer?: ReactNode;
  children: ReactNode;
};

export default function AuthShell({
  title,
  description,
  companyName,
  companyLogoUrl,
  maxWidthClassName = 'max-w-md',
  footer,
  children,
}: AuthShellProps) {
  const { t, locale, setLocale } = useI18n();
  const brand = (companyName || '').trim() || 'Myelin';

  return (
    <div className="relative">
      <div className="absolute right-4 top-4 z-10 sm:right-6 sm:top-6">
        <label className="sr-only" htmlFor="auth-locale-select">
          {t('chrome.language')}
        </label>
        <ToolbarSelect
          id="auth-locale-select"
          value={locale}
          onChange={(e) => setLocale(e.target.value as Locale)}
          aria-label={t('chrome.language')}
        >
          {LOCALES.map((l) => (
            <option key={l} value={l}>
              {LOCALE_LABELS[l]}
            </option>
          ))}
        </ToolbarSelect>
      </div>
      <div className={maxWidthClassName === 'max-w-md' ? undefined : `mx-auto ${maxWidthClassName}`}>
        <TsuiAuthShell
          title={title}
          description={description}
          brand={brand}
          logoUrl={companyLogoUrl}
          footer={footer}
        >
          {children}
        </TsuiAuthShell>
      </div>
    </div>
  );
}
