/**
 * Ripple React adapter.
 *
 * Subpath import:  import { useStore } from "@jharohit2003/ripple/react";
 *
 * `react` is a peer dependency. React 18+ is required (uses useSyncExternalStore).
 */

import { useCallback, useRef, useSyncExternalStore } from "react";
import type { Store } from "./core.js";

type Selector<T, R> = (state: T) => R;
type IsEqual<R> = (a: R, b: R) => boolean;

/**
 * Subscribe a React component to a slice of a Ripple store.
 *
 * The component re-renders only when the selected slice changes
 * (compared with `isEqual`, default Object.is).
 *
 *   const count = useStore(store, (s) => s.count);
 *   const user  = useStore(store, (s) => s.user); // stable identity, no needless renders
 */
export function useStore<T extends object>(store: Store<T>): T;
export function useStore<T extends object, R>(
  store: Store<T>,
  selector: Selector<T, R>,
  isEqual?: IsEqual<R>
): R;
export function useStore<T extends object, R>(
  store: Store<T>,
  selector: Selector<T, R> = (s) => s as unknown as R,
  isEqual: IsEqual<R> = Object.is
): R {
  const selectorRef = useRef(selector);
  const equalRef = useRef(isEqual);
  selectorRef.current = selector;
  equalRef.current = isEqual;

  const memo = useRef<{ hasValue: boolean; value: R }>({
    hasValue: false,
    value: undefined as unknown as R,
  });

  const getSnapshot = useCallback(() => {
    const next = selectorRef.current(store.state);
    const m = memo.current;
    if (m.hasValue && equalRef.current(m.value, next)) {
      return m.value;
    }
    m.hasValue = true;
    m.value = next;
    return next;
  }, [store]);

  // Subscribe to the whole tree; the selector + equality check decides re-renders.
  const subscribe = useCallback(
    (onChange: () => void) => store.subscribe("", onChange),
    [store]
  );

  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}
