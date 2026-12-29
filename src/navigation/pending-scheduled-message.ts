import { useSyncExternalStore } from 'react';

/**
 * Holds a scheduled message ID triggered by tapping a local notification so the open person
 * view (single-pane or split-pane) can immediately surface the one-tap send sheet.
 */
let pendingScheduledMessageId: string | undefined;
const listeners = new Set<() => void>();

export function getPendingScheduledMessageId(): string | undefined {
  return pendingScheduledMessageId;
}

export function setPendingScheduledMessageId(id: string | undefined): void {
  if (id === pendingScheduledMessageId) return;
  pendingScheduledMessageId = id;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function usePendingScheduledMessageId(): string | undefined {
  return useSyncExternalStore(
    subscribe,
    getPendingScheduledMessageId,
    getPendingScheduledMessageId,
  );
}
