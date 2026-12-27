'use client';

import { SearchableSelect } from '@tiag0ss/tsui';
import { useI18n } from '@/lib/i18n/provider';
import { useEffect } from 'react';

export default function TaskDetailSearchableSelect({
  value,
  onChange,
  options,
  placeholder,
  emptyMessage,
  className = '',
  autoSelectSingleOption = false,
  selectedLabelFallback,
  onOpenSelected,
}: {
  value: number | undefined;
  onChange: (value: number | undefined) => void;
  options: { id: number; label: string }[];
  placeholder?: string;
  emptyMessage?: string;
  className?: string;
  autoSelectSingleOption?: boolean;
  /** Shown when `value` is set but missing from `options`. */
  selectedLabelFallback?: string;
  /** When set, the selected label opens the related task instead of the dropdown. */
  onOpenSelected?: (id: number) => void;
}) {
  const { t } = useI18n();
  const resolvedPlaceholder = placeholder ?? t('lit.select');
  const resolvedEmptyMessage = emptyMessage ?? t('lit.noOptionsAvailable');
  const selectedOption = options.find((opt) => opt.id === value);
  const selectedLabel = selectedOption?.label || (value != null ? selectedLabelFallback : undefined);
  const selectOptions =
    value != null && !selectedOption && selectedLabelFallback
      ? [...options, { id: value, label: selectedLabelFallback }]
      : options;

  useEffect(() => {
    if (!autoSelectSingleOption) return;
    if (value !== undefined && value !== null) return;
    if (options.length !== 1) return;

    const onlyOption = options[0];
    if (!onlyOption || !Number.isFinite(Number(onlyOption.id))) return;

    onChange(onlyOption.id);
  }, [autoSelectSingleOption, value, options, onChange]);

  return (
    <div className={className}>
      {selectedLabel && value != null && onOpenSelected ? (
        <button
          type="button"
          className="mb-1 text-left text-sm text-blue-600 hover:underline dark:text-blue-400"
          title={t('lit.openTaskDetails')}
          onClick={() => onOpenSelected(Number(value))}
        >
          {selectedLabel}
        </button>
      ) : null}
      <SearchableSelect
        value={value ?? ''}
        onChange={(next) => onChange(next === '' ? undefined : Number(next))}
        options={selectOptions.map((opt) => ({ value: opt.id, label: opt.label }))}
        placeholder={resolvedPlaceholder}
        emptyText={resolvedEmptyMessage}
        autoSelectSingleOption={autoSelectSingleOption}
        labels={{
          placeholder: resolvedPlaceholder,
          empty: resolvedEmptyMessage,
          search: t('lit.search'),
        }}
      />
    </div>
  );
}
