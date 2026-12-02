/* Sample Task Panel — Myelin addon (hostApi 1)
 *
 * Demo:
 * - Sidebar → Extensions → Sample Notes (list page)
 * - Task Detail → after description: note field
 * - Saving the task also saves a non-empty note (task:saved)
 * - Extra tab "Sample notes" lists rows from Addon_SampleTaskPanel_Notes
 */
(function () {
  var TABLE = 'Addon_SampleTaskPanel_Notes';
  var noteDraft = '';
  var ADDON_ID = 'sample-task-panel';
  var FIELD_ID = 'sample-task-panel.note-field';

  function loadNotesInto(listEl) {
    return MyelinAddon.api.addonData.list(TABLE, { limit: 50, addonKey: ADDON_ID }).then(function (res) {
      var rows = (res && res.data) || [];
      if (!Array.isArray(rows) || rows.length === 0) {
        listEl.innerHTML =
          '<li>No notes yet. Open a task, type in “Sample note (addon)”, then save the task.</li>';
        return;
      }
      listEl.innerHTML = rows
        .map(function (r) {
          return (
            '<li>#' +
            (r.Id || '') +
            (r.TaskId ? ' (task ' + r.TaskId + ')' : '') +
            ': ' +
            String(r.Note || '').replace(/</g, '&lt;') +
            '</li>'
          );
        })
        .join('');
    });
  }

  MyelinAddon.register({
    id: ADDON_ID,
    setup: function () {
      MyelinAddon.on('task:opened', function (payload) {
        var task = payload && payload.task;
        if (task && task.id) {
          MyelinAddon.ui.toast({
            type: 'info',
            message: 'Sample addon: note field sits under the description. It saves when you save the task.',
          });
        }
      });

      MyelinAddon.on('task:saved', async function (payload) {
        var taskId = payload && payload.taskId;
        if (!taskId) return;
        var values = (payload && payload.addonFieldValues) || {};
        var text = values[FIELD_ID] != null ? values[FIELD_ID] : noteDraft;
        text = String(text || '').trim();
        if (!text) return;

        var res = await MyelinAddon.api.addonData.create(
          TABLE,
          { TaskId: taskId, Note: text },
          { addonKey: ADDON_ID }
        );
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

      // Place the note field right after the description (not in a dump at the bottom).
      MyelinAddon.contribute({
        id: FIELD_ID,
        target: 'task.detail',
        region: 'details.afterDescription',
        type: 'textarea',
        order: 10,
        label: 'Sample note (addon)',
        placeholder: 'Saved automatically when you save the task',
        onChange: function (_ctx, value) {
          noteDraft = String(value || '');
        },
      });

      MyelinAddon.contribute({
        id: 'sample-task-panel.help-panel',
        target: 'task.detail',
        region: 'details.end',
        type: 'panel',
        order: 5,
        render: function (el) {
          el.innerHTML = '';
          MyelinAddon.ui.helpText(
            el,
            'Sample addon: this note is stored in Addon_SampleTaskPanel_Notes when you click Update/Create task (same save as the task).'
          );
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
          MyelinAddon.ui.helpText(el, 'Notes stored by this addon:');
          var list = document.createElement('ul');
          list.className = 'list-disc pl-5 text-sm text-gray-700 dark:text-gray-300 space-y-1';
          el.appendChild(list);
          loadNotesInto(list).catch(function (err) {
            list.innerHTML =
              '<li>Failed to load notes: ' + String(err && err.message ? err.message : err) + '</li>';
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
            'Notes created from Task Detail (after description) when the task is saved.'
          );
          var list = document.createElement('ul');
          list.className = 'list-disc pl-5 text-sm text-gray-700 dark:text-gray-300 space-y-1 mt-3';
          el.appendChild(list);

          var refresh = function () {
            list.innerHTML = '<li>Loading…</li>';
            return loadNotesInto(list).catch(function (err) {
              list.innerHTML = '<li>Failed: ' + String(err && err.message ? err.message : err) + '</li>';
            });
          };

          MyelinAddon.ui.button(el, {
            label: 'Refresh notes',
            onClick: function () {
              refresh();
            },
          });
          refresh();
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
    },
  });
})();
