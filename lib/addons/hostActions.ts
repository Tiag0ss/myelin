type NavigateFn = (path: string) => void;
type OpenIdFn = (id: number) => void;
type OverlayFn = (opts: {
  title: string;
  render: (el: HTMLElement) => void | (() => void);
  size?: 'sm' | 'md' | 'lg' | 'xl';
}) => { close: () => void };

let navigateFn: NavigateFn = () => {};
let openTaskFn: OpenIdFn = () => {};
let openTicketFn: OpenIdFn = () => {};
let openProjectFn: OpenIdFn = () => {};
let modalFn: OverlayFn = () => ({ close: () => {} });
let drawerFn: OverlayFn = () => ({ close: () => {} });

export function bindAddonHostActions(opts: {
  navigate?: NavigateFn;
  openTask?: OpenIdFn;
  openTicket?: OpenIdFn;
  openProject?: OpenIdFn;
  modal?: OverlayFn;
  drawer?: OverlayFn;
}): void {
  if (opts.navigate) navigateFn = opts.navigate;
  if (opts.openTask) openTaskFn = opts.openTask;
  if (opts.openTicket) openTicketFn = opts.openTicket;
  if (opts.openProject) openProjectFn = opts.openProject;
  if (opts.modal) modalFn = opts.modal;
  if (opts.drawer) drawerFn = opts.drawer;
}

function assertInternalPath(path: string): string {
  const p = String(path || '').trim();
  if (!p.startsWith('/') || p.startsWith('//') || /^https?:/i.test(p)) {
    throw new Error('navigate() only allows in-app paths starting with /');
  }
  return p;
}

export const addonHostActions = {
  navigate: (path: string) => navigateFn(assertInternalPath(path)),
  openTask: (taskId: number) => openTaskFn(Number(taskId)),
  openTicket: (ticketId: number) => openTicketFn(Number(ticketId)),
  openProject: (projectId: number) => openProjectFn(Number(projectId)),
  modal: (opts: Parameters<OverlayFn>[0]) => modalFn(opts),
  drawer: (opts: Parameters<OverlayFn>[0]) => drawerFn(opts),
};
