// A group page's data: fetched once, then again whenever the live stream says something changed (one
// fetch at a time; changes during one bring one more). A fetch that fails is tried again by itself.
// `gone` once the key stops working.

import { ApiError, get, live, type LiveState } from './api.ts';

export class Loader<T extends { now: number }> {
  view = $state<T | null>(null);
  gone = $state(false);
  failed = $state(false);
  conn = $state<LiveState>('connecting');
  /** How far this device's clock is behind the server's, in ms. */
  offset = $state(0);
  #running: Promise<void> | null = null;
  #again = false;
  #fails = 0;
  #retry: ReturnType<typeof setTimeout> | undefined;
  #stopped = false;

  constructor(
    private path: string,
    private key: string,
    private headers: () => Record<string, string> = () => ({}),
  ) {}

  /** Resolves once the view is as new as this call. */
  load(): Promise<void> {
    if (this.#running) {
      this.#again = true;
      return this.#running;
    }
    clearTimeout(this.#retry);
    this.#running = this.#run().finally(() => (this.#running = null));
    return this.#running;
  }

  async #run() {
    do {
      this.#again = false;
      try {
        const view = await get<T>(this.path, this.headers());
        this.offset = view.now - Date.now();
        this.view = view;
        this.failed = false;
        this.#fails = 0;
      } catch (error) {
        if (error instanceof ApiError && error.status === 404) {
          this.gone = true;
          return;
        }
        this.failed = true;
        if (!this.#stopped) this.#retry = setTimeout(() => void this.load(), Math.min(1000 * 2 ** this.#fails++, 20_000));
        return;
      }
    } while (this.#again);
  }

  /** Loads and follows the live stream; returns the stop. */
  start() {
    void this.load();
    const online = () => void this.load();
    addEventListener('online', online);
    const stop = live(this.key, {
      onChange: () => void this.load(),
      onGone: () => (this.gone = true),
      onState: (s) => (this.conn = s),
      isGone: () => this.gone,
    });
    return () => {
      this.#stopped = true;
      clearTimeout(this.#retry);
      removeEventListener('online', online);
      stop();
    };
  }
}
