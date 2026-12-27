/* Sample SDK — Myelin addon (hostApi 2)
 *
 * - Sidebar → Extensions → Sample SDK (single menu → /demos)
 * - Note composer on each known contribution target
 * - Task Detail: save-with-task field + Sample notes tab + form bridge
 * - Project Detail → Sample boards tab: contribute boards + widgets
 * - /demos: Status · Notes · Overlays · Boards · Widgets · Form bridge
 */
(function () {
  var TABLE = 'Addon_SampleSdk_Notes';
  var noteDraft = '';
  var ADDON_ID = 'sample-sdk';
  var FIELD_ID = 'sample-sdk.note-field';
  /** Session bus log for Status tab (survives ui.tabs remounts). */
  var sessionBusLog = [];
  function pushSessionBus(line) {
    sessionBusLog.unshift(new Date().toLocaleTimeString() + '  ' + line);
    if (sessionBusLog.length > 40) sessionBusLog.length = 40;
  }

  /**
   * Note composer on every host. Prefer `header` (AddonPageChrome); detail slots
   * use richer regions where available.
   */
  var SCREEN_NOTE_HOSTS = [
    { target: 'dashboard.page', region: 'header', title: 'Dashboard' },
    { target: 'projects.page', region: 'header', title: 'Projects list' },
    { target: 'project.detail', region: 'header', title: 'Project detail' },
    { target: 'planning.page', region: 'header', title: 'Planning' },
    { target: 'timesheet.page', region: 'header', title: 'Timesheet' },
    { target: 'expenses.page', region: 'header', title: 'Expenses' },
    { target: 'call-records.page', region: 'header', title: 'Call records' },
    { target: 'work-summary.page', region: 'header', title: 'Work summary' },
    { target: 'tickets.page', region: 'header', title: 'Tickets list' },
    { target: 'ticket.detail', region: 'sidebar', title: 'Ticket detail' },
    { target: 'task.detail', region: 'details.end', title: 'Task detail' },
    { target: 'memos.page', region: 'header', title: 'Memos' },
    { target: 'customers.page', region: 'header', title: 'Customers list' },
    { target: 'customer.detail', region: 'header', title: 'Customer detail' },
    { target: 'applications.page', region: 'header', title: 'Applications list' },
    { target: 'application.detail', region: 'header', title: 'Application detail' },
    { target: 'products.page', region: 'header', title: 'Products list' },
    { target: 'product.detail', region: 'header', title: 'Product detail' },
    { target: 'organizations.page', region: 'header', title: 'Organizations list' },
    { target: 'organization.detail', region: 'header', title: 'Organization detail' },
    { target: 'users.page', region: 'header', title: 'Users list' },
    { target: 'user.detail', region: 'header', title: 'User detail' },
    { target: 'reporting.page', region: 'header', title: 'Reporting' },
    { target: 'web-reports.page', region: 'header', title: 'Web reports' },
    { target: 'administration.page', region: 'header', title: 'Administration' },
    { target: 'profile.page', region: 'header', title: 'Profile' },
    { target: 'notifications.page', region: 'header', title: 'Notifications' },
    { target: 'approvals.page', region: 'header', title: 'Approvals' },
    { target: 'vacation-approvals.page', region: 'header', title: 'Vacation approvals' },
    { target: 'out-of-office-approvals.page', region: 'header', title: 'Out of office approvals' },
    { target: 'dev-support.page', region: 'header', title: 'Dev support' },
    { target: 'docs.page', region: 'header', title: 'Docs / User manual' },
    { target: 'portal.dashboard', region: 'header', title: 'Customer portal dashboard' },
    { target: 'reports.page', region: 'header', title: 'Legacy reports redirect' },
    // `addons.host` is owned by registerPage renders (avoid double composer with AddonPageChrome)
    // Domain form / detail modals
    { target: 'time-entry.form', region: 'header', title: 'Time entry form' },
    { target: 'call-record.form', region: 'header', title: 'Call record form' },
    { target: 'customer.form', region: 'header', title: 'Customer form' },
    { target: 'project.form', region: 'header', title: 'Project form' },
    { target: 'project.edit', region: 'header', title: 'Project edit modal' },
    { target: 'timer.start', region: 'header', title: 'Start timer' },
    { target: 'allocation.detail', region: 'header', title: 'Allocation detail' },
    { target: 'reporting.task', region: 'header', title: 'Reporting task detail' },
    { target: 'expense.form', region: 'header', title: 'Expense form' },
    { target: 'memo.form', region: 'header', title: 'Memo form' },
    { target: 'ticket.form', region: 'header', title: 'Create ticket' },
    { target: 'user.form', region: 'header', title: 'User form' },
    { target: 'organization.form', region: 'header', title: 'Organization form' },
  ];

  function escapeHtml(s) {
    return String(s || '').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  function taskIdFromCtx(ctx) {
    var task = ctx && ctx.task;
    if (!task) return null;
    var id = task.Id != null ? task.Id : task.id;
    var n = Number(id);
    return Number.isFinite(n) && n > 0 ? n : null;
  }

  function ticketIdFromCtx(ctx) {
    var ticket = ctx && ctx.ticket;
    if (!ticket) return null;
    var id = ticket.Id != null ? ticket.Id : ticket.id;
    var n = Number(id);
    return Number.isFinite(n) && n > 0 ? n : null;
  }

  function resolveEntityRef(ctx, hostTarget) {
    var tid = taskIdFromCtx(ctx);
    if (tid) return 'task:' + tid;
    var kid = ticketIdFromCtx(ctx);
    if (kid) return 'ticket:' + kid;

    var path = typeof location !== 'undefined' ? String(location.pathname || '') : '';
    var patterns = [
      [/^\/projects\/(\d+)/, 'project'],
      [/^\/customers\/(\d+)/, 'customer'],
      [/^\/applications\/(\d+)/, 'application'],
      [/^\/products\/(\d+)/, 'product'],
      [/^\/organizations\/(\d+)/, 'organization'],
      [/^\/users\/(\d+)/, 'user'],
      [/^\/tickets\/(\d+)/, 'ticket'],
    ];
    for (var i = 0; i < patterns.length; i++) {
      var m = path.match(patterns[i][0]);
      if (m) return patterns[i][1] + ':' + m[1];
    }
    if (path && path !== '/') return path;
    return hostTarget;
  }

  function formatNoteRow(r) {
    var bits = ['#' + (r.Id || '')];
    if (r.HostTarget) bits.push(String(r.HostTarget));
    if (r.EntityRef) bits.push(String(r.EntityRef));
    else if (r.TaskId) bits.push('task:' + r.TaskId);
    return (
      '<li><span class="text-xs text-gray-500 dark:text-gray-400">' +
      escapeHtml(bits.join(' · ')) +
      '</span><br/>' +
      escapeHtml(r.Note) +
      '</li>'
    );
  }

  function loadNotesInto(listEl, opts) {
    opts = opts || {};
    var filters = {};
    if (opts.hostTarget) filters.HostTarget = opts.hostTarget;
    return MyelinAddon.api.addonData
      .list(TABLE, { limit: opts.limit || 50, addonKey: ADDON_ID, filters: filters })
      .then(function (res) {
        var rows = (res && res.data) || [];
        if (!Array.isArray(rows) || rows.length === 0) {
          listEl.innerHTML =
            '<li>No notes yet for this filter. Type below and click Save note.</li>';
          return;
        }
        // Newest first when Id asc from API
        var ordered = rows.slice().sort(function (a, b) {
          return Number(b.Id || 0) - Number(a.Id || 0);
        });
        if (opts.limit) ordered = ordered.slice(0, opts.limit);
        listEl.innerHTML = ordered.map(formatNoteRow).join('');
      });
  }

  function saveNote(payload) {
    return MyelinAddon.api.addonData.create(TABLE, payload, { addonKey: ADDON_ID });
  }

  function renderNoteComposer(el, ctx, host, options) {
    options = options || {};
    var showRecent = options.showRecent !== false;
    el.innerHTML = '';
    var wrap = document.createElement('div');
    wrap.className =
      'rounded-lg border border-gray-200 dark:border-gray-700 bg-white/80 dark:bg-gray-900/40 p-3 space-y-2';
    el.appendChild(wrap);

    MyelinAddon.ui.helpText(
      wrap,
      'Sample note · ' + host.title + ' (' + host.target + ')'
    );

    if (showRecent) {
      var recent = document.createElement('ul');
      recent.className = 'list-disc pl-5 text-sm text-gray-700 dark:text-gray-300 space-y-1 mb-2';
      wrap.appendChild(recent);
      loadNotesInto(recent, { hostTarget: host.target, limit: 3 }).catch(function (err) {
        recent.innerHTML =
          '<li>Failed to load: ' + escapeHtml(err && err.message ? err.message : err) + '</li>';
      });
    }

    var draft = '';
    MyelinAddon.ui.textarea(wrap, {
      label: 'Add a note',
      placeholder: 'Saved to Addon_SampleSdk_Notes for this screen',
      onChange: function (v) {
        draft = String(v || '');
      },
    });

    var actions = document.createElement('div');
    actions.className = 'flex flex-wrap gap-2';
    wrap.appendChild(actions);

    MyelinAddon.ui.button(actions, {
      label: 'Save note',
      onClick: function () {
        var text = String(draft || '').trim();
        if (!text) {
          MyelinAddon.ui.toast({ type: 'info', message: 'Type a note first' });
          return;
        }
        var body = {
          HostTarget: host.target,
          EntityRef: resolveEntityRef(ctx, host.target),
          Note: text,
        };
        var tid = taskIdFromCtx(ctx);
        if (tid) body.TaskId = tid;

        saveNote(body).then(function (res) {
          if (res && res.success) {
            draft = '';
            MyelinAddon.ui.toast({
              type: 'success',
              message: 'Sample note saved on ' + host.title,
            });
            renderNoteComposer(el, MyelinAddon.getContext(), host, options);
            if (typeof options.onSaved === 'function') {
              options.onSaved();
            }
          } else {
            MyelinAddon.ui.toast({
              type: 'error',
              message: (res && res.message) || 'Failed to save note',
            });
          }
        }).catch(function (err) {
          MyelinAddon.ui.toast({
            type: 'error',
            message: String(err && err.message ? err.message : err),
          });
        });
      },
    });
  }

  function registerScreenNoteHost(host) {
    MyelinAddon.contribute({
      id: 'sample-sdk.note.' + host.target,
      target: host.target,
      region: host.region,
      type: 'panel',
      order: 1,
      render: function (el, ctx) {
        renderNoteComposer(el, ctx || {}, host);
      },
    });
  }

  MyelinAddon.register({
    id: ADDON_ID,
    setup: function () {
      // Demo: before/afterSave on all domain form entities (client lifecycle).
      [
        'task',
        'ticket',
        'time-entry',
        'call-record',
        'customer',
        'project',
        'timer',
        'allocation',
        'expense',
        'memo',
        'user',
        'organization',
        'application',
        'product',
      ].forEach(function (entity) {
        MyelinAddon.on(entity + ':beforeSave', function (payload) {
          if (typeof console !== 'undefined' && console.debug) {
            console.debug('[sample-sdk] ' + entity + ':beforeSave', payload && payload.created);
          }
        });
        MyelinAddon.on(entity + ':afterSave', function (payload) {
          if (typeof console !== 'undefined' && console.debug) {
            console.debug(
              '[sample-sdk] ' + entity + ':afterSave',
              payload && payload.success,
              payload && payload.error
            );
          }
        });
      });

      MyelinAddon.on('task:afterSave', async function (payload) {
        if (!payload || payload.success === false) {
          MyelinAddon.ui.toast({
            type: 'error',
            message: (payload && payload.error) || 'Task save failed (sample afterSave)',
          });
          return;
        }
        var taskId = payload.taskId;
        if (!taskId) return;
        var values = payload.addonFieldValues || {};
        var text = values[FIELD_ID] != null ? values[FIELD_ID] : noteDraft;
        text = String(text || '').trim();
        if (!text) return;

        var res = await saveNote({
          HostTarget: 'task.detail',
          EntityRef: 'task:' + taskId,
          TaskId: taskId,
          Note: text,
        });
        if (res.success) {
          noteDraft = '';
          MyelinAddon.ui.toast({ type: 'success', message: 'Sample note saved with the task' });
        } else {
          MyelinAddon.ui.toast({
            type: 'error',
            message: res.message || 'Task saved, but sample note failed',
          });
        }
      });

      SCREEN_NOTE_HOSTS.forEach(registerScreenNoteHost);

      MyelinAddon.contribute({
        id: FIELD_ID,
        target: 'task.detail',
        region: 'details.afterDescription',
        type: 'textarea',
        order: 10,
        label: 'Sample note (saves with task)',
        placeholder: 'Also saved when you save the task — or use Save note below',
        onChange: function (_ctx, value) {
          noteDraft = String(value || '');
        },
      });

      MyelinAddon.contribute({
        id: 'sample-sdk.extra-tab',
        target: 'task.detail',
        region: 'tabs',
        type: 'tab',
        tabId: 'sample-notes-tab',
        label: 'Sample notes',
        order: 50,
        render: function (el) {
          el.innerHTML = '';
          MyelinAddon.ui.helpText(el, 'All notes stored by this addon (newest first):');
          var list = document.createElement('ul');
          list.className = 'list-disc pl-5 text-sm text-gray-700 dark:text-gray-300 space-y-1';
          el.appendChild(list);
          loadNotesInto(list, { limit: 50 }).catch(function (err) {
            list.innerHTML =
              '<li>Failed to load notes: ' +
              escapeHtml(err && err.message ? err.message : err) +
              '</li>';
          });
        },
      });

      // Extra tab + per-tab body on project detail (validates PageTabs merge + tab.* regions)
      MyelinAddon.contribute({
        id: 'sample-sdk.project-extra-tab',
        target: 'project.detail',
        region: 'tabs',
        type: 'tab',
        tabId: 'sample-project-notes',
        label: 'Sample notes',
        order: 80,
        render: function (el, ctx) {
          el.innerHTML = '';
          MyelinAddon.ui.helpText(
            el,
            'Sample project tab — host target project.detail / tabs. Project: ' +
              ((ctx && ctx.project && (ctx.project.id || ctx.project.Id)) || '—')
          );
          var list = document.createElement('ul');
          list.className = 'list-disc pl-5 text-sm text-gray-700 dark:text-gray-300 space-y-1';
          el.appendChild(list);
          loadNotesInto(list, { hostTarget: 'project.detail', limit: 20 }).catch(function (err) {
            list.innerHTML =
              '<li>Failed: ' + escapeHtml(err && err.message ? err.message : err) + '</li>';
          });
        },
      });

      MyelinAddon.contribute({
        id: 'sample-sdk.project-overview-body',
        target: 'project.detail',
        region: 'tab.overview',
        type: 'panel',
        order: 1,
        render: function (el) {
          el.innerHTML = '';
          MyelinAddon.ui.helpText(
            el,
            'Sample · tab.overview — only visible on the project Overview tab.'
          );
        },
      });

      MyelinAddon.contribute({
        id: 'sample-sdk.task-checklist-body',
        target: 'task.detail',
        region: 'tab.checklist',
        type: 'panel',
        order: 1,
        render: function (el) {
          el.innerHTML = '';
          MyelinAddon.ui.helpText(
            el,
            'Sample · tab.checklist — only visible on the Checklist tab.'
          );
        },
      });

      MyelinAddon.contribute({
        id: 'sample-sdk.ticket-extra-tab',
        target: 'ticket.detail',
        region: 'tabs',
        type: 'tab',
        tabId: 'sample-ticket-notes',
        label: 'Sample notes',
        order: 60,
        render: function (el) {
          el.innerHTML = '';
          MyelinAddon.ui.helpText(el, 'Sample ticket tab — notes for ticket.detail');
          var list = document.createElement('ul');
          list.className = 'list-disc pl-5 text-sm text-gray-700 dark:text-gray-300 space-y-1';
          el.appendChild(list);
          loadNotesInto(list, { hostTarget: 'ticket.detail', limit: 20 }).catch(function (err) {
            list.innerHTML =
              '<li>Failed: ' + escapeHtml(err && err.message ? err.message : err) + '</li>';
          });
        },
      });

      // ── hostApi 2 demos ───────────────────────────────────────────────────
      MyelinAddon.i18n.register({
        en: {
          'sample.hello': 'Hello from Sample SDK',
          'sample.sdkTitle': 'Sample SDK — SDK demos',
        },
        pt: {
          'sample.hello': 'Olá do Sample SDK',
          'sample.sdkTitle': 'Sample SDK — demos do SDK',
        },
      });

      function openSampleModal() {
        var dlg = MyelinAddon.ui.modal({
          title: MyelinAddon.i18n.t('sample.sdkTitle'),
          size: 'md',
          render: function (body) {
            MyelinAddon.ui.helpText(body, 'Addon-owned modal via MyelinAddon.ui.modal');
            MyelinAddon.ui.textField(body, {
              label: 'Demo field',
              placeholder: 'Type anything',
              onChange: function () {},
            });
            MyelinAddon.ui.button(body, {
              label: 'Close',
              variant: 'primary',
              onClick: function () {
                dlg.close();
              },
            });
          },
        });
      }

      function openSampleDrawer() {
        MyelinAddon.ui.drawer({
          title: 'Sample drawer',
          size: 'lg',
          render: function (body) {
            MyelinAddon.ui.markdown(
              body,
              'Use **ui.drawer** for longer helper UI.\n\n- Modal / drawer\n- Boards\n- Form bridge'
            );
            MyelinAddon.ui.button(body, {
              label: MyelinAddon.i18n.t('sample.hello'),
              onClick: function () {
                MyelinAddon.ui.toast({
                  type: 'info',
                  message: MyelinAddon.i18n.t('sample.hello'),
                });
              },
            });
          },
        });
      }

      MyelinAddon.contribute({
        id: 'sample-sdk.projects-modal',
        target: 'projects.page',
        region: 'actions',
        type: 'button',
        label: 'Sample modal',
        variant: 'secondary',
        order: 20,
        when: function (ctx) {
          return !ctx.isCustomerUser;
        },
        onClick: function () {
          openSampleModal();
        },
      });

      MyelinAddon.contribute({
        id: 'sample-sdk.projects-drawer',
        target: 'projects.page',
        region: 'actions',
        type: 'button',
        label: 'Sample drawer',
        variant: 'secondary',
        order: 21,
        when: function (ctx) {
          return !ctx.isCustomerUser;
        },
        onClick: function () {
          openSampleDrawer();
        },
      });

      MyelinAddon.contribute({
        id: 'sample-sdk.projects-demos-page',
        target: 'projects.page',
        region: 'actions',
        type: 'button',
        label: 'Sample demos',
        variant: 'secondary',
        order: 22,
        when: function (ctx) {
          return !ctx.isCustomerUser;
        },
        onClick: function () {
          MyelinAddon.navigate('/addons/sample-sdk/demos');
        },
      });

      MyelinAddon.contribute({
        id: 'sample-sdk.prefix-title',
        target: 'task.detail',
        region: 'actions',
        type: 'button',
        label: 'Prefix title (form)',
        variant: 'secondary',
        order: 30,
        onClick: function () {
          var fields = MyelinAddon.form.listFields();
          var name = MyelinAddon.form.getField('taskName');
          var result = MyelinAddon.form.setField(
            'taskName',
            '[Sample] ' + String(name == null ? '' : name)
          );
          if (!result.ok) {
            MyelinAddon.ui.toast({
              type: 'error',
              message: result.reason || 'setField failed',
            });
            return;
          }
          MyelinAddon.ui.toast({
            type: 'success',
            message:
              'Form bridge updated taskName (' +
              (fields && fields.length ? fields.length : 0) +
              ' allowlisted fields)',
          });
        },
      });

      MyelinAddon.contribute({
        id: 'sample-sdk.task-modal',
        target: 'task.detail',
        region: 'actions',
        type: 'button',
        label: 'Sample modal',
        variant: 'secondary',
        order: 31,
        onClick: function () {
          openSampleModal();
        },
      });

      MyelinAddon.form.subscribe('*', function (name, value) {
        if (typeof console !== 'undefined' && console.debug) {
          console.debug('[sample-sdk] form change', name, value);
        }
      });

      // Project Detail — contribute boards on a dedicated tab (not buried in header)
      MyelinAddon.contribute({
        id: 'sample-sdk.boards-tab',
        target: 'project.detail',
        region: 'tabs',
        type: 'tab',
        tabId: 'sample-boards',
        label: 'Sample boards',
        order: 55,
        render: function (el) {
          el.innerHTML = '';
          MyelinAddon.ui.heading(el, 'contribute() boards');
          MyelinAddon.ui.helpText(
            el,
            'These boards use type kanban/gantt/table/list/chart on region tab.sample-boards. Same patterns also render on Extensions → Sample SDK via ui.*.'
          );
        },
      });

      var riskBoard = MyelinAddon.contribute({
        id: 'sample-sdk.risk-kanban',
        target: 'project.detail',
        region: 'tab.sample-boards',
        type: 'kanban',
        order: 10,
        showColumnPicker: true,
        toolbarActions: [{ id: 'refresh-risks', label: 'Refresh', variant: 'secondary' }],
        filters: [
          { id: 'q', label: 'Search', type: 'search', placeholder: 'Search cards…' },
          {
            id: 'assignee',
            label: 'Assignee',
            type: 'select',
            field: 'meta.assignee',
            placeholder: 'All assignees',
            options: [
              { value: 'Ada', label: 'Ada' },
              { value: 'Bob', label: 'Bob' },
            ],
          },
          {
            id: 'priority',
            label: 'Priority',
            type: 'select',
            field: 'meta.priority',
            placeholder: 'All priorities',
            options: [
              { value: 'High', label: 'High' },
              { value: 'Low', label: 'Low' },
            ],
          },
        ],
        columns: [
          { id: 'open', label: 'Open', color: '#2563eb' },
          { id: 'watching', label: 'Watching', color: '#d97706' },
          { id: 'done', label: 'Done', color: '#059669' },
        ],
        items: [
          {
            id: 'r1',
            columnId: 'open',
            title: 'Vendor delay',
            subtitle: 'Ship from EU warehouse',
            color: '#ef4444',
            badge: 'Risk',
            meta: { assignee: 'Ada', priority: 'High', hours: '8h', dueDate: 'Dec 12' },
          },
          {
            id: 'r2',
            columnId: 'watching',
            title: 'Scope creep',
            subtitle: 'Extra reporting asks',
            color: '#f59e0b',
            meta: { assignee: 'Bob', priority: 'Low', hours: '4h' },
          },
          {
            id: 'r3',
            columnId: 'open',
            title: 'API quota',
            subtitle: 'Rate limit near ceiling',
            color: '#ef4444',
            meta: { assignee: 'Ada', priority: 'High', tags: ['infra'] },
          },
        ],
        onFilterChange: function (_ctx, payload) {
          if (typeof console !== 'undefined' && console.debug) {
            console.debug('[sample-sdk] kanban filter', payload);
          }
        },
        onColumnVisibilityChange: function (_ctx, payload) {
          MyelinAddon.ui.toast({
            type: 'info',
            message:
              'Columns visible: ' +
              (((payload && payload.visibleColumnIds) || []).join(', ') || 'none'),
          });
        },
        onToolbarAction: function (_ctx, payload) {
          MyelinAddon.ui.toast({
            type: 'info',
            message: 'Kanban action: ' + ((payload && payload.actionId) || '?'),
          });
        },
        onItemMove: function (_ctx, payload) {
          MyelinAddon.ui.toast({
            type: 'info',
            message:
              'Kanban move: ' +
              ((payload && payload.itemId) || '?') +
              ' → ' +
              ((payload && payload.toColumnId) || '?'),
          });
        },
        onItemClick: function (_ctx, payload) {
          MyelinAddon.ui.toast({
            type: 'info',
            message: 'Kanban click: ' + ((payload && payload.itemId) || '?'),
          });
        },
      });

      MyelinAddon.contribute({
        id: 'sample-sdk.sample-gantt',
        target: 'project.detail',
        region: 'tab.sample-boards',
        type: 'gantt',
        order: 20,
        scale: 'week',
        scales: ['day', 'week', 'month', 'custom'],
        toolbarActions: [
          { id: 'export', label: 'Export CSV', variant: 'secondary' },
          { id: 'refresh', label: 'Refresh', variant: 'primary' },
        ],
        items: [
          {
            id: 'g-epic',
            label: 'Release epic',
            subtitle: 'Parent',
            start: '2026-12-01',
            end: '2026-12-22',
            color: '#4f46e5',
            badge: '80h',
            meta: { hours: '80h', accent: '#3730a3' },
          },
          {
            id: 'g1',
            parentId: 'g-epic',
            label: 'Discovery',
            subtitle: 'Research + scope',
            start: '2026-12-01',
            end: '2026-12-10',
            color: '#2563eb',
            badge: '24h',
            meta: { hours: '24h', accent: '#1e40af' },
          },
          {
            id: 'g2',
            parentId: 'g-epic',
            label: 'Build',
            subtitle: 'Implementation',
            start: '2026-12-08',
            end: '2026-12-20',
            color: '#059669',
            badge: '40h',
            meta: { hours: '40h', accent: '#047857' },
          },
          {
            id: 'g2a',
            parentId: 'g2',
            label: 'API',
            start: '2026-12-08',
            end: '2026-12-14',
            color: '#10b981',
            meta: { hours: '20h', accent: '#047857' },
          },
          {
            id: 'g2b',
            parentId: 'g2',
            label: 'UI',
            start: '2026-12-12',
            end: '2026-12-20',
            color: '#34d399',
            meta: { hours: '20h', accent: '#047857' },
          },
          {
            id: 'g3',
            label: 'QA pass',
            subtitle: 'Regression',
            start: '2026-12-15',
            end: '2026-12-22',
            color: '#d97706',
            badge: '16h',
            meta: { hours: '16h', accent: '#b45309' },
          },
        ],
        onToolbarAction: function (_ctx, payload) {
          MyelinAddon.ui.toast({
            type: 'info',
            message: 'Gantt action: ' + ((payload && payload.actionId) || '?'),
          });
        },
        onScaleChange: function (_ctx, payload) {
          MyelinAddon.ui.toast({
            type: 'info',
            message: 'Gantt scale: ' + ((payload && payload.scale) || '?'),
          });
        },
        onItemResize: function (_ctx, payload) {
          MyelinAddon.ui.toast({
            type: 'info',
            message: 'Gantt resize: ' + ((payload && payload.itemId) || '?'),
          });
        },
        renderToolbar: function (el) {
          el.innerHTML = '';
          MyelinAddon.ui.badge(el, { label: 'Addon slot', variant: 'secondary' });
        },
      });

      MyelinAddon.contribute({
        id: 'sample-sdk.sample-table',
        target: 'project.detail',
        region: 'tab.sample-boards',
        type: 'table',
        order: 30,
        gridEnhancer: true,
        columns: [
          { id: 'name', label: 'Name' },
          { id: 'owner', label: 'Owner' },
        ],
        rows: [
          { id: 't1', cells: { name: 'Alpha risk', owner: 'Ada' } },
          {
            id: 't2',
            cells: { name: 'Beta risk', owner: 'Bob' },
            actions: [
              { id: 'ping', label: 'Ping', display: 'text' },
              { id: 'delete', label: 'Delete', icon: 'Trash2', variant: 'danger' },
            ],
          },
        ],
        rowActions: [
          { id: 'edit', label: 'Edit', icon: 'Pencil' },
          { id: 'open', label: 'Open', icon: 'ExternalLink', display: 'both' },
          { id: 'delete', label: 'Delete', icon: 'Trash2', variant: 'danger' },
        ],
        onItemClick: function (_ctx, payload) {
          MyelinAddon.ui.toast({
            type: 'info',
            message: 'Table row: ' + ((payload && payload.itemId) || '?'),
          });
        },
        onRowAction: function (_ctx, payload) {
          MyelinAddon.ui.toast({
            type: 'info',
            message:
              'Table action: ' +
              ((payload && payload.actionId) || '?') +
              ' @ ' +
              ((payload && payload.rowId) || '?'),
          });
        },
      });

      MyelinAddon.contribute({
        id: 'sample-sdk.sample-list',
        target: 'project.detail',
        region: 'tab.sample-boards',
        type: 'list',
        order: 40,
        items: [
          { id: 'l1', title: 'Follow up ACME', subtitle: 'Due Friday', badge: 'Open' },
          { id: 'l2', title: 'Review estimate', subtitle: 'Owner: you', badge: 'Soon' },
        ],
        rowActions: [
          { id: 'view', label: 'View', icon: 'Eye' },
          { id: 'copy', label: 'Copy', icon: 'Copy', display: 'both' },
        ],
        onItemClick: function (_ctx, payload) {
          MyelinAddon.ui.toast({
            type: 'info',
            message: 'List item: ' + ((payload && payload.itemId) || '?'),
          });
        },
        onRowAction: function (_ctx, payload) {
          MyelinAddon.ui.toast({
            type: 'info',
            message:
              'List action: ' +
              ((payload && payload.actionId) || '?') +
              ' @ ' +
              ((payload && payload.itemId) || '?'),
          });
        },
      });

      var sampleChart = MyelinAddon.contribute({
        id: 'sample-sdk.sample-chart',
        target: 'project.detail',
        region: 'tab.sample-boards',
        type: 'chart',
        order: 50,
        showKindPicker: true,
        chartKinds: ['bar', 'line', 'donut'],
        chart: {
          kind: 'bar',
          labels: ['Mon', 'Tue', 'Wed'],
          series: [{ name: 'Hours', values: [2, 5, 3], color: '#3b82f6' }],
        },
        onKindChange: function (_ctx, payload) {
          MyelinAddon.ui.toast({
            type: 'info',
            message: 'Chart kind: ' + ((payload && payload.kind) || '?'),
          });
        },
      });

      MyelinAddon.contribute({
        id: 'sample-sdk.sample-metrics',
        target: 'project.detail',
        region: 'tab.sample-boards',
        type: 'metric',
        order: 55,
        items: [
          { id: 'open', label: 'Open', value: 3, trend: 'up', color: '#2563eb' },
          { id: 'done', label: 'Done', value: 8, trend: 'flat', color: '#059669' },
        ],
        onItemClick: function (_ctx, payload) {
          MyelinAddon.ui.toast({
            type: 'info',
            message: 'Metric: ' + ((payload && payload.metricId) || '?'),
          });
        },
      });

      MyelinAddon.contribute({
        id: 'sample-sdk.sample-tree',
        target: 'project.detail',
        region: 'tab.sample-boards',
        type: 'tree',
        order: 56,
        items: [
          { id: 'root', label: 'Workstream' },
          { id: 'c1', parentId: 'root', label: 'Discovery' },
          { id: 'c2', parentId: 'root', label: 'Build' },
        ],
        onItemClick: function (_ctx, payload) {
          MyelinAddon.ui.toast({
            type: 'info',
            message: 'Tree: ' + ((payload && payload.itemId) || '?'),
          });
        },
      });

      MyelinAddon.contribute({
        id: 'sample-sdk.sample-timeline',
        target: 'project.detail',
        region: 'tab.sample-boards',
        type: 'timeline',
        order: 57,
        items: [
          { id: 'tl1', title: 'Kickoff', at: '2026-12-01', color: '#3b82f6' },
          { id: 'tl2', title: 'First risk', subtitle: 'Vendor delay', at: '2026-12-03', color: '#ef4444' },
        ],
        onItemClick: function (_ctx, payload) {
          MyelinAddon.ui.toast({
            type: 'info',
            message: 'Timeline: ' + ((payload && payload.itemId) || '?'),
          });
        },
      });

      MyelinAddon.contribute({
        id: 'sample-sdk.sample-empty',
        target: 'project.detail',
        region: 'tab.sample-boards',
        type: 'emptyState',
        order: 58,
        label: 'No more sample boards',
        content: 'Use Extensions → Sample SDK → Widgets for richer demos.',
        toolbarActions: [{ id: 'open-widgets', label: 'Open demos', variant: 'secondary' }],
        onToolbarAction: function () {
          MyelinAddon.navigate('/addons/sample-sdk/demos');
        },
      });

      MyelinAddon.on('kanban:itemMove', function (ev) {
        pushSessionBus(
          'kanban:itemMove ' +
            ((ev && ev.itemId) || '?') +
            ' → ' +
            ((ev && ev.toColumnId) || '?')
        );
        if (typeof console !== 'undefined' && console.debug) {
          console.debug('[sample-sdk] bus kanban:itemMove', ev);
        }
      });
      MyelinAddon.on('kanban:filterChange', function (ev) {
        pushSessionBus(
          'kanban:filterChange ' +
            ((ev && ev.filterId) || '?') +
            '=' +
            JSON.stringify(ev && ev.value)
        );
      });
      MyelinAddon.on('gantt:scaleChange', function (ev) {
        pushSessionBus('gantt:scaleChange ' + ((ev && ev.scale) || '?'));
      });
      MyelinAddon.on('table:rowAction', function (ev) {
        pushSessionBus(
          'table:rowAction ' +
            ((ev && ev.actionId) || '?') +
            ' @ ' +
            ((ev && ev.rowId) || '?')
        );
      });
      MyelinAddon.on('list:rowAction', function (ev) {
        pushSessionBus(
          'list:rowAction ' +
            ((ev && ev.actionId) || '?') +
            ' @ ' +
            ((ev && ev.itemId) || '?')
        );
      });
      MyelinAddon.on('chart:kindChange', function (ev) {
        pushSessionBus('chart:kindChange ' + ((ev && ev.kind) || '?'));
      });
      MyelinAddon.on('chart:pointClick', function (ev) {
        pushSessionBus(
          'chart:pointClick ' +
            ((ev && ev.seriesName) || '?') +
            ' @ ' +
            ((ev && ev.label) || '?') +
            '=' +
            ((ev && ev.value) || '?')
        );
      });
      MyelinAddon.on('emptyState:action', function (ev) {
        pushSessionBus('emptyState:action ' + ((ev && ev.actionId) || '?'));
      });
      MyelinAddon.on('metric:click', function (ev) {
        pushSessionBus('metric:click ' + ((ev && ev.metricId) || '?'));
      });
      MyelinAddon.on('tree:select', function (ev) {
        pushSessionBus('tree:select ' + ((ev && ev.itemId) || '?'));
      });
      MyelinAddon.on('timeline:itemClick', function (ev) {
        pushSessionBus('timeline:itemClick ' + ((ev && ev.itemId) || '?'));
      });

      // Single Extensions menu → one page with ui.tabs sections
      MyelinAddon.registerPage({
        path: 'demos',
        title: 'Sample SDK',
        render: function (el) {
          el.innerHTML = '';
          MyelinAddon.ui.heading(el, MyelinAddon.i18n.t('sample.sdkTitle'));
          MyelinAddon.ui.helpText(
            el,
            'One menu, one page, sections via MyelinAddon.ui.tabs (PageTabs look). Host note composers still appear on other screens; Project → Sample boards shows contribute() boards.'
          );

          MyelinAddon.ui.tabs(el, {
            activeId: 'boards',
            tabs: [
              {
                id: 'status',
                label: 'Status',
                render: function (panel) {
                  MyelinAddon.ui.helpText(
                    panel,
                    'Quick sanity check that the addon page and toast host are wired.'
                  );
                  MyelinAddon.ui.button(panel, {
                    label: 'Ping toast',
                    onClick: function () {
                      MyelinAddon.ui.toast({
                        type: 'success',
                        message: 'Sample SDK OK',
                      });
                    },
                  });

                  MyelinAddon.ui.heading(panel, 'Events (bus)');
                  MyelinAddon.ui.markdown(
                    panel,
                    'Boards use **callbacks** and also emit bus events via `MyelinAddon.on(...)`.\n\n' +
                      'Session listeners (always on) fill the log below:\n' +
                      '`kanban:*`, `gantt:scaleChange`, `table|list:rowAction`, `chart:*`, `emptyState:action`, `metric:click`, `tree:select`, `timeline:itemClick`.\n\n' +
                      'Also: `{entity}:beforeSave` / `afterSave` (console), `form.subscribe("*")` on Task Detail.\n\n' +
                      'Try **Boards** / **Widgets**, then return here and **Refresh log**. Full matrix: docs/ADDONS.md.'
                  );
                  var eventLog = document.createElement('pre');
                  eventLog.className =
                    'text-xs p-3 rounded-lg border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900/40 overflow-x-auto max-h-48 whitespace-pre-wrap';
                  function paintLog() {
                    eventLog.textContent = sessionBusLog.length
                      ? sessionBusLog.join('\n')
                      : 'No bus events yet — use Boards (drag, filters, chart kind, row actions).';
                  }
                  paintLog();
                  panel.appendChild(eventLog);
                  var logRow = document.createElement('div');
                  logRow.className = 'flex flex-wrap gap-2 my-2';
                  panel.appendChild(logRow);
                  MyelinAddon.ui.button(logRow, {
                    label: 'Refresh log',
                    variant: 'secondary',
                    onClick: paintLog,
                  });
                  MyelinAddon.ui.button(logRow, {
                    label: 'Clear log',
                    onClick: function () {
                      sessionBusLog.length = 0;
                      paintLog();
                    },
                  });
                },
              },
              {
                id: 'notes',
                label: 'Notes',
                render: function (panel) {
                  MyelinAddon.ui.helpText(
                    panel,
                    'Notes from any screen composer, or saved with a task on Task Detail.'
                  );
                  var notesList = document.createElement('ul');
                  notesList.className =
                    'list-disc pl-5 text-sm text-gray-700 dark:text-gray-300 space-y-1 mt-2 mb-2';
                  var refreshNotes = function () {
                    notesList.innerHTML = '<li>Loading…</li>';
                    return loadNotesInto(notesList, { limit: 50 }).catch(function (err) {
                      notesList.innerHTML =
                        '<li>Failed: ' +
                        escapeHtml(err && err.message ? err.message : err) +
                        '</li>';
                    });
                  };
                  var composerHost = {
                    target: 'addons.host',
                    region: 'header',
                    title: 'Sample demos page',
                  };
                  var composer = document.createElement('div');
                  composer.className = 'mt-2 mb-3';
                  panel.appendChild(composer);
                  renderNoteComposer(composer, MyelinAddon.getContext(), composerHost, {
                    showRecent: false,
                    onSaved: refreshNotes,
                  });
                  panel.appendChild(notesList);
                  MyelinAddon.ui.button(panel, {
                    label: 'Refresh all notes',
                    onClick: function () {
                      refreshNotes();
                    },
                  });
                  refreshNotes();
                },
              },
              {
                id: 'overlays',
                label: 'Overlays',
                render: function (panel) {
                  MyelinAddon.ui.helpText(
                    panel,
                    'ui.modal, ui.drawer, i18n.t, navigate, and ui.tsui for any allowlisted TSUI component.'
                  );
                  MyelinAddon.ui.tsui(panel, {
                    component: 'Banner',
                    props: { tone: 'info' },
                    children: 'TSUI Banner mounted with MyelinAddon.ui.tsui',
                  });
                  var tsuiSelectValue = 'alpha';
                  var tsuiSelectOptions = [
                    { value: 'alpha', label: 'Alpha' },
                    { value: 'beta', label: 'Beta' },
                  ];
                  function tsuiSelectSpec() {
                    return {
                      component: 'FloatLabel',
                      props: { label: 'TSUI searchable', variant: 'in' },
                      children: {
                        component: 'SearchableSelect',
                        props: {
                          value: tsuiSelectValue,
                          options: tsuiSelectOptions,
                          onChange: function (value) {
                            tsuiSelectValue = value;
                            MyelinAddon.ui.toast({ type: 'info', message: 'TSUI select: ' + value });
                            tsuiSelect.update(tsuiSelectSpec());
                          },
                        },
                      },
                    };
                  }
                  var tsuiSelect = MyelinAddon.ui.tsui(panel, tsuiSelectSpec());
                  var row = document.createElement('div');
                  row.className = 'flex flex-wrap gap-2 my-2';
                  panel.appendChild(row);
                  MyelinAddon.ui.button(row, {
                    label: 'Open modal',
                    variant: 'primary',
                    onClick: openSampleModal,
                  });
                  MyelinAddon.ui.button(row, {
                    label: 'Open drawer',
                    variant: 'secondary',
                    onClick: openSampleDrawer,
                  });
                  MyelinAddon.ui.button(row, {
                    label: 'i18n toast',
                    onClick: function () {
                      MyelinAddon.ui.toast({
                        type: 'success',
                        message: MyelinAddon.i18n.t('sample.hello'),
                      });
                    },
                  });
                  MyelinAddon.ui.button(row, {
                    label: 'Go to Projects',
                    onClick: function () {
                      MyelinAddon.navigate('/projects');
                    },
                  });
                },
              },
              {
                id: 'boards',
                label: 'Boards',
                render: function (panel) {
                  MyelinAddon.ui.helpText(
                    panel,
                    'Each board type has its own sub-tab. Buttons update contribute() boards on Project → Sample boards.'
                  );

                  var boardCtrls = document.createElement('div');
                  boardCtrls.className = 'flex flex-wrap gap-2 my-2';
                  panel.appendChild(boardCtrls);
                  MyelinAddon.ui.button(boardCtrls, {
                    label: 'Add kanban card (project tab)',
                    onClick: function () {
                      if (riskBoard && riskBoard.setItems) {
                        riskBoard.setItems([
                          { id: 'r1', columnId: 'open', title: 'Vendor delay' },
                          { id: 'r2', columnId: 'watching', title: 'Scope creep' },
                          {
                            id: 'r' + Date.now(),
                            columnId: 'open',
                            title: 'New risk ' + new Date().toLocaleTimeString(),
                          },
                        ]);
                        MyelinAddon.ui.toast({
                          type: 'success',
                          message: 'Project Sample boards tab kanban updated',
                        });
                      }
                    },
                  });
                  MyelinAddon.ui.button(boardCtrls, {
                    label: 'Shuffle project chart',
                    onClick: function () {
                      if (sampleChart && sampleChart.setSeries) {
                        sampleChart.setSeries({
                          kind: 'line',
                          labels: ['A', 'B', 'C', 'D'],
                          series: [
                            {
                              name: 'Sample',
                              values: [
                                Math.round(Math.random() * 8),
                                Math.round(Math.random() * 8),
                                Math.round(Math.random() * 8),
                                Math.round(Math.random() * 8),
                              ],
                              color: '#10b981',
                            },
                          ],
                        });
                        MyelinAddon.ui.toast({
                          type: 'info',
                          message: 'Project Sample boards tab chart updated',
                        });
                      }
                    },
                  });

                  MyelinAddon.ui.tabs(panel, {
                    activeId: 'kanban',
                    tabs: [
                      {
                        id: 'kanban',
                        label: 'Kanban',
                        render: function (sub) {
                          MyelinAddon.ui.helpText(
                            sub,
                            'Project-style columns, column picker, customizable filters (search/select) with kanban:filterChange events, drag cards.'
                          );
                          var pageKanban = MyelinAddon.ui.kanban(sub, {
                            showColumnPicker: true,
                            toolbarActions: [{ id: 'add-card', label: '+ Card', variant: 'primary' }],
                            filters: [
                              { id: 'q', label: 'Search', type: 'search', placeholder: 'Search cards…' },
                              {
                                id: 'assignee',
                                label: 'Assignee',
                                type: 'select',
                                field: 'meta.assignee',
                                placeholder: 'All assignees',
                                options: [
                                  { value: 'Ada', label: 'Ada' },
                                  { value: 'Bob', label: 'Bob' },
                                ],
                              },
                              {
                                id: 'priority',
                                label: 'Priority',
                                type: 'select',
                                field: 'meta.priority',
                                placeholder: 'All priorities',
                                options: [
                                  { value: 'High', label: 'High' },
                                  { value: 'Low', label: 'Low' },
                                ],
                              },
                            ],
                            columns: [
                              { id: 'open', label: 'Open', color: '#2563eb' },
                              { id: 'watching', label: 'Watching', color: '#d97706' },
                              { id: 'done', label: 'Done', color: '#059669' },
                            ],
                            items: [
                              {
                                id: 'pk1',
                                columnId: 'open',
                                title: 'Vendor delay',
                                subtitle: 'Ship from EU warehouse',
                                color: '#ef4444',
                                badge: 'Risk',
                                meta: { assignee: 'Ada', priority: 'High', hours: '8h', dueDate: 'Dec 12' },
                              },
                              {
                                id: 'pk2',
                                columnId: 'watching',
                                title: 'Scope creep',
                                subtitle: 'Extra reporting asks',
                                color: '#f59e0b',
                                meta: { assignee: 'Bob', priority: 'Low', hours: '4h' },
                              },
                              {
                                id: 'pk3',
                                columnId: 'open',
                                title: 'API quota',
                                subtitle: 'Rate limit near ceiling',
                                color: '#ef4444',
                                meta: { assignee: 'Ada', priority: 'High', tags: ['infra'] },
                              },
                            ],
                            onFilterChange: function (payload) {
                              MyelinAddon.ui.toast({
                                type: 'info',
                                message:
                                  'Filter ' +
                                  ((payload && payload.filterId) || '?') +
                                  ' = ' +
                                  JSON.stringify(payload && payload.value),
                              });
                            },
                            onColumnVisibilityChange: function (payload) {
                              if (typeof console !== 'undefined' && console.debug) {
                                console.debug('[sample-sdk] column visibility', payload);
                              }
                            },
                            onToolbarAction: function (payload) {
                              if (payload && payload.actionId === 'add-card' && pageKanban && pageKanban.setItems) {
                                pageKanban.setItems([
                                  {
                                    id: 'pk1',
                                    columnId: 'open',
                                    title: 'Vendor delay',
                                    subtitle: 'Ship from EU warehouse',
                                    color: '#ef4444',
                                    badge: 'Risk',
                                    meta: { assignee: 'Ada', priority: 'High', hours: '8h' },
                                  },
                                  {
                                    id: 'pk2',
                                    columnId: 'watching',
                                    title: 'Scope creep',
                                    color: '#f59e0b',
                                    meta: { assignee: 'Bob', priority: 'Low' },
                                  },
                                  {
                                    id: 'pk3',
                                    columnId: 'open',
                                    title: 'API quota',
                                    color: '#ef4444',
                                    meta: { assignee: 'Ada', priority: 'High' },
                                  },
                                  {
                                    id: 'pk' + Date.now(),
                                    columnId: 'open',
                                    title: 'New ' + new Date().toLocaleTimeString(),
                                    color: '#6366f1',
                                    meta: { assignee: 'Ada', priority: 'Low' },
                                  },
                                ]);
                              }
                            },
                            onItemMove: function (payload) {
                              MyelinAddon.ui.toast({
                                type: 'info',
                                message:
                                  'ui.kanban move: ' +
                                  ((payload && payload.itemId) || '?') +
                                  ' → ' +
                                  ((payload && payload.toColumnId) || '?'),
                              });
                            },
                            onItemClick: function (payload) {
                              MyelinAddon.ui.toast({
                                type: 'info',
                                message:
                                  'ui.kanban click: ' + ((payload && payload.itemId) || '?'),
                              });
                            },
                          });
                        },
                      },
                      {
                        id: 'gantt',
                        label: 'Gantt',
                        render: function (sub) {
                          MyelinAddon.ui.helpText(
                            sub,
                            'Nav ‹ › / Today, view dropdown (Day/Week/Month/Custom dates), multi-level parentId tree, maximize, toolbarActions + renderToolbar slot.'
                          );
                          MyelinAddon.ui.gantt(sub, {
                            scale: 'week',
                            scales: ['day', 'week', 'month', 'custom'],
                            toolbarActions: [
                              { id: 'export', label: 'Export CSV', variant: 'secondary' },
                              { id: 'refresh', label: 'Refresh', variant: 'primary' },
                            ],
                            items: [
                              {
                                id: 'pg-epic',
                                label: 'Release epic',
                                subtitle: 'Parent',
                                start: '2026-12-01',
                                end: '2026-12-22',
                                color: '#4f46e5',
                                meta: { hours: '80h', accent: '#3730a3' },
                              },
                              {
                                id: 'pg1',
                                parentId: 'pg-epic',
                                label: 'Discovery',
                                subtitle: 'Research + scope',
                                start: '2026-12-01',
                                end: '2026-12-10',
                                color: '#2563eb',
                                meta: { hours: '24h', accent: '#1e40af' },
                              },
                              {
                                id: 'pg2',
                                parentId: 'pg-epic',
                                label: 'Build',
                                subtitle: 'Implementation',
                                start: '2026-12-08',
                                end: '2026-12-20',
                                color: '#059669',
                                meta: { hours: '40h', accent: '#047857' },
                              },
                              {
                                id: 'pg2a',
                                parentId: 'pg2',
                                label: 'API',
                                start: '2026-12-08',
                                end: '2026-12-14',
                                color: '#10b981',
                                meta: { hours: '20h', accent: '#047857' },
                              },
                              {
                                id: 'pg2b',
                                parentId: 'pg2',
                                label: 'UI',
                                start: '2026-12-12',
                                end: '2026-12-20',
                                color: '#34d399',
                                meta: { hours: '20h', accent: '#047857' },
                              },
                              {
                                id: 'pg3',
                                label: 'QA pass',
                                subtitle: 'Regression',
                                start: '2026-12-15',
                                end: '2026-12-22',
                                color: '#d97706',
                                meta: { hours: '16h', accent: '#b45309' },
                              },
                            ],
                            onToolbarAction: function (payload) {
                              MyelinAddon.ui.toast({
                                type: 'info',
                                message: 'ui.gantt action: ' + ((payload && payload.actionId) || '?'),
                              });
                            },
                            onScaleChange: function (payload) {
                              MyelinAddon.ui.toast({
                                type: 'info',
                                message: 'ui.gantt scale: ' + ((payload && payload.scale) || '?'),
                              });
                            },
                            onRangeChange: function (payload) {
                              if (typeof console !== 'undefined' && console.debug) {
                                console.debug('[sample-sdk] gantt range', payload);
                              }
                            },
                            onItemMove: function (payload) {
                              MyelinAddon.ui.toast({
                                type: 'info',
                                message:
                                  'ui.gantt move: ' +
                                  ((payload && payload.itemId) || '?') +
                                  ' ' +
                                  ((payload && payload.start) || '') +
                                  '→' +
                                  ((payload && payload.end) || ''),
                              });
                            },
                            onItemResize: function (payload) {
                              MyelinAddon.ui.toast({
                                type: 'info',
                                message:
                                  'ui.gantt resize: ' + ((payload && payload.itemId) || '?'),
                              });
                            },
                            renderToolbar: function (el) {
                              el.innerHTML = '';
                              MyelinAddon.ui.badge(el, { label: 'Addon slot', variant: 'secondary' });
                            },
                          });
                        },
                      },
                      {
                        id: 'table',
                        label: 'Table',
                        render: function (sub) {
                          MyelinAddon.ui.helpText(
                            sub,
                            'rowActions (icon/text/both) + gridEnhancer on/off. Host GlobalGridEnhancer when enabled.'
                          );
                          MyelinAddon.ui.heading(sub, 'Grid enhancer on');
                          MyelinAddon.ui.table(sub, {
                            gridEnhancer: true,
                            columns: [
                              { id: 'name', label: 'Name' },
                              { id: 'owner', label: 'Owner' },
                            ],
                            rows: [
                              { id: 'pt1', cells: { name: 'Alpha risk', owner: 'Ada' } },
                              { id: 'pt2', cells: { name: 'Beta risk', owner: 'Bob' } },
                            ],
                            rowActions: [
                              { id: 'edit', label: 'Edit', icon: 'Pencil' },
                              { id: 'open', label: 'Open', icon: 'ExternalLink', display: 'both' },
                              { id: 'delete', label: 'Delete', icon: 'Trash2', variant: 'danger' },
                            ],
                            onItemClick: function (payload) {
                              MyelinAddon.ui.toast({
                                type: 'info',
                                message: 'ui.table: ' + ((payload && payload.itemId) || '?'),
                              });
                            },
                            onRowAction: function (payload) {
                              MyelinAddon.ui.toast({
                                type: 'info',
                                message:
                                  'ui.table action: ' +
                                  ((payload && payload.actionId) || '?') +
                                  ' @ ' +
                                  ((payload && payload.rowId) || '?'),
                              });
                            },
                          });

                          MyelinAddon.ui.heading(sub, 'Grid enhancer off');
                          MyelinAddon.ui.table(sub, {
                            gridEnhancer: false,
                            columns: [
                              { id: 'code', label: 'Code' },
                              { id: 'status', label: 'Status' },
                            ],
                            rows: [
                              { id: 'plain1', cells: { code: 'R-01', status: 'Open' } },
                              { id: 'plain2', cells: { code: 'R-02', status: 'Closed' } },
                            ],
                          });
                        },
                      },
                      {
                        id: 'list',
                        label: 'List',
                        render: function (sub) {
                          MyelinAddon.ui.helpText(sub, 'Items with badges and per-row actions.');
                          MyelinAddon.ui.list(sub, {
                            items: [
                              { id: 'd1', title: 'Overlays tab', subtitle: 'modal / drawer / i18n' },
                              {
                                id: 'd2',
                                title: 'Form bridge',
                                subtitle: 'Task Detail → Prefix title (form)',
                              },
                              {
                                id: 'd3',
                                title: 'contribute() boards',
                                subtitle: 'Project → Sample boards tab',
                              },
                            ],
                            rowActions: [
                              { id: 'view', label: 'View', icon: 'Eye' },
                              { id: 'copy', label: 'Copy link', display: 'text' },
                            ],
                            onItemClick: function (payload) {
                              MyelinAddon.ui.toast({
                                type: 'info',
                                message: 'ui.list click: ' + ((payload && payload.itemId) || '?'),
                              });
                            },
                            onRowAction: function (payload) {
                              MyelinAddon.ui.toast({
                                type: 'info',
                                message:
                                  'ui.list action: ' +
                                  ((payload && payload.actionId) || '?') +
                                  ' @ ' +
                                  ((payload && payload.itemId) || '?'),
                              });
                            },
                          });
                        },
                      },
                      {
                        id: 'chart',
                        label: 'Chart',
                        render: function (sub) {
                          MyelinAddon.ui.helpText(
                            sub,
                            'Kinds: bar | line | donut. Use the picker, or setSeries({ kind, … }). Also fixed examples of each kind below.'
                          );

                          var interactive = MyelinAddon.ui.chart(sub, {
                            showKindPicker: true,
                            chartKinds: ['bar', 'line', 'donut'],
                            chart: {
                              kind: 'bar',
                              labels: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'],
                              series: [
                                { name: 'Planned', values: [4, 6, 5, 7, 3], color: '#3b82f6' },
                                { name: 'Actual', values: [3, 5, 6, 4, 5], color: '#10b981' },
                              ],
                            },
                            onKindChange: function (payload) {
                              MyelinAddon.ui.toast({
                                type: 'info',
                                message: 'chart kind: ' + ((payload && payload.kind) || '?'),
                              });
                            },
                            onItemClick: function (payload) {
                              MyelinAddon.ui.toast({
                                type: 'info',
                                message:
                                  'chart point: ' +
                                  ((payload && payload.seriesName) || '?') +
                                  ' @ ' +
                                  ((payload && payload.label) || '?') +
                                  ' = ' +
                                  ((payload && payload.value) || '?'),
                              });
                            },
                          });

                          var shuffleRow = document.createElement('div');
                          shuffleRow.className = 'flex flex-wrap gap-2 my-2';
                          sub.appendChild(shuffleRow);
                          MyelinAddon.ui.button(shuffleRow, {
                            label: 'Shuffle to line',
                            onClick: function () {
                              if (interactive && interactive.setSeries) {
                                interactive.setSeries({
                                  kind: 'line',
                                  labels: ['W1', 'W2', 'W3', 'W4'],
                                  series: [
                                    {
                                      name: 'Velocity',
                                      values: [
                                        2 + Math.round(Math.random() * 6),
                                        2 + Math.round(Math.random() * 6),
                                        2 + Math.round(Math.random() * 6),
                                        2 + Math.round(Math.random() * 6),
                                      ],
                                      color: '#8b5cf6',
                                    },
                                  ],
                                });
                              }
                            },
                          });
                          MyelinAddon.ui.button(shuffleRow, {
                            label: 'Shuffle to donut',
                            onClick: function () {
                              if (interactive && interactive.setSeries) {
                                interactive.setSeries({
                                  kind: 'donut',
                                  labels: ['Open', 'Watching', 'Done'],
                                  series: [
                                    {
                                      name: 'Status',
                                      values: [
                                        1 + Math.round(Math.random() * 4),
                                        1 + Math.round(Math.random() * 3),
                                        1 + Math.round(Math.random() * 5),
                                      ],
                                    },
                                  ],
                                });
                              }
                            },
                          });
                          MyelinAddon.ui.button(shuffleRow, {
                            label: 'Shuffle to bar',
                            onClick: function () {
                              if (interactive && interactive.setSeries) {
                                interactive.setSeries({
                                  kind: 'bar',
                                  labels: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'],
                                  series: [
                                    {
                                      name: 'Planned',
                                      values: [3, 5, 4, 6, 2].map(function (n) {
                                        return n + Math.round(Math.random() * 2);
                                      }),
                                      color: '#3b82f6',
                                    },
                                    {
                                      name: 'Actual',
                                      values: [2, 4, 5, 3, 4].map(function (n) {
                                        return n + Math.round(Math.random() * 2);
                                      }),
                                      color: '#10b981',
                                    },
                                  ],
                                });
                              }
                            },
                          });

                          MyelinAddon.ui.heading(sub, 'Fixed: bar');
                          MyelinAddon.ui.chart(sub, {
                            showKindPicker: false,
                            chart: {
                              kind: 'bar',
                              labels: ['Q1', 'Q2', 'Q3', 'Q4'],
                              series: [
                                { name: 'Revenue', values: [12, 18, 15, 22], color: '#2563eb' },
                              ],
                            },
                          });

                          MyelinAddon.ui.heading(sub, 'Fixed: line');
                          MyelinAddon.ui.chart(sub, {
                            showKindPicker: false,
                            chart: {
                              kind: 'line',
                              labels: ['Jan', 'Feb', 'Mar', 'Apr', 'May'],
                              series: [
                                { name: 'Burn', values: [8, 7, 9, 6, 5], color: '#ef4444' },
                                { name: 'Ideal', values: [10, 8, 6, 4, 2], color: '#94a3b8' },
                              ],
                            },
                          });

                          MyelinAddon.ui.heading(sub, 'Fixed: donut');
                          MyelinAddon.ui.chart(sub, {
                            showKindPicker: false,
                            chart: {
                              kind: 'donut',
                              labels: ['Open', 'Done'],
                              series: [{ name: 'Risks', values: [2, 1] }],
                            },
                          });
                        },
                      },
                    ],
                  });
                },
              },
              {
                id: 'widgets',
                label: 'Widgets',
                render: function (panel) {
                  MyelinAddon.ui.helpText(
                    panel,
                    'Phase-2 host widgets: emptyState, metric, tree, timeline (contribute + ui.*).'
                  );
                  MyelinAddon.ui.tabs(panel, {
                    activeId: 'empty',
                    tabs: [
                      {
                        id: 'empty',
                        label: 'Empty',
                        render: function (sub) {
                          MyelinAddon.ui.emptyState(sub, {
                            label: 'No risks yet',
                            content: 'Create a risk card from the Kanban demo, or wire addonData.create in your package.',
                            toolbarActions: [
                              { id: 'create', label: 'Create risk', variant: 'primary' },
                              { id: 'docs', label: 'Open docs', variant: 'secondary' },
                            ],
                            onToolbarAction: function (payload) {
                              MyelinAddon.ui.toast({
                                type: 'info',
                                message: 'emptyState: ' + ((payload && payload.actionId) || '?'),
                              });
                              if (payload && payload.actionId === 'docs') {
                                MyelinAddon.navigate('/docs');
                              }
                            },
                          });
                        },
                      },
                      {
                        id: 'metric',
                        label: 'Metric',
                        render: function (sub) {
                          MyelinAddon.ui.metric(sub, {
                            items: [
                              { id: 'open', label: 'Open risks', value: 3, trend: 'up', hint: 'vs last week', color: '#2563eb' },
                              { id: 'watch', label: 'Watching', value: 1, trend: 'flat', color: '#d97706' },
                              { id: 'done', label: 'Closed', value: 12, trend: 'down', hint: 'this sprint', color: '#059669' },
                              { id: 'hrs', label: 'Hours logged', value: '42:00:00', color: '#7c3aed' },
                            ],
                            onItemClick: function (payload) {
                              MyelinAddon.ui.toast({
                                type: 'info',
                                message: 'metric: ' + ((payload && payload.metricId) || '?'),
                              });
                            },
                          });
                        },
                      },
                      {
                        id: 'tree',
                        label: 'Tree',
                        render: function (sub) {
                          MyelinAddon.ui.tree(sub, {
                            items: [
                              { id: 'epics', label: 'Epics', badge: '2' },
                              { id: 'e1', parentId: 'epics', label: 'Release train', subtitle: 'Q1', color: '#4f46e5' },
                              { id: 'e1a', parentId: 'e1', label: 'API hardening' },
                              { id: 'e1b', parentId: 'e1', label: 'UI polish' },
                              { id: 'e2', parentId: 'epics', label: 'Ops readiness', color: '#059669' },
                              { id: 'risks', label: 'Risks', expanded: false },
                              { id: 'r1', parentId: 'risks', label: 'Vendor delay', badge: 'High' },
                            ],
                            onItemClick: function (payload) {
                              MyelinAddon.ui.toast({
                                type: 'info',
                                message: 'tree select: ' + ((payload && payload.itemId) || '?'),
                              });
                            },
                            onChange: function (payload) {
                              if (payload && payload.type === 'tree:toggle' && typeof console !== 'undefined' && console.debug) {
                                console.debug('[sample-sdk] tree toggle', payload);
                              }
                            },
                          });
                        },
                      },
                      {
                        id: 'timeline',
                        label: 'Timeline',
                        render: function (sub) {
                          MyelinAddon.ui.timeline(sub, {
                            items: [
                              {
                                id: 't1',
                                title: 'Risk opened',
                                subtitle: 'Vendor delay logged by Ada',
                                at: '2026-12-01 09:15',
                                color: '#ef4444',
                                badge: 'Risk',
                              },
                              {
                                id: 't2',
                                title: 'Moved to Watching',
                                subtitle: 'Waiting on EU warehouse',
                                at: '2026-12-03 14:02',
                                color: '#d97706',
                              },
                              {
                                id: 't3',
                                title: 'Note added',
                                subtitle: 'Follow-up Friday',
                                at: '2026-12-05 11:40',
                                color: '#3b82f6',
                                badge: 'Note',
                              },
                            ],
                            onItemClick: function (payload) {
                              MyelinAddon.ui.toast({
                                type: 'info',
                                message: 'timeline: ' + ((payload && payload.itemId) || '?'),
                              });
                            },
                          });
                        },
                      },
                    ],
                  });
                },
              },
              {
                id: 'form',
                label: 'Form bridge',
                render: function (panel) {
                  MyelinAddon.ui.heading(panel, 'What is the form bridge?');
                  MyelinAddon.ui.markdown(
                    panel,
                    'It is **not** a form you build here. It is a small API to read/write **allowlisted fields on the host screen that is currently focused** (Task Detail, Ticket Detail, Project Detail, create/edit modals, …).\n\n' +
                      '- `form.listFields()` → which fields the host exposes right now\n' +
                      '- `form.getField(name)` / `form.setField(name, value)` → read/write (returns `{ ok, reason? }`)\n' +
                      '- `form.subscribe(name|\'*\', handler)` → listen to host edits\n\n' +
                      'This demos page has **no entity form**, so the probe below should show an empty allowlist. The real demo lives on **Task Detail** → action **Prefix title (form)**.'
                  );

                  MyelinAddon.ui.heading(panel, 'Live probe (this page)');
                  var probeBox = document.createElement('pre');
                  probeBox.className =
                    'text-xs p-3 rounded-lg border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900/40 overflow-x-auto whitespace-pre-wrap';
                  panel.appendChild(probeBox);

                  function runProbe() {
                    var fields = MyelinAddon.form.listFields();
                    var taskName = MyelinAddon.form.getField('taskName');
                    var setAttempt = MyelinAddon.form.setField('taskName', '[probe]');
                    var lines = [
                      'listFields().length = ' + (fields ? fields.length : 0),
                      'listFields() = ' + JSON.stringify(fields || [], null, 2),
                      'getField("taskName") = ' + JSON.stringify(taskName),
                      'setField("taskName", "[probe]") = ' + JSON.stringify(setAttempt),
                      '',
                      fields && fields.length
                        ? 'A host form is bound — you can read/write allowlisted fields.'
                        : 'No host form on this page (expected). Open Task Detail to bind task.detail.',
                    ];
                    probeBox.textContent = lines.join('\n');
                  }
                  runProbe();

                  var probeRow = document.createElement('div');
                  probeRow.className = 'flex flex-wrap gap-2 my-2';
                  panel.appendChild(probeRow);
                  MyelinAddon.ui.button(probeRow, {
                    label: 'Re-run probe',
                    variant: 'secondary',
                    onClick: runProbe,
                  });
                  MyelinAddon.ui.button(probeRow, {
                    label: 'Go to Projects',
                    variant: 'primary',
                    onClick: function () {
                      MyelinAddon.navigate('/projects');
                    },
                  });
                  MyelinAddon.ui.button(probeRow, {
                    label: 'Go to Planning',
                    onClick: function () {
                      MyelinAddon.navigate('/planning');
                    },
                  });

                  MyelinAddon.ui.heading(panel, 'Try it on Task Detail');
                  MyelinAddon.ui.markdown(
                    panel,
                    '1. Open a **project** → open any **task** (or open a task from Planning).\n' +
                      '2. In the task actions bar, click **Prefix title (form)**.\n' +
                      '3. That button runs `getField("taskName")` then `setField("taskName", "[Sample] " + …)` on the live host form.\n' +
                      '4. The task title updates in the UI; `form.subscribe("*")` also logs changes in the browser console.'
                  );

                  MyelinAddon.ui.heading(panel, 'Example code');
                  var code = document.createElement('pre');
                  code.className =
                    'text-xs p-3 rounded-lg border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900/40 overflow-x-auto';
                  code.textContent =
                    'const fields = MyelinAddon.form.listFields();\n' +
                    'const title = MyelinAddon.form.getField("taskName");\n' +
                    'const result = MyelinAddon.form.setField(\n' +
                    '  "taskName",\n' +
                    '  "[Sample] " + String(title == null ? "" : title)\n' +
                    ');\n' +
                    'if (!result.ok) { /* result.reason e.g. no_form_adapter */ }';
                  panel.appendChild(code);
                  MyelinAddon.ui.helpText(
                    panel,
                    'Allowlists are per target (task.detail, ticket.detail, …). See docs/ADDONS.md.'
                  );
                },
              },
            ],
          });
        },
      });

      MyelinAddon.registerMenu({
        id: 'sample-sdk.demos',
        label: 'Sample SDK',
        href: '/addons/sample-sdk/demos',
        section: 'extensions',
        order: 10,
        icon: 'Puzzle',
        when: function (ctx) {
          return !ctx.isCustomerUser;
        },
      });
    },
  });
})();
