'use client';

import { ThemePalettePicker as TsuiThemePalettePicker, type ThemePalette } from '@tiag0ss/tsui';
import { useI18n } from '@/lib/i18n/provider';
import { setThemePalette } from '@/lib/theme';

interface ThemePalettePickerProps {
  themePalette: ThemePalette;
  onChange: (palette: ThemePalette) => void;
  variant?: 'synapse' | 'legacy';
}

export default function ThemePalettePicker({
  themePalette,
  onChange,
}: ThemePalettePickerProps) {
  const { t } = useI18n();

  return (
    <div className="pm-theme-picker px-4 py-2">
      <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-[var(--pm-muted)]">
        {t('chrome.palette')}
      </p>
      <TsuiThemePalettePicker
        palette={themePalette}
        onChange={(palette) => {
          setThemePalette(palette);
          onChange(palette);
        }}
      />
    </div>
  );
}
