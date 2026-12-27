'use client';

import React, { forwardRef } from 'react';
import { PasswordInput as TsuiPasswordInput } from '@tiag0ss/tsui';
import { useI18n } from '@/lib/i18n/provider';

export type PasswordInputProps = Omit<
  React.InputHTMLAttributes<HTMLInputElement>,
  'type' | 'value' | 'defaultValue'
> & {
  autoComplete?: string;
  /** Blocks browser autofill on load (read-only until focus). */
  preventAutofill?: boolean;
};

/** Uncontrolled password field — secret is not kept in React state (not visible in React DevTools). */
const PasswordInput = forwardRef<HTMLInputElement, PasswordInputProps>(function PasswordInput(
  {
    autoComplete = 'current-password',
    preventAutofill = false,
    className,
    ...rest
  },
  ref
) {
  const { t } = useI18n();

  return (
    <TsuiPasswordInput
      {...rest}
      ref={ref}
      autoComplete={autoComplete}
      preventAutofill={preventAutofill}
      className={className}
      showLabel={t('lit.show')}
      hideLabel={t('lit.hide')}
    />
  );
});

export default PasswordInput;

export function readPasswordInput(ref: React.RefObject<HTMLInputElement | null>): string {
  return ref.current?.value ?? '';
}

export function clearPasswordInput(ref: React.RefObject<HTMLInputElement | null>): void {
  if (ref.current) {
    ref.current.value = '';
  }
}
