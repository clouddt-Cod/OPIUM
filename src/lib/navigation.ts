export type Destination = 'room' | 'index' | 'journal' | 'log' | 'archive';

export interface DestinationConfig {
  id: Destination;
  label: string;
  ownerOnly: boolean;
}

export const DESTINATIONS: readonly DestinationConfig[] = [
  { id: 'room', label: 'Room', ownerOnly: false },
  { id: 'index', label: 'Index', ownerOnly: false },
  { id: 'journal', label: 'Journal', ownerOnly: false },
  { id: 'log', label: 'Log', ownerOnly: true },
  { id: 'archive', label: 'Archive', ownerOnly: false },
];

export function getSharedUsername(search: string): string | null {
  const params = new URLSearchParams(search);
  const raw = params.get('u')?.trim().toLowerCase();
  return raw && raw.length > 0 ? raw : null;
}

export function isPublicReadOnly(search: string): boolean {
  const params = new URLSearchParams(search);
  return params.get('view') === 'public' || getSharedUsername(search) !== null;
}

export function getVisibleDestinations(isReadOnly: boolean): DestinationConfig[] {
  return isReadOnly
    ? DESTINATIONS.filter((item) => !item.ownerOnly)
    : [...DESTINATIONS];
}

export function parseDestination(search: string, isReadOnly: boolean): Destination {
  const params = new URLSearchParams(search);
  const requested = params.get('tab');
  const visible = getVisibleDestinations(isReadOnly);

  if (requested && visible.some((item) => item.id === requested)) {
    return requested as Destination;
  }

  return 'room';
}

export function buildDestinationSearch(currentSearch: string, destination: Destination): string {
  const params = new URLSearchParams(currentSearch);
  if (destination === 'room') {
    params.delete('tab');
  } else {
    params.set('tab', destination);
  }
  const serialized = params.toString();
  return serialized ? `?${serialized}` : '';
}

export function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }
  const tag = target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
    return true;
  }
  return target.isContentEditable || target.getAttribute('contenteditable') === 'true';
}
