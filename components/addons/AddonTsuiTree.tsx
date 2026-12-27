'use client';

import * as Tsui from '@tiag0ss/tsui';
import { createElement, type ReactNode } from 'react';
import {
  isAddonTsuiComponent,
  normalizeAddonTsuiNode,
  type AddonTsuiChild,
  type AddonTsuiNode,
} from '@/lib/addons/tsuiAllowlist';

function renderChild(child: AddonTsuiChild | undefined): ReactNode {
  if (child == null) return null;
  if (Array.isArray(child)) return child.map((node, index) => renderNode(node, index));
  return renderNode(child);
}

function renderNode(node: AddonTsuiNode, key?: number): ReactNode {
  const normalized = normalizeAddonTsuiNode(node);
  if (normalized == null) return null;
  if (typeof normalized === 'string' || typeof normalized === 'number') return normalized;
  if (!isAddonTsuiComponent(normalized.component)) {
    return (
      <p key={key} className="text-sm text-red-600 dark:text-red-400">
        Unknown TSUI component: {normalized.component || '(missing)'}
      </p>
    );
  }
  const Comp = (Tsui as Record<string, unknown>)[normalized.component];
  if (typeof Comp !== 'function' && !(Comp && typeof Comp === 'object')) {
    return (
      <p key={key} className="text-sm text-red-600 dark:text-red-400">
        TSUI component unavailable: {normalized.component}
      </p>
    );
  }
  return createElement(
    Comp as never,
    { key, ...(normalized.props || {}) },
    renderChild(normalized.children)
  );
}

export default function AddonTsuiTree({ node }: { node: unknown }) {
  return <div className="w-full min-w-0">{renderNode(normalizeAddonTsuiNode(node))}</div>;
}

export function AddonTsuiContribution({
  component,
  props,
  childNodes,
  content,
}: {
  component?: string;
  props?: Record<string, unknown>;
  childNodes?: unknown;
  content?: string;
}) {
  return (
    <AddonTsuiTree
      node={{
        component: component || '',
        props,
        children: (childNodes as AddonTsuiChild | undefined) ?? content,
      }}
    />
  );
}
