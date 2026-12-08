'use client';

import { createRoot, type Root } from 'react-dom/client';
import type { ReactElement } from 'react';
import type { ContributionController } from './contributionRegistry';

const roots = new WeakMap<HTMLElement, Root>();

export function mountReactWidget(
  el: HTMLElement,
  render: () => ReactElement
): { rerender: () => void; destroy: () => void } {
  let root = roots.get(el);
  if (!root) {
    el.innerHTML = '';
    root = createRoot(el);
    roots.set(el, root);
  }
  const rerender = () => root!.render(render());
  rerender();
  return {
    rerender,
    destroy: () => {
      root?.unmount();
      roots.delete(el);
      el.innerHTML = '';
    },
  };
}

export function makeUiController(
  destroy: () => void,
  state: {
    setItems?: (items: unknown[]) => void;
    setColumns?: (columns: unknown[]) => void;
    setRows?: (rows: unknown[]) => void;
    setSeries?: (chart: unknown) => void;
    update?: (partial: Record<string, unknown>) => void;
  }
): ContributionController {
  return {
    destroy,
    update: (partial) => state.update?.(partial as never),
    setItems: (items) => state.setItems?.(items),
    setColumns: (columns) => state.setColumns?.(columns as never),
    setRows: (rows) => state.setRows?.(rows),
    setSeries: (chart) => state.setSeries?.(chart as never),
  };
}
