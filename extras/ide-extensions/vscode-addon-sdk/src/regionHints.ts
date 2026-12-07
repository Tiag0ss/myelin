/** Suggested regions by contribution target family (slot preview for wizards). */

export function suggestedRegionsForTarget(target: string): string[] {
  if (target.endsWith('.form') || target === 'project.edit' || target === 'timer.start') {
    return ['fields', 'header', 'actions', 'details.end', 'footer'];
  }
  if (target === 'task.detail') {
    return [
      'header',
      'actions',
      'footer',
      'tabs',
      'tab.body',
      'details.afterTitle',
      'details.afterDescription',
      'details.beforeStatus',
      'details.afterAssignees',
      'details.afterEffort',
      'details.beforeCustomFields',
      'details.end',
      'sidebar',
    ];
  }
  if (target.endsWith('.detail')) {
    return [
      'header',
      'actions',
      'tabs',
      'tab.body',
      'sidebar',
      'details.afterTitle',
      'details.end',
      'footer',
    ];
  }
  if (target.endsWith('.page') || target === 'portal.dashboard' || target === 'addons.host') {
    return ['header', 'actions', 'footer', 'tabs', 'tab.body'];
  }
  return ['header', 'actions', 'footer', 'tabs', 'fields', 'sidebar', 'details.end'];
}
