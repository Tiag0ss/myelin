/* Sample Task Panel — backend entry (hostApi 1)
 * Runs in a constrained VM: MyelinAddonBackend only (no require / process).
 */
(function () {
  MyelinAddonBackend.register({
    id: 'sample-task-panel',
    setup: function () {
      MyelinAddonBackend.onServerEvent('task:beforeSave', function (payload) {
        MyelinAddonBackend.log.info('task:beforeSave', {
          taskId: payload && payload.taskId,
          created: !!(payload && payload.created),
        });
      });

      MyelinAddonBackend.onServerEvent('task:afterSave', function (payload) {
        MyelinAddonBackend.log.info('task:afterSave', {
          success: !!(payload && payload.success),
          taskId: payload && payload.taskId,
          created: !!(payload && payload.created),
          error: payload && payload.error,
        });
      });

      MyelinAddonBackend.onServerEvent('ticket:beforeSave', function (payload) {
        MyelinAddonBackend.log.info('ticket:beforeSave', {
          ticketId: payload && payload.ticketId,
          created: !!(payload && payload.created),
        });
      });

      MyelinAddonBackend.onServerEvent('ticket:afterSave', function (payload) {
        MyelinAddonBackend.log.info('ticket:afterSave', {
          success: !!(payload && payload.success),
          ticketId: payload && payload.ticketId,
          created: !!(payload && payload.created),
          error: payload && payload.error,
        });
      });
    },
  });
})();
