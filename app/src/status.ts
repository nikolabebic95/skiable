// Loads live status for a resort: from the network, falling back to the last-known copy kept in
// localStorage (so the map still shows something, clearly labelled, with no signal).
import { needsRefresh, type ResortStatus } from './status-core.ts';

const key = (id: string) => `skiable.status.${id}`;
const checkKey = (id: string) => `skiable.statusCheck.${id}`;

export function cachedStatus(id: string): ResortStatus | undefined {
  try {
    const raw = localStorage.getItem(key(id));
    return raw ? (JSON.parse(raw) as ResortStatus) : undefined;
  } catch {
    return undefined;
  }
}

function lastCheck(id: string): number {
  return Number(localStorage.getItem(checkKey(id)) ?? 0);
}

export interface StatusResult {
  status?: ResortStatus;
  /** True when the network request failed (offline or server error). */
  offline: boolean;
}

/** Whether a resort's status is old enough (or missing) to ask for it again. */
export function statusDue(id: string, status: ResortStatus | undefined): boolean {
  return needsRefresh(status, lastCheck(id));
}

export async function loadStatus(id: string): Promise<StatusResult> {
  const cached = cachedStatus(id);
  localStorage.setItem(checkKey(id), String(Date.now()));
  try {
    // no-cache: revalidate with the server (cheap 304 when unchanged), never a stale CDN copy.
    const res = await fetch(new URL(`status/${id}.json`, document.baseURI).href, { cache: 'no-cache' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const status = (await res.json()) as ResortStatus;
    // A failed fetch never replaces a good copy we already have: the last known status stays on the map.
    if (!status.ok && cached?.ok) return { status: cached, offline: false };
    // Keep the newest copy: a CDN edge might briefly serve an older file than we already have.
    if (!cached || Date.parse(status.fetched_at) >= Date.parse(cached.fetched_at)) {
      localStorage.setItem(key(id), JSON.stringify(status));
      return { status, offline: false };
    }
    return { status: cached, offline: false };
  } catch {
    return { status: cached, offline: true };
  }
}
