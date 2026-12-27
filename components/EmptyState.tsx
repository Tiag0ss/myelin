'use client';

import type { ReactNode } from 'react';
import { EmptyState as TsuiEmptyState } from '@tiag0ss/tsui';
import { Inbox } from 'lucide-react';

interface EmptyStateAction {
  label: string;
  onClick: () => void;
}

interface EmptyStateProps {
  /** Lucide node preferred; string emoji still accepted for legacy call sites */
  icon?: ReactNode;
  title: string;
  message: string;
  primaryAction?: EmptyStateAction;
  secondaryAction?: EmptyStateAction;
  className?: string;
}

export default function EmptyState({
  icon,
  title,
  message,
  primaryAction,
  secondaryAction,
  className = '',
}: EmptyStateProps) {
  const resolvedIcon =
    icon === undefined ? (
      <Inbox size={40} strokeWidth={1.5} aria-hidden />
    ) : typeof icon === 'string' ? (
      <span className="text-5xl" aria-hidden>
        {icon}
      </span>
    ) : (
      icon
    );

  return (
    <div className={className}>
      <TsuiEmptyState
        icon={resolvedIcon}
        title={title}
        message={message}
        primaryAction={primaryAction}
        secondaryAction={secondaryAction}
      />
    </div>
  );
}
