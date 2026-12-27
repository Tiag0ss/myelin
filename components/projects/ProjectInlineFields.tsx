'use client';
import { useI18n } from '@/lib/i18n/provider';
import {
  InlineDateField as TsuiInlineDateField,
  InlineTextField as TsuiInlineTextField,
  SearchableSelect as TsuiSearchableSelect,
} from '@tiag0ss/tsui';
import React from 'react';

export function InlineTextField({
  value,
  onChange,
  onKeyDown,
  inputRef,
  placeholder,
  autoFocus = false,
  className = '',
}: {
  value: string;
  onChange: (event: React.ChangeEvent<HTMLInputElement>) => void;
  onKeyDown?: (event: React.KeyboardEvent<HTMLInputElement>) => void;
  inputRef?: React.RefObject<HTMLInputElement | null>;
  placeholder?: string;
  autoFocus?: boolean;
  className?: string;
}) {
  return (
    <div className={className}>
      <TsuiInlineTextField
        value={value}
        onChange={onChange}
        onKeyDown={onKeyDown}
        inputRef={inputRef}
        placeholder={placeholder}
        autoFocus={autoFocus}
      />
    </div>
  );
}

export function InlineDateField({
  value,
  onChange,
  className = '',
}: {
  value: string;
  onChange: (event: React.ChangeEvent<HTMLInputElement>) => void;
  onKeyDown?: (event: React.KeyboardEvent<HTMLInputElement>) => void;
  autoFocus?: boolean;
  className?: string;
}) {
  return (
    <div className={className}>
      <TsuiInlineDateField value={value} onChange={onChange} />
    </div>
  );
}

export function SearchableSelect({
  value,
  onChange,
  options,
  placeholder,
  emptyMessage,
  className = '',
}: {
  value: number | undefined;
  onChange: (value: number | undefined) => void;
  options: { id: number; label: string }[];
  placeholder?: string;
  emptyMessage?: string;
  className?: string;
}) {
  const { t } = useI18n();
  const resolvedPlaceholder = placeholder ?? t('lit.select');
  const resolvedEmptyMessage = emptyMessage ?? t('lit.noOptionsAvailable');

  return (
    <div className={className}>
      <TsuiSearchableSelect
        value={value ?? ''}
        onChange={(next) => onChange(next === '' ? undefined : Number(next))}
        options={options.map((opt) => ({ value: opt.id, label: opt.label }))}
        placeholder={resolvedPlaceholder}
        emptyText={resolvedEmptyMessage}
        labels={{
          placeholder: resolvedPlaceholder,
          empty: resolvedEmptyMessage,
          search: t('lit.search'),
        }}
      />
    </div>
  );
}
