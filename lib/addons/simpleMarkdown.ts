/** Escape HTML special characters. */
export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Tiny safe markdown subset for addon `type: 'markdown'`.
 * Supports: **bold**, *italic*, `code`, [label](https://…), newlines.
 */
export function renderSimpleMarkdown(source: string): string {
  const escaped = escapeHtml(source || '');
  return escaped
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer" class="text-blue-600 dark:text-blue-400 underline">$1</a>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/\*([^*]+)\*/g, '<em>$1</em>')
    .replace(/`([^`]+)`/g, '<code class="px-1 rounded bg-gray-100 dark:bg-gray-700 text-xs">$1</code>')
    .replace(/\n/g, '<br />');
}

export function buttonVariantClass(
  variant: 'primary' | 'secondary' | 'danger' | string | undefined
): string {
  const base =
    'inline-flex items-center h-10 px-4 rounded-lg text-sm font-medium disabled:opacity-50';
  switch (variant) {
    case 'secondary':
      return `${base} bg-gray-200 hover:bg-gray-300 text-gray-900 dark:bg-gray-700 dark:hover:bg-gray-600 dark:text-gray-100`;
    case 'danger':
      return `${base} bg-red-600 hover:bg-red-700 text-white`;
    case 'primary':
    default:
      return `${base} bg-blue-600 hover:bg-blue-700 text-white`;
  }
}

export function badgeVariantClass(
  variant: 'primary' | 'secondary' | 'danger' | string | undefined
): string {
  const base = 'inline-flex items-center px-2 py-0.5 rounded text-xs font-medium';
  switch (variant) {
    case 'secondary':
      return `${base} bg-gray-200 text-gray-800 dark:bg-gray-700 dark:text-gray-200`;
    case 'danger':
      return `${base} bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-200`;
    case 'primary':
    default:
      return `${base} bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-200`;
  }
}
