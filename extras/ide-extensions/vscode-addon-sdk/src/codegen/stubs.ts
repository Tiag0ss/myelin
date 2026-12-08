import { slugify } from '../naming';

const OPTION_LINES =
  `  options: [{ value: 'a', label: 'Option A' }, { value: 'b', label: 'Option B' }],\n`;

/** Generate a contribute(...) stub for a given type. */
export function contributionStub(
  contribId: string,
  target: string,
  region: string,
  type: string,
  label: string
): string {
  if (type === 'tab') {
    const tabId = slugify(label) || 'extra';
    return (
      `MyelinAddon.contribute({\n` +
      `  id: ${JSON.stringify(contribId)},\n` +
      `  target: ${JSON.stringify(target)},\n` +
      `  region: 'tabs',\n` +
      `  type: 'tab',\n` +
      `  tabId: ${JSON.stringify(tabId)},\n` +
      `  label: ${JSON.stringify(label)},\n` +
      `  order: 50,\n` +
      `});\n` +
      `\n` +
      `MyelinAddon.contribute({\n` +
      `  id: ${JSON.stringify(contribId + '.body')},\n` +
      `  target: ${JSON.stringify(target)},\n` +
      `  region: ${JSON.stringify('tab.' + tabId)},\n` +
      `  type: 'panel',\n` +
      `  order: 10,\n` +
      `  render(el) {\n` +
      `    MyelinAddon.ui.helpText(el, ${JSON.stringify(label + ' tab body')});\n` +
      `  },\n` +
      `});\n`
    );
  }

  if (type === 'button') {
    return (
      `MyelinAddon.contribute({\n` +
      `  id: ${JSON.stringify(contribId)},\n` +
      `  target: ${JSON.stringify(target)},\n` +
      `  region: ${JSON.stringify(region)},\n` +
      `  type: 'button',\n` +
      `  label: ${JSON.stringify(label)},\n` +
      `  variant: 'primary', // primary | secondary | danger\n` +
      `  order: 10,\n` +
      `  onClick() {\n` +
      `    MyelinAddon.ui.toast({ type: 'info', message: ${JSON.stringify(label)} });\n` +
      `  },\n` +
      `});\n`
    );
  }

  if (type === 'link') {
    return (
      `MyelinAddon.contribute({\n` +
      `  id: ${JSON.stringify(contribId)},\n` +
      `  target: ${JSON.stringify(target)},\n` +
      `  region: ${JSON.stringify(region)},\n` +
      `  type: 'link',\n` +
      `  label: ${JSON.stringify(label)},\n` +
      `  href: 'https://example.com',\n` +
      `  order: 10,\n` +
      `});\n`
    );
  }

  if (type === 'help' || type === 'heading' || type === 'markdown' || type === 'badge') {
    return (
      `MyelinAddon.contribute({\n` +
      `  id: ${JSON.stringify(contribId)},\n` +
      `  target: ${JSON.stringify(target)},\n` +
      `  region: ${JSON.stringify(region)},\n` +
      `  type: ${JSON.stringify(type)},\n` +
      (type === 'badge' ? `  variant: 'primary',\n` : '') +
      `  content: ${JSON.stringify(
        type === 'markdown' ? `**${label}** — short note` : label
      )},\n` +
      (type !== 'help' && type !== 'markdown' ? `  label: ${JSON.stringify(label)},\n` : '') +
      `  order: 10,\n` +
      `});\n`
    );
  }

  if (type === 'divider') {
    return (
      `MyelinAddon.contribute({\n` +
      `  id: ${JSON.stringify(contribId)},\n` +
      `  target: ${JSON.stringify(target)},\n` +
      `  region: ${JSON.stringify(region)},\n` +
      `  type: 'divider',\n` +
      `  order: 10,\n` +
      `});\n`
    );
  }

  if (type === 'kanban') {
    return (
      `const board = MyelinAddon.contribute({\n` +
      `  id: ${JSON.stringify(contribId)},\n` +
      `  target: ${JSON.stringify(target)},\n` +
      `  region: ${JSON.stringify(region)},\n` +
      `  type: 'kanban',\n` +
      `  columns: [{ id: 'todo', label: 'To do' }, { id: 'done', label: 'Done' }],\n` +
      `  items: [{ id: '1', columnId: 'todo', title: ${JSON.stringify(label)} }],\n` +
      `  order: 10,\n` +
      `  onItemMove(ctx, payload) {\n` +
      `    MyelinAddon.ui.toast({ type: 'info', message: 'Moved ' + payload.itemId });\n` +
      `  },\n` +
      `});\n` +
      `// board.setItems([...]); board.destroy();\n`
    );
  }

  if (type === 'gantt') {
    return (
      `MyelinAddon.contribute({\n` +
      `  id: ${JSON.stringify(contribId)},\n` +
      `  target: ${JSON.stringify(target)},\n` +
      `  region: ${JSON.stringify(region)},\n` +
      `  type: 'gantt',\n` +
      `  scale: 'week',\n` +
      `  items: [{ id: '1', label: ${JSON.stringify(label)}, start: '2026-01-06', end: '2026-01-10' }],\n` +
      `  order: 10,\n` +
      `  onItemResize(ctx, payload) {\n` +
      `    MyelinAddon.ui.toast({ type: 'info', message: payload.start + ' → ' + payload.end });\n` +
      `  },\n` +
      `});\n`
    );
  }

  if (type === 'emptyState') {
    return (
      `MyelinAddon.contribute({\n` +
      `  id: ${JSON.stringify(contribId)},\n` +
      `  target: ${JSON.stringify(target)},\n` +
      `  region: ${JSON.stringify(region)},\n` +
      `  type: 'emptyState',\n` +
      `  label: ${JSON.stringify(label || 'Nothing here yet')},\n` +
      `  content: 'Add your first item to get started.',\n` +
      `  toolbarActions: [{ id: 'create', label: 'Create', variant: 'primary' }],\n` +
      `  order: 10,\n` +
      `  onToolbarAction(ctx, { actionId }) {\n` +
      `    MyelinAddon.ui.toast({ type: 'info', message: actionId });\n` +
      `  },\n` +
      `});\n`
    );
  }

  if (type === 'metric') {
    return (
      `MyelinAddon.contribute({\n` +
      `  id: ${JSON.stringify(contribId)},\n` +
      `  target: ${JSON.stringify(target)},\n` +
      `  region: ${JSON.stringify(region)},\n` +
      `  type: 'metric',\n` +
      `  items: [{ id: '1', label: ${JSON.stringify(label || 'Open')}, value: 3, trend: 'up' }],\n` +
      `  order: 10,\n` +
      `  onItemClick(ctx, payload) {},\n` +
      `});\n`
    );
  }

  if (type === 'tree') {
    return (
      `MyelinAddon.contribute({\n` +
      `  id: ${JSON.stringify(contribId)},\n` +
      `  target: ${JSON.stringify(target)},\n` +
      `  region: ${JSON.stringify(region)},\n` +
      `  type: 'tree',\n` +
      `  items: [\n` +
      `    { id: 'root', label: ${JSON.stringify(label || 'Root')} },\n` +
      `    { id: 'child', parentId: 'root', label: 'Child' },\n` +
      `  ],\n` +
      `  order: 10,\n` +
      `  onItemClick(ctx, payload) {},\n` +
      `});\n`
    );
  }

  if (type === 'timeline') {
    return (
      `MyelinAddon.contribute({\n` +
      `  id: ${JSON.stringify(contribId)},\n` +
      `  target: ${JSON.stringify(target)},\n` +
      `  region: ${JSON.stringify(region)},\n` +
      `  type: 'timeline',\n` +
      `  items: [{ id: '1', title: ${JSON.stringify(label || 'Event')}, at: '2026-12-01' }],\n` +
      `  order: 10,\n` +
      `  onItemClick(ctx, payload) {},\n` +
      `});\n`
    );
  }

  if (type === 'table' || type === 'list' || type === 'chart') {
    if (type === 'chart') {
      return (
        `MyelinAddon.contribute({\n` +
        `  id: ${JSON.stringify(contribId)},\n` +
        `  target: ${JSON.stringify(target)},\n` +
        `  region: ${JSON.stringify(region)},\n` +
        `  type: 'chart',\n` +
        `  chart: { kind: 'bar', labels: ['A', 'B'], series: [{ name: 'Series', values: [3, 5] }] },\n` +
        `  order: 10,\n` +
        `});\n`
      );
    }
    if (type === 'list') {
      return (
        `MyelinAddon.contribute({\n` +
        `  id: ${JSON.stringify(contribId)},\n` +
        `  target: ${JSON.stringify(target)},\n` +
        `  region: ${JSON.stringify(region)},\n` +
        `  type: 'list',\n` +
        `  items: [{ id: '1', title: ${JSON.stringify(label)} }],\n` +
        `  order: 10,\n` +
        `});\n`
      );
    }
    return (
      `MyelinAddon.contribute({\n` +
      `  id: ${JSON.stringify(contribId)},\n` +
      `  target: ${JSON.stringify(target)},\n` +
      `  region: ${JSON.stringify(region)},\n` +
      `  type: 'table',\n` +
      `  columns: [{ id: 'name', label: 'Name' }],\n` +
      `  rows: [{ id: '1', cells: { name: ${JSON.stringify(label)} } }],\n` +
      `  order: 10,\n` +
      `});\n`
    );
  }

  if (
    type === 'text' ||
    type === 'textarea' ||
    type === 'number' ||
    type === 'date' ||
    type === 'datetime' ||
    type === 'select' ||
    type === 'multiselect' ||
    type === 'radio' ||
    type === 'checkbox' ||
    type === 'file' ||
    type === 'json'
  ) {
    let extra = '';
    if (type === 'select' || type === 'multiselect' || type === 'radio') {
      extra = OPTION_LINES;
    }
    if (type === 'file') {
      extra = `  accept: '.pdf,image/*',\n  multiple: false,\n`;
    }
    if (type === 'number') {
      extra = `  min: 0,\n  step: 1,\n`;
    }
    if (type === 'json') {
      extra = `  content: '{\\n  \"key\": \"value\"\\n}',\n`;
    }
    return (
      `MyelinAddon.contribute({\n` +
      `  id: ${JSON.stringify(contribId)},\n` +
      `  target: ${JSON.stringify(target)},\n` +
      `  region: ${JSON.stringify(region)},\n` +
      `  type: ${JSON.stringify(type)},\n` +
      `  label: ${JSON.stringify(label)},\n` +
      extra +
      `  order: 10,\n` +
      `  // Optional: MyelinAddon.on('entity:beforeSave', …) / afterSave\n` +
      `});\n`
    );
  }

  return (
    `MyelinAddon.contribute({\n` +
    `  id: ${JSON.stringify(contribId)},\n` +
    `  target: ${JSON.stringify(target)},\n` +
    `  region: ${JSON.stringify(region)},\n` +
    `  type: 'panel',\n` +
    `  order: 10,\n` +
    `  render(el) {\n` +
    `    MyelinAddon.ui.helpText(el, ${JSON.stringify(label)});\n` +
    `  },\n` +
    `});\n`
  );
}

/** UI kit snippet for page module render(el) bodies. */
export function pageUiStub(kind: string, label: string): string {
  if (kind === 'button') {
    return (
      `    MyelinAddon.ui.button(el, {\n` +
      `      label: ${JSON.stringify(label)},\n` +
      `      variant: 'primary',\n` +
      `      onClick() {\n` +
      `        MyelinAddon.ui.toast({ type: 'info', message: ${JSON.stringify(label)} });\n` +
      `      },\n` +
      `    });\n`
    );
  }
  if (kind === 'textField') {
    return (
      `    MyelinAddon.ui.textField(el, {\n` +
      `      label: ${JSON.stringify(label)},\n` +
      `      placeholder: '',\n` +
      `    });\n`
    );
  }
  if (kind === 'textarea') {
    return (
      `    MyelinAddon.ui.textarea(el, {\n` +
      `      label: ${JSON.stringify(label)},\n` +
      `      placeholder: '',\n` +
      `    });\n`
    );
  }
  if (kind === 'numberField') {
    return (
      `    MyelinAddon.ui.numberField(el, {\n` +
      `      label: ${JSON.stringify(label)},\n` +
      `      min: 0,\n` +
      `    });\n`
    );
  }
  if (kind === 'heading') {
    return `    MyelinAddon.ui.heading(el, ${JSON.stringify(label)});\n`;
  }
  if (kind === 'divider') {
    return `    MyelinAddon.ui.divider(el);\n`;
  }
  if (kind === 'markdown') {
    return `    MyelinAddon.ui.markdown(el, ${JSON.stringify(`**${label}**`)} );\n`;
  }
  if (kind === 'tabs') {
    return (
      `    MyelinAddon.ui.tabs(el, {\n` +
      `      activeId: 'one',\n` +
      `      tabs: [\n` +
      `        {\n` +
      `          id: 'one',\n` +
      `          label: ${JSON.stringify(label)},\n` +
      `          render(panel) {\n` +
      `            MyelinAddon.ui.helpText(panel, ${JSON.stringify(label + ' tab')});\n` +
      `          },\n` +
      `        },\n` +
      `        {\n` +
      `          id: 'two',\n` +
      `          label: 'More',\n` +
      `          render(panel) {\n` +
      `            MyelinAddon.ui.helpText(panel, 'Second tab');\n` +
      `          },\n` +
      `        },\n` +
      `      ],\n` +
      `    });\n`
    );
  }
  return `    MyelinAddon.ui.helpText(el, ${JSON.stringify(label)});\n`;
}
