/* Sample Task Panel — Myelin addon (hostApi 1)
 *
 * Demo notes on every host screen:
 * - Sidebar → Extensions → Sample Notes (+ Sample Status)
 * - Note composer (textarea + Save) on each known contribution target
 * - Task Detail: also a field that saves with the task + Sample notes tab
 */
(function () {
  var TABLE = 'Addon_SampleTaskPanel_Notes';
  var noteDraft = '';
  var ADDON_ID = 'sample-task-panel';
  var FIELD_ID = 'sample-task-panel.note-field';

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
      placeholder: 'Saved to Addon_SampleTaskPanel_Notes for this screen',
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
      id: 'sample-task-panel.note.' + host.target,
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
            console.debug('[sample-task-panel] ' + entity + ':beforeSave', payload && payload.created);
          }
        });
        MyelinAddon.on(entity + ':afterSave', function (payload) {
          if (typeof console !== 'undefined' && console.debug) {
            console.debug(
              '[sample-task-panel] ' + entity + ':afterSave',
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
        id: 'sample-task-panel.extra-tab',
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
        id: 'sample-task-panel.project-extra-tab',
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
        id: 'sample-task-panel.project-overview-body',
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
        id: 'sample-task-panel.task-checklist-body',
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
        id: 'sample-task-panel.ticket-extra-tab',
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

      MyelinAddon.registerPage({
        path: 'notes',
        title: 'Sample Notes',
        render: function (el) {
          el.innerHTML = '';
          MyelinAddon.ui.helpText(
            el,
            'Notes from any screen (composer on each host) or from Task Detail (save with task).'
          );

          var list = document.createElement('ul');
          list.className = 'list-disc pl-5 text-sm text-gray-700 dark:text-gray-300 space-y-1 mt-3';

          var refresh = function () {
            list.innerHTML = '<li>Loading…</li>';
            return loadNotesInto(list, { limit: 50 }).catch(function (err) {
              list.innerHTML =
                '<li>Failed: ' + escapeHtml(err && err.message ? err.message : err) + '</li>';
            });
          };

          // Single composer on this page (do not also contribute to addons.host —
          // AddonPageChrome would mount a second identical panel).
          var composerHost = { target: 'addons.host', region: 'header', title: 'Sample Notes page' };
          var composer = document.createElement('div');
          composer.className = 'mt-3 mb-4';
          el.appendChild(composer);
          renderNoteComposer(composer, MyelinAddon.getContext(), composerHost, {
            showRecent: false,
            onSaved: refresh,
          });

          el.appendChild(list);

          MyelinAddon.ui.button(el, {
            label: 'Refresh all notes',
            onClick: function () {
              refresh();
            },
          });
          refresh();
        },
      });

      MyelinAddon.registerPage({
        path: 'status',
        title: 'Sample Status',
        render: function (el) {
          el.innerHTML = '';
          MyelinAddon.ui.helpText(
            el,
            'If you can open this page from Sidebar → Extensions, addon menus are wired correctly.'
          );
          MyelinAddon.ui.button(el, {
            label: 'Ping toast',
            onClick: function () {
              MyelinAddon.ui.toast({ type: 'success', message: 'Sample Status page OK' });
            },
          });
        },
      });

      MyelinAddon.registerMenu({
        id: 'sample-task-panel.notes',
        label: 'Sample Notes',
        href: '/addons/sample-task-panel/notes',
        section: 'extensions',
        order: 10,
        icon: 'Puzzle',
        when: function (ctx) {
          return !ctx.isCustomerUser;
        },
      });

      MyelinAddon.registerMenu({
        id: 'sample-task-panel.status',
        label: 'Sample Status',
        href: '/addons/sample-task-panel/status',
        section: 'extensions',
        order: 20,
        icon: 'Puzzle',
        when: function (ctx) {
          return !ctx.isCustomerUser;
        },
      });
    },
  });
})();
