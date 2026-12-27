'use client';

import { ColorVisionPicker as TsuiColorVisionPicker, type ColorVisionMode } from '@tiag0ss/tsui';
import { useI18n } from '@/lib/i18n/provider';
import { setColorVisionMode } from '@/lib/colorVision';

interface ColorVisionPickerProps {
  colorVisionMode: ColorVisionMode;
  onChange: (mode: ColorVisionMode) => void;
}

export default function ColorVisionPicker({ colorVisionMode, onChange }: ColorVisionPickerProps) {
  const { t } = useI18n();

  return (
    <div className="pm-theme-picker px-4 py-2">
      <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-[var(--pm-muted)]">
        {t('lit.colorVision')}
      </p>
      <TsuiColorVisionPicker
        mode={colorVisionMode}
        onChange={(mode) => {
          setColorVisionMode(mode);
          onChange(mode);
        }}
      />
    </div>
  );
}
