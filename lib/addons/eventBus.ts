type Handler = (payload: unknown) => void | Promise<void>;

const listeners = new Map<string, Set<Handler>>();

export function onEvent(event: string, handler: Handler): () => void {
  if (!listeners.has(event)) listeners.set(event, new Set());
  listeners.get(event)!.add(handler);
  return () => {
    listeners.get(event)?.delete(handler);
  };
}

export async function emitEvent(event: string, payload?: unknown): Promise<void> {
  const set = listeners.get(event);
  if (!set) return;
  for (const handler of Array.from(set)) {
    try {
      await handler(payload);
    } catch (error) {
      console.error('[MyelinAddon] event handler error', event, error);
    }
  }
}

export function clearAllEvents(): void {
  listeners.clear();
}

export function clearEventsForHandlers(handlers: Set<Handler>): void {
  for (const [event, set] of listeners) {
    for (const h of handlers) set.delete(h);
    if (set.size === 0) listeners.delete(event);
  }
}
