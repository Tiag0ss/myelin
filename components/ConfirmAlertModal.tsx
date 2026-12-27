'use client';

import { ReactNode } from 'react';
import { MessageBox } from '@tiag0ss/tsui';
import { useI18n } from '@/lib/i18n/provider';

interface ConfirmAlertModalProps {
  isOpen: boolean;
  type: 'confirm' | 'alert';
  title: string;
  message: ReactNode;
  onClose: () => void;
  onConfirm?: () => void;
  cancelLabel?: string;
  confirmLabel?: string;
  alertLabel?: string;
  confirmVariant?: 'primary' | 'danger';
  preserveLineBreaks?: boolean;
}

export default function ConfirmAlertModal({
  isOpen,
  type,
  title,
  message,
  onClose,
  onConfirm,
  cancelLabel,
  confirmLabel,
  alertLabel,
  confirmVariant = 'danger',
  preserveLineBreaks = false,
}: ConfirmAlertModalProps) {
  const { t } = useI18n();
  const resolvedCancel = cancelLabel ?? t('common.cancel');
  const resolvedConfirm = confirmLabel ?? t('common.delete');
  const resolvedAlert = alertLabel ?? t('common.ok');
  const isConfirm = type === 'confirm';
  const body =
    preserveLineBreaks && typeof message === 'string' ? (
      <span className="whitespace-pre-line">{message}</span>
    ) : (
      message
    );

  return (
    <MessageBox
      open={isOpen}
      type={isConfirm ? 'confirm' : 'information'}
      title={title}
      message={body}
      confirmLabel={isConfirm ? resolvedConfirm : resolvedAlert}
      cancelLabel={resolvedCancel}
      danger={isConfirm && confirmVariant === 'danger'}
      onAction={(action) => {
        if (action === 'yes' || action === 'ok') {
          if (isConfirm) {
            onConfirm?.();
          } else {
            onClose();
          }
          return;
        }
        onClose();
      }}
    />
  );
}
