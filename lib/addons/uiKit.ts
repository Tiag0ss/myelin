const inputClass =
  'w-full px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 text-sm';
const buttonClass =
  'inline-flex items-center h-10 px-4 rounded-lg text-sm font-medium bg-blue-600 hover:bg-blue-700 text-white disabled:opacity-50';
const labelClass = 'block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1';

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
  button: (parent: HTMLElement, opts: { label: string; onClick?: () => void; className?: string }) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = opts.className || buttonClass;
    btn.textContent = opts.label;
    if (opts.onClick) btn.addEventListener('click', () => opts.onClick?.());
    parent.appendChild(btn);
    return btn;
  },
  textField: (parent: HTMLElement, opts: { label?: string; value?: string; placeholder?: string; onChange?: (v: string) => void }) => {
    const wrap = document.createElement('div');
    wrap.className = 'mb-3';
    if (opts.label) {
      const lab = document.createElement('label');
      lab.className = labelClass;
      lab.textContent = opts.label;
      wrap.appendChild(lab);
    }
    const input = document.createElement('input');
    input.type = 'text';
    input.className = inputClass;
    input.value = opts.value || '';
    if (opts.placeholder) input.placeholder = opts.placeholder;
    input.addEventListener('input', () => opts.onChange?.(input.value));
    wrap.appendChild(input);
    parent.appendChild(wrap);
    return input;
  },
  textarea: (parent: HTMLElement, opts: { label?: string; value?: string; placeholder?: string; onChange?: (v: string) => void }) => {
    const wrap = document.createElement('div');
    wrap.className = 'mb-3';
    if (opts.label) {
      const lab = document.createElement('label');
      lab.className = labelClass;
      lab.textContent = opts.label;
      wrap.appendChild(lab);
    }
    const input = document.createElement('textarea');
    input.className = inputClass + ' min-h-[80px]';
    input.value = opts.value || '';
    if (opts.placeholder) input.placeholder = opts.placeholder;
    input.addEventListener('input', () => opts.onChange?.(input.value));
    wrap.appendChild(input);
    parent.appendChild(wrap);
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
    const wrap = document.createElement('div');
    wrap.className = 'mb-3';
    if (opts.label) {
      const lab = document.createElement('label');
      lab.className = labelClass;
      lab.textContent = opts.label;
      wrap.appendChild(lab);
    }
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
    wrap.appendChild(select);
    parent.appendChild(wrap);
    return select;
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
  helpText: (parent: HTMLElement, text: string) => {
    const p = document.createElement('p');
    p.className = 'text-sm text-gray-500 dark:text-gray-400 mb-2';
    p.textContent = text;
    parent.appendChild(p);
    return p;
  },
};
