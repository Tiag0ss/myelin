'use client';

import { Button, Modal } from '@tiag0ss/tsui';
import { useI18n } from '@/lib/i18n/provider';
import type { WhatsNewEntry } from '@/lib/api/whatsNew';

type WhatsNewModalProps = {
  isOpen: boolean;
  mode: 'delta' | 'full';
  currentVersion: string;
  entries: WhatsNewEntry[];
  onClose: () => void;
  /** When true, primary button acknowledges (PATCH) — used for auto delta modal. */
  acknowledgeOnClose?: boolean;
  acknowledging?: boolean;
};

export default function WhatsNewModal({
  isOpen,
  mode,
  currentVersion,
  entries,
  onClose,
  acknowledgeOnClose = false,
  acknowledging = false,
}: WhatsNewModalProps) {
  const { t } = useI18n();

  const title =
    mode === 'full'
      ? t('chrome.whatsNew')
      : t('lit.whatsNewSinceLastVisit');

  const primaryLabel = acknowledgeOnClose
    ? t('lit.whatsNewGotIt')
    : t('common.ok');

  const sorted = [...entries].sort((a, b) => {
    const pa = a.version.split('.').map((n) => parseInt(n, 10) || 0);
    const pb = b.version.split('.').map((n) => parseInt(n, 10) || 0);
    for (let i = 0; i < 3; i += 1) {
      const d = (pb[i] || 0) - (pa[i] || 0);
      if (d !== 0) return d;
    }
    return 0;
  });

  return (
    <Modal
      open={isOpen}
      title={title}
      onClose={onClose}
      size="md"
      closeLabel={t('common.close')}
      footer={
        <Button onClick={onClose} loading={acknowledging} disabled={acknowledging}>
          {acknowledging ? t('lit.whatsNewSaving') : primaryLabel}
        </Button>
      }
    >
      <p className="text-sm text-[var(--pm-muted)]">
        {t('lit.whatsNewCurrentVersion', { version: currentVersion })}
      </p>
      <div className="mt-4 space-y-5">
        {sorted.length === 0 ? (
          <p className="text-sm text-[var(--pm-muted)]">{t('lit.whatsNewEmpty')}</p>
        ) : (
          sorted.map((entry) => (
            <section key={entry.version} className="space-y-2">
              <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                <h4 className="text-sm font-semibold text-[var(--pm-text)]">
                  {entry.version}
                  {entry.title ? ` — ${entry.title}` : ''}
                </h4>
                {entry.date ? (
                  <span className="text-xs text-[var(--pm-muted)]">{entry.date}</span>
                ) : null}
              </div>
              <ul className="list-disc space-y-1 pl-5 text-sm text-[var(--pm-text)]">
                {(entry.items || []).map((item, index) => (
                  <li key={`${entry.version}-${index}`}>{item}</li>
                ))}
              </ul>
            </section>
          ))
        )}
      </div>
    </Modal>
  );
}
