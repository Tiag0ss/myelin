/* Sample Task Panel — backend entry (hostApi 1)
 * Runs in a constrained VM: MyelinAddonBackend only (no require / process).
 */
(function () {
  MyelinAddonBackend.register({
    id: 'sample-task-panel',
    setup: function () {
      MyelinAddonBackend.onServerEvent('task:saved', function (payload) {
        MyelinAddonBackend.log.info('task:saved', {
          taskId: payload && payload.taskId,
          created: !!(payload && payload.created),
        });
      });

      MyelinAddonBackend.onServerEvent('ticket:saved', function (payload) {
        MyelinAddonBackend.log.info('ticket:saved', {
          ticketId: payload && payload.ticketId,
          created: !!(payload && payload.created),
        });
      });
    },
  });
})();
