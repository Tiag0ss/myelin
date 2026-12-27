import { renderSimpleMarkdown } from './simpleMarkdown';
import { listAddonTsuiComponents } from './tsuiAllowlist';
import { mountReactWidget } from './mountWidget';
import { addonHostActions } from './hostActions';
import {
  addonUiTabButtonClass,
  resolveAddonUiTabsActiveId,
  type AddonUiTabDef,
} from './uiTabs';

export type AddonUiFieldHandle = {
  value: string;
  checked?: boolean;
  values?: string[];
  element: HTMLElement;
};

function mountUiReact(
  parent: HTMLElement,
  render: () => unknown,
  className = 'mb-3 w-full min-w-0'
): HTMLElement {
  const wrap = document.createElement('div');
  wrap.className = className;
  wrap.setAttribute('data-addon-ui', 'true');
  parent.appendChild(wrap);
  mountReactWidget(wrap, render as () => import('react').ReactElement);
  return wrap;
}

function mountUiField(
  parent: HTMLElement,
  props: Record<string, unknown>
): AddonUiFieldHandle {
  const state = {
    value: props.value == null ? '' : String(props.value),
    checked: !!props.checked,
    values: Array.isArray(props.value) ? (props.value as unknown[]).map(String) : [],
  };
  const wrap = mountUiReact(parent, () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const React = require('react') as typeof import('react');
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const Field = require('../../components/addons/AddonUiField').default;
    return React.createElement(Field, {
      ...props,
      value: props.kind === 'multiselect' ? state.values : state.value,
      checked: state.checked,
      onTextChange: (value: string) => {
        state.value = value;
        (props.onTextChange as ((v: string) => void) | undefined)?.(value);
      },
      onNumberChange: (value: number | null) => {
        state.value = value == null ? '' : String(value);
        (props.onNumberChange as ((v: number | null) => void) | undefined)?.(value);
      },
      onListChange: (values: string[]) => {
        state.values = values;
        state.value = values[0] || '';
        (props.onListChange as ((v: string[]) => void) | undefined)?.(values);
      },
      onCheckedChange: (checked: boolean) => {
        state.checked = checked;
        (props.onCheckedChange as ((v: boolean) => void) | undefined)?.(checked);
      },
      onFilesChange: props.onFilesChange,
      onJsonChange: (value: unknown) => {
        state.value = typeof value === 'string' ? value : JSON.stringify(value);
        (props.onJsonChange as ((v: unknown) => void) | undefined)?.(value);
      },
    });
  });
  return {
    get value() {
      return state.value;
    },
    set value(next: string) {
      state.value = next;
    },
    get checked() {
      return state.checked;
    },
    set checked(next: boolean) {
      state.checked = next;
    },
    get values() {
      return state.values;
    },
    element: wrap,
  };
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
    const wrap = mountUiReact(
      parent,
      () => {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const React = require('react') as typeof import('react');
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const { AddonUiButton } = require('../../components/addons/AddonUiButton');
        return React.createElement(AddonUiButton, opts);
      },
      'inline-flex max-w-full align-middle'
    );
    return wrap;
  },
  textField: (parent: HTMLElement, opts: { label?: string; value?: string; placeholder?: string; onChange?: (v: string) => void }) =>
    mountUiField(parent, {
      kind: 'text',
      label: opts.label,
      value: opts.value,
      placeholder: opts.placeholder,
      onTextChange: opts.onChange,
    }),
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
  ) =>
    mountUiField(parent, {
      kind: 'number',
      label: opts.label,
      value: opts.value,
      placeholder: opts.placeholder,
      min: opts.min,
      max: opts.max,
      step: opts.step,
      onNumberChange: opts.onChange,
    }),
  dateField: (
    parent: HTMLElement,
    opts: {
      label?: string;
      value?: string;
      includeTime?: boolean;
      onChange?: (v: string) => void;
    }
  ) =>
    mountUiField(parent, {
      kind: opts.includeTime ? 'datetime' : 'date',
      label: opts.label,
      value: opts.value,
      onTextChange: opts.onChange,
    }),
  textarea: (parent: HTMLElement, opts: { label?: string; value?: string; placeholder?: string; onChange?: (v: string) => void }) =>
    mountUiField(parent, {
      kind: 'textarea',
      label: opts.label,
      value: opts.value,
      placeholder: opts.placeholder,
      onTextChange: opts.onChange,
    }),
  select: (
    parent: HTMLElement,
    opts: {
      label?: string;
      value?: string;
      options: Array<{ value: string; label: string }>;
      onChange?: (v: string) => void;
    }
  ) =>
    mountUiField(parent, {
      kind: 'select',
      label: opts.label,
      value: opts.value,
      options: opts.options,
      onTextChange: opts.onChange,
    }),
  multiselect: (
    parent: HTMLElement,
    opts: {
      label?: string;
      value?: string[];
      options: Array<{ value: string; label: string }>;
      onChange?: (v: string[]) => void;
    }
  ) =>
    mountUiField(parent, {
      kind: 'multiselect',
      label: opts.label,
      value: opts.value,
      options: opts.options,
      onListChange: opts.onChange,
    }),
  radioGroup: (
    parent: HTMLElement,
    opts: {
      label?: string;
      name: string;
      value?: string;
      options: Array<{ value: string; label: string }>;
      onChange?: (v: string) => void;
    }
  ) =>
    mountUiField(parent, {
      kind: 'radio',
      label: opts.label,
      name: opts.name,
      value: opts.value,
      options: opts.options,
      onTextChange: opts.onChange,
    }),
  checkbox: (parent: HTMLElement, opts: { label: string; checked?: boolean; onChange?: (v: boolean) => void }) =>
    mountUiField(parent, {
      kind: 'checkbox',
      label: opts.label,
      checked: opts.checked,
      onCheckedChange: opts.onChange,
    }),
  file: (
    parent: HTMLElement,
    opts: {
      label?: string;
      accept?: string;
      multiple?: boolean;
      onChange?: (files: File[]) => void;
    }
  ) =>
    mountUiField(parent, {
      kind: 'file',
      label: opts.label,
      accept: opts.accept,
      multiple: opts.multiple,
      onFilesChange: opts.onChange,
    }),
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
    return mountUiReact(
      parent,
      () => {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const React = require('react') as typeof import('react');
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const { AddonUiBadge } = require('../../components/addons/AddonUiButton');
        return React.createElement(AddonUiBadge, opts);
      },
      'inline-flex max-w-full align-middle'
    );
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
  ) =>
    mountUiField(parent, {
      kind: 'json',
      label: opts.label,
      value: opts.value,
      onJsonChange: opts.onChange,
    }),
  /** Allowlisted TSUI component names addons may pass to `ui.tsui` / `type: 'tsui'`. */
  tsuiComponents: () => listAddonTsuiComponents(),
  /**
   * Mount any allowlisted TSUI component. Nested `children` may be text or more nodes.
   * Example: `{ component: 'FloatLabel', props: { label: 'Title' }, children: { component: 'TextBox', props: { placeholder: ' ' } } }`
   */
  tsui: (
    parent: HTMLElement,
    spec: {
      component: string;
      props?: Record<string, unknown>;
      children?: unknown;
    }
  ) => {
    let current = spec;
    const wrap = document.createElement('div');
    wrap.className = 'mb-3 w-full min-w-0';
    wrap.setAttribute('data-addon-ui', 'true');
    parent.appendChild(wrap);
    const render = () => {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const React = require('react') as typeof import('react');
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const Tree = require('../../components/addons/AddonTsuiTree').default;
      return React.createElement(Tree, { node: current });
    };
    const mounted = mountReactWidget(wrap, render);
    return {
      element: wrap,
      update: (partial: Partial<typeof spec>) => {
        current = { ...current, ...partial };
        mounted.rerender();
      },
      destroy: () => {
        mounted.destroy();
        wrap.remove();
      },
    };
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
      // onToolbarAction: leave as single-arg from opts — mountDomBoard already
      // adapts contribution (ctx, payload) → ui handler (payload). Do not double-wrap.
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
      // onToolbarAction: single-arg from opts; mountDomBoard adapts (ctx, payload).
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
