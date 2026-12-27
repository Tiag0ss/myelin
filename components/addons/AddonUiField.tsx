'use client';

import {
  Checkbox,
  FileUploader,
  FloatLabel,
  RadioGroup,
  SearchableMultiSelect,
  SearchableSelect,
  TextArea,
  TextBox,
} from '@tiag0ss/tsui';
import { useId, useState } from 'react';

export type AddonUiFieldKind =
  | 'text'
  | 'number'
  | 'date'
  | 'datetime'
  | 'textarea'
  | 'select'
  | 'multiselect'
  | 'radio'
  | 'checkbox'
  | 'file'
  | 'json';

export type AddonUiFieldProps = {
  kind: AddonUiFieldKind;
  label?: string;
  value?: unknown;
  placeholder?: string;
  min?: number | string;
  max?: number | string;
  step?: number | string;
  options?: Array<{ value: string; label: string }>;
  name?: string;
  checked?: boolean;
  accept?: string;
  multiple?: boolean;
  onTextChange?: (value: string) => void;
  onNumberChange?: (value: number | null) => void;
  onListChange?: (value: string[]) => void;
  onCheckedChange?: (value: boolean) => void;
  onFilesChange?: (files: File[]) => void;
  onJsonChange?: (value: unknown) => void;
};

function asString(value: unknown): string {
  return value == null ? '' : String(value);
}

export default function AddonUiField(props: AddonUiFieldProps) {
  const id = useId();
  const [text, setText] = useState(() => {
    if (props.kind === 'json') {
      if (typeof props.value === 'string') return props.value;
      if (props.value != null) return JSON.stringify(props.value, null, 2);
      return '{\n  \n}';
    }
    return asString(props.value);
  });
  const [checked, setChecked] = useState(!!props.checked);
  const [selected, setSelected] = useState<string[]>(() =>
    Array.isArray(props.value) ? props.value.map(String) : []
  );

  if (props.kind === 'checkbox') {
    return (
      <Checkbox
        id={id}
        label={props.label}
        checked={checked}
        onChange={(event) => {
          setChecked(event.target.checked);
          props.onCheckedChange?.(event.target.checked);
        }}
      />
    );
  }

  if (props.kind === 'radio') {
    return (
      <div className="space-y-1.5">
        {props.label ? (
          <p className="text-xs font-medium text-[var(--pm-muted)]">{props.label}</p>
        ) : null}
        <RadioGroup
          name={props.name || id}
          value={text}
          options={(props.options || []).map((option) => ({
            value: option.value,
            label: option.label,
          }))}
          onChange={(value) => {
            setText(value);
            props.onTextChange?.(value);
          }}
        />
      </div>
    );
  }

  if (props.kind === 'file') {
    return (
      <FileUploader
        accept={props.accept}
        multiple={!!props.multiple}
        label={props.label}
        onFiles={(files) => props.onFilesChange?.(files)}
      />
    );
  }

  if (props.kind === 'select') {
    return (
      <FloatLabel label={props.label || ' '} htmlFor={id} variant="in">
        <SearchableSelect
          id={id}
          value={text}
          options={props.options || []}
          placeholder={props.placeholder}
          onChange={(value) => {
            setText(String(value));
            props.onTextChange?.(String(value));
          }}
        />
      </FloatLabel>
    );
  }

  if (props.kind === 'multiselect') {
    return (
      <FloatLabel label={props.label || ' '} htmlFor={id} variant="in">
        <SearchableMultiSelect
          id={id}
          values={selected}
          options={props.options || []}
          placeholder={props.placeholder}
          onChange={(values) => {
            const next = values.map(String);
            setSelected(next);
            props.onListChange?.(next);
          }}
        />
      </FloatLabel>
    );
  }

  const alwaysFloated = props.kind === 'date' || props.kind === 'datetime';
  const variant = alwaysFloated ? 'in' : 'over';

  if (props.kind === 'textarea' || props.kind === 'json') {
    return (
      <FloatLabel label={props.label || ' '} htmlFor={id} variant={variant}>
        <TextArea
          id={id}
          value={text}
          placeholder=" "
          className={props.kind === 'json' ? 'min-h-[120px] font-mono text-xs' : 'min-h-[80px]'}
          onChange={(event) => {
            const next = event.target.value;
            setText(next);
            if (props.kind === 'json') {
              try {
                props.onJsonChange?.(JSON.parse(next));
              } catch {
                // keep typing until the JSON is valid
              }
              return;
            }
            props.onTextChange?.(next);
          }}
        />
      </FloatLabel>
    );
  }

  return (
    <FloatLabel label={props.label || ' '} htmlFor={id} variant={variant}>
      <TextBox
        id={id}
        type={
          props.kind === 'number'
            ? 'number'
            : props.kind === 'date'
              ? 'date'
              : props.kind === 'datetime'
                ? 'datetime-local'
                : 'text'
        }
        value={text}
        placeholder=" "
        min={props.min}
        max={props.max}
        step={props.step}
        onChange={(event) => {
          const next = event.target.value;
          setText(next);
          if (props.kind === 'number') {
            props.onNumberChange?.(next === '' ? null : Number(next));
            return;
          }
          props.onTextChange?.(next);
        }}
      />
    </FloatLabel>
  );
}
