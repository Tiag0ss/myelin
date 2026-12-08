import {
  badgeVariantClass,
  buttonVariantClass,
  renderSimpleMarkdown,
} from './simpleMarkdown';
import { addonHostActions } from './hostActions';
import {
  addonUiTabButtonClass,
  resolveAddonUiTabsActiveId,
  type AddonUiTabDef,
} from './uiTabs';

const inputClass =
  'w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 text-sm';
const labelClass = 'block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1';

function appendLabeled(
  parent: HTMLElement,
  label: string | undefined,
  control: HTMLElement
): HTMLElement {
  const wrap = document.createElement('div');
  wrap.className = 'mb-3';
  if (label) {
    const lab = document.createElement('label');
    lab.className = labelClass;
    lab.textContent = label;
    wrap.appendChild(lab);
  }
  wrap.appendChild(control);
  parent.appendChild(wrap);
  return wrap;
}

export type ToastFn = (opts: { type: 'success' | 'error' | 'info'; message: string; title?: string }) => void;
export type ConfirmFn = (opts: { title: string; message: string }) => Promise<boolean>;

let toastFn: ToastFn = () => {};
let confirmFn: ConfirmFn = async () => false;

export function bindAddonUiHosts(opts: { toast: ToastFn; confirm: ConfirmFn }): void {
  toastFn = opts.toast;
  confirmFn = opts.confirm;
}

export const addonUi = {
  toast: (opts: { type: 'success' | 'error' | 'info'; message: string; title?: string }) => toastFn(opts),
  confirm: (opts: { title: string; message: string }) => confirmFn(opts),
  button: (
    parent: HTMLElement,
    opts: {
      label: string;
      onClick?: () => void;
      className?: string;
      variant?: 'primary' | 'secondary' | 'danger';
    }
  ) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = opts.className || buttonVariantClass(opts.variant);
    btn.textContent = opts.label;
    if (opts.onClick) btn.addEventListener('click', () => opts.onClick?.());
    parent.appendChild(btn);
    return btn;
  },
  textField: (parent: HTMLElement, opts: { label?: string; value?: string; placeholder?: string; onChange?: (v: string) => void }) => {
    const input = document.createElement('input');
    input.type = 'text';
    input.className = inputClass;
    input.value = opts.value || '';
    if (opts.placeholder) input.placeholder = opts.placeholder;
    input.addEventListener('input', () => opts.onChange?.(input.value));
    appendLabeled(parent, opts.label, input);
    return input;
  },
  numberField: (
    parent: HTMLElement,
    opts: {
      label?: string;
      value?: number | string;
      placeholder?: string;
      min?: number;
      max?: number;
      step?: number;
      onChange?: (v: number | null) => void;
    }
  ) => {
    const input = document.createElement('input');
    input.type = 'number';
    input.className = inputClass;
    if (opts.value != null) input.value = String(opts.value);
    if (opts.placeholder) input.placeholder = opts.placeholder;
    if (opts.min != null) input.min = String(opts.min);
    if (opts.max != null) input.max = String(opts.max);
    if (opts.step != null) input.step = String(opts.step);
    input.addEventListener('input', () => {
      opts.onChange?.(input.value === '' ? null : Number(input.value));
    });
    appendLabeled(parent, opts.label, input);
    return input;
  },
  dateField: (
    parent: HTMLElement,
    opts: {
      label?: string;
      value?: string;
      includeTime?: boolean;
      onChange?: (v: string) => void;
    }
  ) => {
    const input = document.createElement('input');
    input.type = opts.includeTime ? 'datetime-local' : 'date';
    input.className = inputClass;
    if (opts.value) input.value = opts.value;
    input.addEventListener('change', () => opts.onChange?.(input.value));
    appendLabeled(parent, opts.label, input);
    return input;
  },
  textarea: (parent: HTMLElement, opts: { label?: string; value?: string; placeholder?: string; onChange?: (v: string) => void }) => {
    const input = document.createElement('textarea');
    input.className = inputClass + ' min-h-[80px]';
    input.value = opts.value || '';
    if (opts.placeholder) input.placeholder = opts.placeholder;
    input.addEventListener('input', () => opts.onChange?.(input.value));
    appendLabeled(parent, opts.label, input);
    return input;
  },
  select: (
    parent: HTMLElement,
    opts: {
      label?: string;
      value?: string;
      options: Array<{ value: string; label: string }>;
      onChange?: (v: string) => void;
    }
  ) => {
    const select = document.createElement('select');
    select.className = inputClass;
    for (const o of opts.options) {
      const opt = document.createElement('option');
      opt.value = o.value;
      opt.textContent = o.label;
      select.appendChild(opt);
    }
    if (opts.value) select.value = opts.value;
    select.addEventListener('change', () => opts.onChange?.(select.value));
    appendLabeled(parent, opts.label, select);
    return select;
  },
  multiselect: (
    parent: HTMLElement,
    opts: {
      label?: string;
      value?: string[];
      options: Array<{ value: string; label: string }>;
      onChange?: (v: string[]) => void;
    }
  ) => {
    const select = document.createElement('select');
    select.className = inputClass + ' min-h-[88px]';
    select.multiple = true;
    const selected = new Set(opts.value || []);
    for (const o of opts.options) {
      const opt = document.createElement('option');
      opt.value = o.value;
      opt.textContent = o.label;
      opt.selected = selected.has(o.value);
      select.appendChild(opt);
    }
    select.addEventListener('change', () => {
      opts.onChange?.(Array.from(select.selectedOptions).map((o) => o.value));
    });
    appendLabeled(parent, opts.label, select);
    return select;
  },
  radioGroup: (
    parent: HTMLElement,
    opts: {
      label?: string;
      name: string;
      value?: string;
      options: Array<{ value: string; label: string }>;
      onChange?: (v: string) => void;
    }
  ) => {
    const fieldset = document.createElement('fieldset');
    fieldset.className = 'mb-3 space-y-1.5';
    if (opts.label) {
      const legend = document.createElement('legend');
      legend.className = labelClass;
      legend.textContent = opts.label;
      fieldset.appendChild(legend);
    }
    for (const o of opts.options) {
      const lab = document.createElement('label');
      lab.className = 'flex items-center gap-2 text-sm text-gray-700 dark:text-gray-300';
      const input = document.createElement('input');
      input.type = 'radio';
      input.name = opts.name;
      input.value = o.value;
      input.checked = opts.value === o.value;
      input.addEventListener('change', () => {
        if (input.checked) opts.onChange?.(o.value);
      });
      lab.appendChild(input);
      lab.appendChild(document.createTextNode(o.label));
      fieldset.appendChild(lab);
    }
    parent.appendChild(fieldset);
    return fieldset;
  },
  checkbox: (parent: HTMLElement, opts: { label: string; checked?: boolean; onChange?: (v: boolean) => void }) => {
    const wrap = document.createElement('label');
    wrap.className = 'flex items-center gap-2 mb-3 text-sm text-gray-700 dark:text-gray-300';
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.checked = !!opts.checked;
    input.addEventListener('change', () => opts.onChange?.(input.checked));
    wrap.appendChild(input);
    wrap.appendChild(document.createTextNode(opts.label));
    parent.appendChild(wrap);
    return input;
  },
  file: (
    parent: HTMLElement,
    opts: {
      label?: string;
      accept?: string;
      multiple?: boolean;
      onChange?: (files: File[]) => void;
    }
  ) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.className =
      'block w-full text-sm text-gray-700 dark:text-gray-300 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-blue-600 file:text-white file:text-sm';
    if (opts.accept) input.accept = opts.accept;
    if (opts.multiple) input.multiple = true;
    input.addEventListener('change', () => {
      opts.onChange?.(input.files ? Array.from(input.files) : []);
    });
    appendLabeled(parent, opts.label, input);
    return input;
  },
  helpText: (parent: HTMLElement, text: string) => {
    const p = document.createElement('p');
    p.className = 'text-sm text-gray-500 dark:text-gray-400 mb-2';
    p.textContent = text;
    parent.appendChild(p);
    return p;
  },
  heading: (parent: HTMLElement, text: string) => {
    const h = document.createElement('h3');
    h.className = 'text-sm font-semibold text-gray-900 dark:text-gray-100 mb-2';
    h.textContent = text;
    parent.appendChild(h);
    return h;
  },
  divider: (parent: HTMLElement) => {
    const hr = document.createElement('hr');
    hr.className = 'border-0 border-t border-gray-200 dark:border-gray-700 my-3';
    parent.appendChild(hr);
    return hr;
  },
  badge: (
    parent: HTMLElement,
    opts: { label: string; variant?: 'primary' | 'secondary' | 'danger' }
  ) => {
    const span = document.createElement('span');
    span.className = badgeVariantClass(opts.variant) + ' mb-2';
    span.textContent = opts.label;
    parent.appendChild(span);
    return span;
  },
  link: (parent: HTMLElement, opts: { label: string; href: string; onClick?: () => void }) => {
    const a = document.createElement('a');
    a.href = opts.href;
    a.className = 'text-sm text-blue-600 dark:text-blue-400 hover:underline mb-2 inline-block';
    a.textContent = opts.label;
    if (opts.onClick) {
      a.addEventListener('click', (e) => {
        e.preventDefault();
        opts.onClick?.();
      });
    }
    parent.appendChild(a);
    return a;
  },
  markdown: (parent: HTMLElement, source: string) => {
    const div = document.createElement('div');
    div.className = 'text-sm text-gray-700 dark:text-gray-300 mb-2';
    div.innerHTML = renderSimpleMarkdown(source);
    parent.appendChild(div);
    return div;
  },
    jsonField: (
    parent: HTMLElement,
    opts: {
      label?: string;
      value?: unknown;
      onChange?: (v: unknown) => void;
    }
  ) => {
    const input = document.createElement('textarea');
    input.className = inputClass + ' min-h-[120px] font-mono text-xs';
    input.value =
      typeof opts.value === 'string'
        ? opts.value
        : opts.value != null
          ? JSON.stringify(opts.value, null, 2)
          : '{\n  \n}';
    input.addEventListener('input', () => {
      try {
        opts.onChange?.(JSON.parse(input.value));
      } catch {
        // keep typing until valid JSON
      }
    });
    appendLabeled(parent, opts.label, input);
    return input;
  },
  modal: (opts: {
    title: string;
    render: (el: HTMLElement) => void | (() => void);
    size?: 'sm' | 'md' | 'lg' | 'xl';
  }) => addonHostActions.modal(opts),
  drawer: (opts: {
    title: string;
    render: (el: HTMLElement) => void | (() => void);
    size?: 'sm' | 'md' | 'lg' | 'xl';
  }) => addonHostActions.drawer(opts),
  /**
   * In-page tabs for addon pages / panels (PageTabs look — not pill bars).
   * Each tab may supply `render(panel)`; switching re-renders the active panel.
   */
  tabs: (
    parent: HTMLElement,
    opts: {
      tabs: AddonUiTabDef[];
      activeId?: string;
      onChange?: (id: string) => void;
    }
  ) => {
    const wrap = document.createElement('div');
    wrap.className = 'w-full space-y-3 mb-3';
    parent.appendChild(wrap);

    const tablist = document.createElement('div');
    tablist.className =
      'flex gap-0.5 overflow-x-auto border-b border-[var(--pm-border)] pb-px';
    tablist.setAttribute('role', 'tablist');
    wrap.appendChild(tablist);

    const panel = document.createElement('div');
    panel.className = 'w-full min-h-[2rem]';
    panel.setAttribute('role', 'tabpanel');
    wrap.appendChild(panel);

    let activeId =
      resolveAddonUiTabsActiveId(opts.tabs, opts.activeId) ||
      (opts.tabs[0] && opts.tabs[0].id) ||
      '';
    let panelCleanup: void | (() => void);
    const buttons = new Map<string, HTMLButtonElement>();

    const paintButtons = () => {
      for (const t of opts.tabs) {
        const btn = buttons.get(t.id);
        if (!btn) continue;
        const active = t.id === activeId;
        btn.className = addonUiTabButtonClass(active, t.disabled);
        btn.setAttribute('aria-selected', active ? 'true' : 'false');
        if (active) btn.setAttribute('aria-current', 'page');
        else btn.removeAttribute('aria-current');
      }
    };

    const renderActive = () => {
      if (typeof panelCleanup === 'function') {
        try {
          panelCleanup();
        } catch {
          // ignore
        }
        panelCleanup = undefined;
      }
      panel.innerHTML = '';
      const def = opts.tabs.find((t) => t.id === activeId);
      if (!def || !def.render) return;
      try {
        panelCleanup = def.render(panel);
      } catch (err) {
        console.error('[MyelinAddon] ui.tabs render failed', def.id, err);
        panel.textContent = 'Tab failed to render.';
      }
    };

    const setActive = (id: string) => {
      const next = resolveAddonUiTabsActiveId(opts.tabs, id);
      if (!next || next === activeId) return;
      activeId = next;
      paintButtons();
      renderActive();
      opts.onChange?.(activeId);
    };

    for (const t of opts.tabs) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.setAttribute('role', 'tab');
      btn.textContent = t.label;
      btn.disabled = !!t.disabled;
      btn.className = addonUiTabButtonClass(t.id === activeId, t.disabled);
      btn.addEventListener('click', () => {
        if (t.disabled) return;
        setActive(t.id);
      });
      tablist.appendChild(btn);
      buttons.set(t.id, btn);
    }

    paintButtons();
    renderActive();

    return {
      getActive: () => activeId,
      setActive,
      destroy: () => {
        if (typeof panelCleanup === 'function') {
          try {
            panelCleanup();
          } catch {
            // ignore
          }
        }
        wrap.remove();
      },
    };
  },
  kanban: (
    parent: HTMLElement,
    opts: {
      columns: Array<{ id: string; label: string; color?: string }>;
      items: unknown[];
      filters?: Array<{
        id: string;
        label: string;
        type: 'select' | 'multiselect' | 'search' | 'toggle';
        options?: Array<{ value: string; label: string }>;
        placeholder?: string;
        field?: string;
        value?: string | string[] | boolean | null;
      }>;
      showToolbar?: boolean;
      showColumnPicker?: boolean;
      toolbarActions?: Array<{
        id: string;
        label: string;
        variant?: 'primary' | 'secondary' | 'danger';
        disabled?: boolean;
      }>;
      onItemClick?: (payload: unknown) => void;
      onItemMove?: (payload: unknown) => void;
      onFilterChange?: (payload: {
        filterId: string;
        value: unknown;
        filters: Record<string, unknown>;
      }) => void;
      onColumnVisibilityChange?: (payload: {
        hiddenColumnIds: string[];
        visibleColumnIds: string[];
      }) => void;
      onToolbarAction?: (payload: { actionId: string }) => void;
    }
  ) =>
    mountDomBoard(parent, 'kanban', {
      ...opts,
      onFilterChange: opts.onFilterChange
        ? (_ctx: unknown, payload: unknown) =>
            opts.onFilterChange?.(
              payload as {
                filterId: string;
                value: unknown;
                filters: Record<string, unknown>;
              }
            )
        : undefined,
      onColumnVisibilityChange: opts.onColumnVisibilityChange
        ? (_ctx: unknown, payload: unknown) =>
            opts.onColumnVisibilityChange?.(
              payload as { hiddenColumnIds: string[]; visibleColumnIds: string[] }
            )
        : undefined,
      onToolbarAction: opts.onToolbarAction
        ? (_ctx: unknown, payload: unknown) =>
            opts.onToolbarAction?.(payload as { actionId: string })
        : undefined,
    }),
  gantt: (
    parent: HTMLElement,
    opts: {
      items: unknown[];
      scale?: 'day' | 'week' | 'month' | 'custom';
      scales?: Array<'day' | 'week' | 'month' | 'custom'>;
      rangeStart?: string;
      rangeEnd?: string;
      showToolbar?: boolean;
      toolbarActions?: Array<{
        id: string;
        label: string;
        variant?: 'primary' | 'secondary' | 'danger';
        disabled?: boolean;
      }>;
      onItemClick?: (payload: unknown) => void;
      onItemMove?: (payload: unknown) => void;
      onItemResize?: (payload: unknown) => void;
      onToolbarAction?: (payload: { actionId: string }) => void;
      onScaleChange?: (payload: { scale: 'day' | 'week' | 'month' | 'custom' }) => void;
      onRangeChange?: (payload: {
        start: string;
        end: string;
        days: number;
        scale: 'day' | 'week' | 'month' | 'custom';
      }) => void;
      renderToolbar?: (el: HTMLElement) => void | (() => void);
    }
  ) =>
    mountDomBoard(parent, 'gantt', {
      ...opts,
      // Bridge ui.* single-arg handlers to contribution (ctx, payload) shape
      onToolbarAction: opts.onToolbarAction
        ? (_ctx: unknown, payload: unknown) =>
            opts.onToolbarAction?.(payload as { actionId: string })
        : undefined,
      onScaleChange: opts.onScaleChange
        ? (_ctx: unknown, payload: unknown) =>
            opts.onScaleChange?.(
              payload as { scale: 'day' | 'week' | 'month' | 'custom' }
            )
        : undefined,
      onRangeChange: opts.onRangeChange
        ? (_ctx: unknown, payload: unknown) =>
            opts.onRangeChange?.(
              payload as {
                start: string;
                end: string;
                days: number;
                scale: 'day' | 'week' | 'month' | 'custom';
              }
            )
        : undefined,
      renderToolbar: opts.renderToolbar
        ? (el: HTMLElement) => opts.renderToolbar?.(el)
        : undefined,
    }),
  table: (
    parent: HTMLElement,
    opts: {
      columns: Array<{ id: string; label: string }>;
      rows?: unknown[];
      items?: unknown[];
      /**
       * Participate in GlobalGridEnhancer (column prefs). Default true.
       * Pass false to opt out.
       */
      gridEnhancer?: boolean;
      /** Board-level row actions (icon / text / both). Override per row via `row.actions`. */
      rowActions?: Array<{
        id: string;
        label: string;
        icon?: string;
        variant?: 'primary' | 'secondary' | 'danger';
        display?: 'icon' | 'text' | 'both';
        disabled?: boolean;
      }>;
      onItemClick?: (payload: unknown) => void;
      onRowAction?: (payload: {
        actionId: string;
        rowId?: string;
        itemId?: string;
        row?: unknown;
      }) => void;
    }
  ) => mountDomBoard(parent, 'table', opts),
  list: (
    parent: HTMLElement,
    opts: {
      items: unknown[];
      /** Board-level item actions (icon / text / both). Override per item via `item.actions`. */
      rowActions?: Array<{
        id: string;
        label: string;
        icon?: string;
        variant?: 'primary' | 'secondary' | 'danger';
        display?: 'icon' | 'text' | 'both';
        disabled?: boolean;
      }>;
      onItemClick?: (payload: unknown) => void;
      onRowAction?: (payload: {
        actionId: string;
        rowId?: string;
        itemId?: string;
        item?: unknown;
      }) => void;
    }
  ) => mountDomBoard(parent, 'list', opts),
  chart: (
    parent: HTMLElement,
    opts: {
      chart: {
        kind?: 'bar' | 'line' | 'donut';
        labels: string[];
        series: Array<{ name: string; values: number[]; color?: string }>;
      };
      /** Allowlisted kinds for the picker. Default bar|line|donut. */
      chartKinds?: Array<'bar' | 'line' | 'donut'>;
      /** Show Bar / Line / Donut switcher. Default true. */
      showKindPicker?: boolean;
      onItemClick?: (payload: unknown) => void;
      onKindChange?: (payload: { kind: 'bar' | 'line' | 'donut' }) => void;
    }
  ) => mountDomBoard(parent, 'chart', opts),
  emptyState: (
    parent: HTMLElement,
    opts: {
      label?: string;
      content?: string;
      toolbarActions?: Array<{
        id: string;
        label: string;
        variant?: 'primary' | 'secondary' | 'danger';
        disabled?: boolean;
      }>;
      onToolbarAction?: (payload: { actionId: string }) => void;
      onClick?: (payload: unknown) => void;
    }
  ) => mountDomBoard(parent, 'emptyState', opts),
  metric: (
    parent: HTMLElement,
    opts: {
      items: unknown[];
      onItemClick?: (payload: unknown) => void;
    }
  ) => mountDomBoard(parent, 'metric', opts),
  tree: (
    parent: HTMLElement,
    opts: {
      items: unknown[];
      onItemClick?: (payload: unknown) => void;
      onChange?: (payload: unknown) => void;
    }
  ) => mountDomBoard(parent, 'tree', opts),
  timeline: (
    parent: HTMLElement,
    opts: {
      items: unknown[];
      onItemClick?: (payload: unknown) => void;
    }
  ) => mountDomBoard(parent, 'timeline', opts),
};

function mountDomBoard(
  parent: HTMLElement,
  type: string,
  opts: Record<string, unknown>
): {
  destroy: () => void;
  update: (partial: Record<string, unknown>) => void;
  setItems: (items: unknown[]) => void;
  setColumns: (columns: unknown) => void;
  setRows: (rows: unknown[]) => void;
  setSeries: (chart: unknown) => void;
} {
  // Lazy React mount so plain uiKit stays usable before React hydrates boards.
  const wrap = document.createElement('div');
  wrap.className = 'mb-3';
  parent.appendChild(wrap);
  let state: Record<string, unknown> = { ...opts, type, id: `ui-${type}-${Date.now()}`, addonKey: 'ui' };
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const React = require('react') as typeof import('react');
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { createRoot } = require('react-dom/client') as typeof import('react-dom/client');
  const root = createRoot(wrap);

  const renderBoard = () => {
    let node: unknown = null;
    const ctx = {};
    const contribution = {
      id: String(state.id),
      addonKey: 'ui',
      target: 'addons.host',
      region: 'header',
      type,
      label: state.label,
      content: state.content,
      columns: state.columns,
      items: state.items,
      rows: state.rows,
      chart: state.chart,
      chartKinds: state.chartKinds,
      showKindPicker: state.showKindPicker,
      scale: state.scale,
      scales: state.scales,
      rangeStart: state.rangeStart,
      rangeEnd: state.rangeEnd,
      showToolbar: state.showToolbar,
      showColumnPicker: state.showColumnPicker,
      toolbarActions: state.toolbarActions,
      filters: state.filters,
      rowActions: state.rowActions,
      gridEnhancer: state.gridEnhancer,
      onClick: (_c: unknown, p: unknown) => (state.onClick as ((p: unknown) => void) | undefined)?.(p),
      onItemClick: (_c: unknown, p: unknown) => (state.onItemClick as ((p: unknown) => void) | undefined)?.(p),
      onItemMove: (_c: unknown, p: unknown) => (state.onItemMove as ((p: unknown) => void) | undefined)?.(p),
      onItemResize: (_c: unknown, p: unknown) =>
        (state.onItemResize as ((p: unknown) => void) | undefined)?.(p),
      onRowAction: (_c: unknown, p: unknown) =>
        (state.onRowAction as ((p: unknown) => void) | undefined)?.(p),
      onKindChange: (_c: unknown, p: unknown) =>
        (state.onKindChange as ((p: unknown) => void) | undefined)?.(p),
      onToolbarAction: (_c: unknown, p: unknown) =>
        (state.onToolbarAction as ((p: unknown) => void) | undefined)?.(p),
      onFilterChange: state.onFilterChange,
      onColumnVisibilityChange: state.onColumnVisibilityChange,
      onScaleChange: state.onScaleChange,
      onRangeChange: state.onRangeChange,
      renderToolbar: state.renderToolbar,
      onChange: (_c: unknown, p: unknown) => (state.onChange as ((p: unknown) => void) | undefined)?.(p),
    };
    if (type === 'kanban') {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const Comp = require('../../components/addons/AddonKanbanBoard').default;
      node = React.createElement(Comp, { contribution, ctx });
    } else if (type === 'gantt') {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const Comp = require('../../components/addons/AddonGanttBoard').default;
      node = React.createElement(Comp, { contribution, ctx });
    } else if (type === 'table') {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const Comp = require('../../components/addons/AddonTableBoard').default;
      node = React.createElement(Comp, { contribution, ctx });
    } else if (type === 'list') {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const Comp = require('../../components/addons/AddonListBoard').default;
      node = React.createElement(Comp, { contribution, ctx });
    } else if (type === 'chart') {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const Comp = require('../../components/addons/AddonChartBoard').default;
      node = React.createElement(Comp, { contribution, ctx });
    } else if (type === 'emptyState') {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const Comp = require('../../components/addons/AddonEmptyState').default;
      node = React.createElement(Comp, { contribution, ctx });
    } else if (type === 'metric') {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const Comp = require('../../components/addons/AddonMetricBoard').default;
      node = React.createElement(Comp, { contribution, ctx });
    } else if (type === 'tree') {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const Comp = require('../../components/addons/AddonTreeBoard').default;
      node = React.createElement(Comp, { contribution, ctx });
    } else if (type === 'timeline') {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const Comp = require('../../components/addons/AddonTimelineBoard').default;
      node = React.createElement(Comp, { contribution, ctx });
    }
    root.render(node as never);
  };

  renderBoard();

  return {
    destroy: () => {
      root.unmount();
      wrap.remove();
    },
    update: (partial) => {
      state = { ...state, ...partial };
      renderBoard();
    },
    setItems: (items) => {
      state = { ...state, items };
      renderBoard();
    },
    setColumns: (columns) => {
      state = { ...state, columns };
      renderBoard();
    },
    setRows: (rows) => {
      state = { ...state, rows };
      renderBoard();
    },
    setSeries: (chart) => {
      state = { ...state, chart };
      renderBoard();
    },
  };
}
