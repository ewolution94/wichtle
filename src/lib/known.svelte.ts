// The groups this device knows, for the home page: as host (the host link), as a participant (their
// own link), or both. Only on this device (localStorage); nothing about it reaches the server. The
// links are the only way back, and a messenger opens a tab per link: a change goes on top of what the
// device holds, never the whole list from one tab's memory.

export interface Known {
  group: string;
  name: string;
  party: string;
  host?: string;
  me?: string;
  meName?: string;
  practice?: boolean;
  seen: number;
}

import { untrack } from 'svelte';

const KEY = 'wichtle:groups';

const words = (x: unknown) => (typeof x === 'string' ? x : '');

/** The stored text as a list the app can trust; null when nothing is there. */
function read(text: string | null): Known[] | null {
  if (!text) return null;
  try {
    const raw: unknown = JSON.parse(text);
    if (!Array.isArray(raw)) return null;
    const list = new Map<string, Known>();
    for (const k of raw) {
      if (typeof k?.group !== 'string') continue;
      const entry: Known = { group: k.group, name: words(k.name), party: /^\d{4}-\d{2}-\d{2}$/.test(k.party) ? k.party : '', seen: Number(k.seen) || 0 };
      for (const field of ['host', 'me', 'meName'] as const) if (words(k[field])) entry[field] = k[field];
      if (k.practice === true) entry.practice = true;
      list.set(k.group, { ...entry, ...list.get(k.group) });
    }
    return [...list.values()];
  } catch {
    return null;
  }
}

function stored(): Known[] | null {
  try {
    return read(localStorage.getItem(KEY));
  } catch {
    return null;
  }
}

/** Whether this browser keeps the list at all (a private window may not). */
function keeps() {
  try {
    localStorage.setItem('wichtle:probe', '1');
    localStorage.removeItem('wichtle:probe');
    return true;
  } catch {
    return false;
  }
}

export const known = $state<{ list: Known[]; keeps: boolean }>({ list: stored() ?? [], keeps: keeps() });

type Change = (entry: Known | undefined) => Known | null;
/** Changes the device hasn't taken yet (a full storage), per group. */
const unkept = new Map<string, Change[]>();

function apply(list: Known[]) {
  for (const [group, changes] of unkept)
    for (const change of changes) {
      const at = list.findIndex((k) => k.group === group);
      const next = change(list[at]);
      if (!next) at >= 0 && list.splice(at, 1);
      else if (at >= 0) list[at] = next;
      else list.unshift(next);
    }
  known.list = list;
}

function change(group: string, make: Change) {
  const before = stored() ?? ($state.snapshot(known.list) as Known[]);
  unkept.set(group, [...(unkept.get(group) ?? []), make]);
  apply(before);
  try {
    localStorage.setItem(KEY, JSON.stringify(known.list));
    unkept.clear();
    known.keeps = true;
  } catch {
    known.keeps = false;
  }
}

addEventListener('storage', (event) => {
  if (event.key === KEY) apply(read(event.newValue) ?? []);
});

/** Adds what's new about a group (a key, its name), keeping the rest. Pages call it from effects:
 *  it reads the list without subscribing to it. */
export function remember(entry: Partial<Known> & { group: string }) {
  const news = Object.fromEntries(Object.entries(entry).filter(([, v]) => v !== undefined));
  untrack(() => change(entry.group, (old) => ({ name: '', party: '', ...old, ...news, seen: Date.now() }) as Known));
}

/** Drops one key from a group's entry (it stopped working), or the whole entry. */
export function forget(group: string, which?: 'host' | 'me') {
  untrack(() =>
    change(group, (old) => {
      if (!old || !which) return null;
      const entry = { ...old };
      delete entry[which];
      if (which === 'me') delete entry.meName;
      return entry.host || entry.me ? entry : null;
    }),
  );
}

export const byGroup = (group: string) => known.list.find((k) => k.group === group);
export const byKey = (key: string) => known.list.find((k) => k.host === key || k.me === key);
