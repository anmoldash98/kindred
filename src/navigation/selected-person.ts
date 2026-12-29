import { useSyncExternalStore } from 'react';

/**
 * The person currently open in the details view, shared by the home screen and the person
 * route so the selection survives the layout switching between one and two panes (for example
 * when an iPhone Duo is folded or unfolded).
 */
let selectedContactId: string | undefined;
const listeners = new Set<() => void>();

export function getSelectedContactId(): string | undefined {
  return selectedContactId;
}

export function setSelectedContactId(contactId: string | undefined): void {
  if (contactId === selectedContactId) return;
  selectedContactId = contactId;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useSelectedContactId(): string | undefined {
  return useSyncExternalStore(subscribe, getSelectedContactId, getSelectedContactId);
}
