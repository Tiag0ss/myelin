'use client';

import { SearchableSelect as TsuiSearchableSelect } from '@tiag0ss/tsui';
import { useI18n } from '@/lib/i18n/provider';

interface Option {
  value: string | number;
  label: string;
  /** Optional group heading for grouped dropdowns (search still matches label). */
  group?: string;
}

interface SearchableSelectProps {
  value: string | number;
  onChange: (value: string) => void;
  options: Option[];
  placeholder?: string;
  emptyText?: string;
  className?: string;
  disabled?: boolean;
  autoSelectSingleOption?: boolean;
  dropdownMode?: 'inline' | 'portal';
}

export default function SearchableSelect({
  value,
  onChange,
  options,
  placeholder,
  emptyText,
  className = '',
  disabled = false,
  autoSelectSingleOption = false,
  dropdownMode = 'portal',
}: SearchableSelectProps) {
  const { t } = useI18n();
  const placeholderResolved = placeholder ?? t('lit.select');
  const emptyTextResolved = emptyText ?? t('common.none');

  return (
    <div className={className}>
      <TsuiSearchableSelect
        value={value === '' || value === null || value === undefined ? '' : value}
        onChange={(next) => onChange(next === '' ? '' : String(next))}
        options={options}
        placeholder={placeholderResolved}
        emptyText={emptyTextResolved}
        disabled={disabled}
        autoSelectSingleOption={autoSelectSingleOption}
        inline={dropdownMode === 'inline'}
        labels={{
          placeholder: placeholderResolved,
          empty: emptyTextResolved,
          search: t('lit.search'),
        }}
      />
    </div>
  );
}
