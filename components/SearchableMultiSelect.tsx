'use client';

import { SearchableMultiSelect as TsuiSearchableMultiSelect } from '@tiag0ss/tsui';
import { useI18n } from '@/lib/i18n/provider';

interface Option {
  value: string | number;
  label: string;
  subtitle?: string;
}

interface SearchableMultiSelectProps {
  values: (string | number)[];
  onChange: (values: (string | number)[]) => void;
  options: Option[];
  placeholder?: string;
  className?: string;
  disabled?: boolean;
  dropdownMode?: 'inline' | 'portal';
  allowCreate?: boolean;
  createLabel?: string;
  onCreateOption?: (inputValue: string) => void;
}

export default function SearchableMultiSelect({
  values,
  onChange,
  options,
  placeholder,
  className = '',
  disabled = false,
  allowCreate = false,
  createLabel,
  onCreateOption,
}: SearchableMultiSelectProps) {
  const { t } = useI18n();
  const placeholderResolved = placeholder ?? t('lit.select');

  return (
    <div className={className}>
      <TsuiSearchableMultiSelect
        values={values}
        onChange={onChange}
        options={options}
        placeholder={placeholderResolved}
        disabled={disabled}
        allowCreate={allowCreate}
        createLabel={createLabel}
        onCreateOption={onCreateOption}
        labels={{
          placeholder: placeholderResolved,
          search: t('lit.search'),
        }}
      />
    </div>
  );
}
