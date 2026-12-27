'use client';

import { FloatLabel, InputGroup, InputGroupAddon, TextArea, TextBox } from '@tiag0ss/tsui';
import {
  forwardRef,
  useId,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react';
import PasswordInput, { type PasswordInputProps } from '@/components/PasswordInput';

const ALWAYS_FLOATED_TYPES = new Set(['date', 'time', 'datetime-local', 'month', 'week', 'color']);

type FloatTextFieldProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'prefix'> & {
  label: ReactNode;
};

type FloatInputGroupFieldProps = FloatTextFieldProps & {
  addon?: ReactNode;
  addonEnd?: ReactNode;
};

type FloatTextAreaFieldProps = TextareaHTMLAttributes<HTMLTextAreaElement> & {
  label: ReactNode;
};

type FloatPasswordFieldProps = PasswordInputProps & {
  label: ReactNode;
};

type FloatSelectFieldProps = SelectHTMLAttributes<HTMLSelectElement> & {
  label: ReactNode;
};

type FloatLabeledControlProps = {
  label: ReactNode;
  htmlFor?: string;
  children: ReactNode;
};

function resolveFieldId(id: string | undefined, generatedId: string): string {
  return id && id.length > 0 ? id : generatedId;
}

function hasAddon(addon: ReactNode | undefined): boolean {
  return addon != null && addon !== false && addon !== '';
}

/** Login-style field: floating label inside a TSUI TextBox. */
export const FloatTextField = forwardRef<HTMLInputElement, FloatTextFieldProps>(
  function FloatTextField({ label, id, className, type = 'text', placeholder: _placeholder, ...rest }, ref) {
    const generatedId = useId();
    const fieldId = resolveFieldId(id, generatedId);
    const variant = ALWAYS_FLOATED_TYPES.has(type) ? 'in' : 'over';

    return (
      <FloatLabel label={label} htmlFor={fieldId} variant={variant}>
        <TextBox
          {...rest}
          ref={ref}
          id={fieldId}
          type={type}
          className={className}
          placeholder=" "
        />
      </FloatLabel>
    );
  }
);

/** Floating-label field with a start/end adornment in a TSUI InputGroup. */
export const FloatInputGroupField = forwardRef<HTMLInputElement, FloatInputGroupFieldProps>(
  function FloatInputGroupField(
    { label, addon, addonEnd, id, className, type = 'text', placeholder: _placeholder, ...rest },
    ref
  ) {
    const generatedId = useId();
    const fieldId = resolveFieldId(id, generatedId);
    const variant = ALWAYS_FLOATED_TYPES.has(type) ? 'in' : 'over';

    if (!hasAddon(addon) && !hasAddon(addonEnd)) {
      return (
        <FloatTextField
          ref={ref}
          label={label}
          id={fieldId}
          className={className}
          type={type}
          {...rest}
        />
      );
    }

    return (
      <InputGroup>
        {hasAddon(addon) ? <InputGroupAddon>{addon}</InputGroupAddon> : null}
        <FloatLabel label={label} htmlFor={fieldId} variant={variant}>
          <TextBox
            {...rest}
            ref={ref}
            id={fieldId}
            type={type}
            className={className}
            placeholder=" "
          />
        </FloatLabel>
        {hasAddon(addonEnd) ? <InputGroupAddon>{addonEnd}</InputGroupAddon> : null}
      </InputGroup>
    );
  }
);

export const FloatTextAreaField = forwardRef<HTMLTextAreaElement, FloatTextAreaFieldProps>(
  function FloatTextAreaField({ label, id, className, placeholder: _placeholder, ...rest }, ref) {
    const generatedId = useId();
    const fieldId = resolveFieldId(id, generatedId);

    return (
      <FloatLabel label={label} htmlFor={fieldId}>
        <TextArea
          {...rest}
          ref={ref}
          id={fieldId}
          className={className}
          placeholder=" "
        />
      </FloatLabel>
    );
  }
);

export const FloatPasswordField = forwardRef<HTMLInputElement, FloatPasswordFieldProps>(
  function FloatPasswordField({ label, id, className, placeholder: _placeholder, ...rest }, ref) {
    const generatedId = useId();
    const fieldId = resolveFieldId(id, generatedId);

    return (
      <FloatLabel label={label} htmlFor={fieldId}>
        <PasswordInput
          {...rest}
          ref={ref}
          id={fieldId}
          className={className}
          placeholder=" "
        />
      </FloatLabel>
    );
  }
);

/** Native select with a permanently floated label. */
export const FloatSelectField = forwardRef<HTMLSelectElement, FloatSelectFieldProps>(
  function FloatSelectField({ label, id, className, children, ...rest }, ref) {
    const generatedId = useId();
    const fieldId = resolveFieldId(id, generatedId);

    return (
      <FloatLabel label={label} htmlFor={fieldId} variant="in">
        <select
          {...rest}
          ref={ref}
          id={fieldId}
          className={['tsui-select', className].filter(Boolean).join(' ')}
        >
          {children}
        </select>
      </FloatLabel>
    );
  }
);

/** Wrap SearchableSelect and similar controls that already look like TSUI inputs. */
export function FloatLabeledControl({ label, htmlFor, children }: FloatLabeledControlProps) {
  return (
    <FloatLabel label={label} htmlFor={htmlFor} variant="in">
      {children}
    </FloatLabel>
  );
}
