// Getting a link of one's own (a claimed name, a new host link) when the answer can get lost on the
// way: this device makes the key, keeps it, and then sends it. If no answer comes, asking for the
// key's page says whether it went through; the same key sent twice is one claim.

import { ApiError, get } from './api.ts';

export interface Trying {
  group: string;
  kind: 'p' | 'h';
  key: string;
  name?: string;
}

const KEY = 'wichtle:trying';

export function newKey() {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function trying(group: string): Trying | null {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    return raw?.group === group && typeof raw.key === 'string' && (raw.kind === 'p' || raw.kind === 'h') ? raw : null;
  } catch {
    return null;
  }
}

function keep(entry: Trying | null) {
  try {
    if (entry) localStorage.setItem(KEY, JSON.stringify(entry));
    else localStorage.removeItem(KEY);
  } catch {}
}

/** Does this key open its page? Null while nobody answers. */
async function works({ kind, key }: Trying): Promise<boolean | null> {
  try {
    await get(`/${kind}/${key}`);
    return true;
  } catch (error) {
    return error instanceof ApiError && error.status === 404 ? false : null;
  }
}

/** Sends the request until it's answered, a few times at most; throws what went wrong. */
export async function obtain(entry: Trying, send: (key: string) => Promise<unknown>): Promise<string> {
  keep(entry);
  for (let i = 0; ; i++) {
    try {
      await send(entry.key);
      break;
    } catch (error) {
      if (i && (await works(entry))) break;
      const refused = error instanceof ApiError && error.status < 500;
      if (refused) keep(null);
      if (refused || i === 3) throw error;
      await new Promise((r) => setTimeout(r, 500 * (i + 1)));
    }
  }
  keep(null);
  return entry.key;
}

/** One whose answer never came, from before: its key if it went through after all. */
export async function recovered(group: string): Promise<Trying | null> {
  const entry = trying(group);
  if (!entry) return null;
  const ok = await works(entry);
  if (ok !== null) keep(null);
  return ok ? entry : null;
}
