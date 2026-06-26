/**
 * Ripple persistence plugin.
 *
 * Subpath import:  import { persist } from "@jharohit2003/ripple/persist";
 *
 * Saves the store to a Storage backend (localStorage by default) on change,
 * debounced. Call once after creating the store. Returns a stop() function.
 */

import type { Store } from "./core.js";

export interface PersistOptions<T extends object> {
  /** Storage key. */
  key: string;
  /** Storage backend. Defaults to window.localStorage. */
  storage?: {
    getItem(k: string): string | null;
    setItem(k: string, v: string): void;
  };
  /** Debounce writes in ms. Default 150. */
  debounce?: number;
  /** Pick what to save. Default saves everything. */
  partialize?: (state: T) => unknown;
  /** Merge saved data back in on load. Default Object.assign over the root. */
  merge?: (saved: unknown, store: Store<T>) => void;
}

export function persist<T extends object>(
  store: Store<T>,
  options: PersistOptions<T>
): () => void {
  const {
    key,
    debounce = 150,
    partialize = (s: T) => s,
    merge,
  } = options;

  const globalStorage = (
    globalThis as { localStorage?: PersistOptions<T>["storage"] }
  ).localStorage;
  const storage = options.storage ?? globalStorage;

  if (!storage) {
    // No storage available (e.g. SSR). No-op.
    return () => {};
  }

  // Hydrate
  const existing = storage.getItem(key);
  if (existing) {
    try {
      const saved = JSON.parse(existing);
      if (merge) {
        merge(saved, store);
      } else if (saved && typeof saved === "object") {
        store.batch(() => {
          for (const [k, v] of Object.entries(saved)) {
            (store.state as Record<string, unknown>)[k] = v;
          }
        });
      }
    } catch {
      // ignore corrupt data
    }
  }

  // Save (debounced)
  let timer: ReturnType<typeof setTimeout> | undefined;
  const save = () => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      try {
        storage.setItem(key, JSON.stringify(partialize(store.get())));
      } catch {
        // quota or serialization error - ignore
      }
    }, debounce);
  };

  const unsubscribe = store.subscribe("", save);

  return () => {
    if (timer) clearTimeout(timer);
    unsubscribe();
  };
}
