'use client';

import AddonUiField, { type AddonUiFieldKind } from '@/components/addons/AddonUiField';
import {
  getAddonFieldValues,
  setAddonFieldValue,
  type AddonContext,
  type ContributionDef,
} from '@/lib/addons/contributionRegistry';
import { runWithAddonKey } from '@/lib/addons/apiClient';

function runChange(c: ContributionDef, ctx: AddonContext, value: unknown) {
  setAddonFieldValue(c.id, value);
  void Promise.resolve(runWithAddonKey(c.addonKey, () => c.onChange?.(ctx, value))).catch((err) =>
    console.error('[MyelinAddon] onChange failed', c.id, err)
  );
}

const KIND_BY_TYPE: Record<string, AddonUiFieldKind> = {
  text: 'text',
  textarea: 'textarea',
  number: 'number',
  date: 'date',
  datetime: 'datetime',
  select: 'select',
  multiselect: 'multiselect',
  radio: 'radio',
  checkbox: 'checkbox',
  file: 'file',
  json: 'json',
};

export default function AddonContributionField({
  contribution,
  ctx,
}: {
  contribution: ContributionDef;
  ctx: AddonContext;
}) {
  const kind = KIND_BY_TYPE[contribution.type];
  if (!kind) return null;
  const stored = getAddonFieldValues()[contribution.id];
  const initial =
    stored !== undefined
      ? stored
      : kind === 'checkbox'
        ? false
        : contribution.content ?? '';

  return (
    <div className="w-full min-w-0">
      <AddonUiField
        kind={kind}
        label={contribution.label}
        value={kind === 'checkbox' ? undefined : initial}
        checked={kind === 'checkbox' ? !!initial : undefined}
        placeholder={contribution.placeholder}
        min={contribution.min}
        max={contribution.max}
        step={contribution.step}
        options={contribution.options}
        name={contribution.id}
        accept={contribution.accept}
        multiple={contribution.multiple}
        onTextChange={(value) => runChange(contribution, ctx, value)}
        onNumberChange={(value) => runChange(contribution, ctx, value)}
        onListChange={(value) => runChange(contribution, ctx, value)}
        onCheckedChange={(value) => runChange(contribution, ctx, value)}
        onFilesChange={(files) =>
          runChange(contribution, ctx, contribution.multiple ? files : files[0] || null)
        }
        onJsonChange={(value) => runChange(contribution, ctx, value)}
      />
    </div>
  );
}
