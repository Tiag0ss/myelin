'use client';

import {
  resolveAddonBoardActionDisplay,
  resolveAddonBoardActionIcon,
  type AddonBoardRowActionDef,
} from '@/lib/addons/addonBoardIcons';
import { buttonVariantClass } from '@/lib/addons/simpleMarkdown';

type Props = {
  actions: AddonBoardRowActionDef[];
  onAction: (actionId: string) => void;
  className?: string;
};

export default function AddonBoardRowActions({ actions, onAction, className }: Props) {
  if (!actions.length) return null;
  return (
    <div
      className={className || 'flex items-center gap-1 shrink-0'}
      onClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => e.stopPropagation()}
    >
      {actions.map((action) => {
        const Icon = resolveAddonBoardActionIcon(action.icon);
        const display = resolveAddonBoardActionDisplay(action);
        const showIcon = (display === 'icon' || display === 'both') && !!Icon;
        const showText = display === 'text' || display === 'both' || !showIcon;
        const danger = action.variant === 'danger';
        if (showIcon && !showText && Icon) {
          return (
            <button
              key={action.id}
              type="button"
              title={action.label}
              aria-label={action.label}
              disabled={!!action.disabled}
              className={`inline-flex items-center justify-center h-8 w-8 rounded-md border text-xs transition-colors disabled:opacity-40 ${
                danger
                  ? 'border-red-300 dark:border-red-700 text-red-700 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/40'
                  : 'border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-700'
              }`}
              onClick={() => onAction(action.id)}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden />
            </button>
          );
        }
        return (
          <button
            key={action.id}
            type="button"
            title={action.label}
            disabled={!!action.disabled}
            className={
              buttonVariantClass(action.variant || 'secondary') +
              ' !text-xs !py-1 !px-2 inline-flex items-center gap-1'
            }
            onClick={() => onAction(action.id)}
          >
            {showIcon && Icon ? <Icon className="h-3.5 w-3.5" aria-hidden /> : null}
            {showText ? <span>{action.label}</span> : null}
          </button>
        );
      })}
    </div>
  );
}
