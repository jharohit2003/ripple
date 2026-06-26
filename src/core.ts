/**
 * Ripple core - a tiny, framework-agnostic, mutation-based state store
 * with fine-grained path subscriptions and built-in time travel.
 *
 * Zero dependencies.
 */

export type Path = string[];
export type PathInput = string | string[];
export type Listener = (paths: Path[]) => void;
export type Unsubscribe = () => void;

export interface Patch {
  path: Path;
  prev: unknown;
  next: unknown;
  had: boolean;
  removed: boolean;
}

export interface StoreOptions {
  /** Max number of undo transactions to keep. Default 100. */
  history?: number;
}

export interface Store<T extends object> {
  /** The reactive, directly-mutable state. Write to it: store.state.count++ */
  readonly state: T;
  /** Read a plain (cloned) snapshot of the whole state or a sub-path. */
  get(): T;
  get(path: PathInput): unknown;
  /** Subscribe to a path. Fires when that path, an ancestor, or a descendant changes. Use "" for the whole tree. */
  subscribe(path: PathInput, fn: Listener): Unsubscribe;
  /** Group multiple mutations into one undo step and one notification flush. */
  batch(fn: () => void): void;
  /** Revert the last transaction. Returns false if nothing to undo. */
  undo(): boolean;
  /** Re-apply the last undone transaction. Returns false if nothing to redo. */
  redo(): boolean;
  canUndo(): boolean;
  canRedo(): boolean;
}

const RAW = Symbol("ripple.raw");

const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null;

const unwrap = (v: unknown): unknown =>
  isObj(v) && (v as Record<symbol, unknown>)[RAW]
    ? (v as Record<symbol, unknown>)[RAW]
    : v;

const norm = (p: PathInput): Path =>
  Array.isArray(p) ? p.map(String) : p === "" ? [] : String(p).split(".");

const isPrefix = (a: Path, b: Path): boolean =>
  a.length <= b.length && a.every((s, i) => s === b[i]);

const overlaps = (a: Path, b: Path): boolean => isPrefix(a, b) || isPrefix(b, a);

export function createStore<T extends object>(
  initial: T,
  opts: StoreOptions = {}
): Store<T> {
  const limit = opts.history ?? 100;
  const raw = structuredClone(initial) as T;
  const listeners = new Set<{ path: Path; fn: Listener }>();
  const cache = new WeakMap<object, object>();

  let undoStack: Patch[][] = [];
  let redoStack: Patch[][] = [];
  let batching = false;
  let currentTx: Patch[] | null = null;
  let pending: Path[] = [];

  const getParent = (path: Path): Record<string, unknown> => {
    let n: unknown = raw;
    for (let i = 0; i < path.length - 1; i++) n = (n as Record<string, unknown>)[path[i]];
    return n as Record<string, unknown>;
  };

  const applyRaw = (path: Path, value: unknown, remove: boolean): void => {
    const parent = getParent(path);
    const key = path[path.length - 1];
    if (remove) delete parent[key];
    else parent[key] = value;
  };

  const runListeners = (paths: Path[]): void => {
    for (const l of listeners) {
      if (paths.some((p) => overlaps(l.path, p))) l.fn(paths);
    }
  };

  const notify = (path: Path): void => {
    if (batching) {
      pending.push(path);
      return;
    }
    runListeners([path]);
  };

  const record = (patch: Patch): void => {
    if (currentTx) {
      currentTx.push(patch);
    } else {
      undoStack.push([patch]);
      redoStack = [];
      if (undoStack.length > limit) undoStack.shift();
    }
  };

  const makeProxy = <O extends object>(target: O, path: Path): O => {
    const existing = cache.get(target);
    if (existing) return existing as O;

    const proxy = new Proxy(target, {
      get(o, k) {
        if (k === RAW) return o;
        const v = Reflect.get(o, k);
        return isObj(v) && typeof k !== "symbol"
          ? makeProxy(v, [...path, String(k)])
          : v;
      },
      set(o, k, val) {
        if (typeof k === "symbol") return Reflect.set(o, k, val);
        const prev = (o as Record<string, unknown>)[k as string];
        const next = unwrap(val);
        if (prev === next) return true;
        const had = Object.prototype.hasOwnProperty.call(o, k);
        Reflect.set(o, k, next);
        const fp = [...path, String(k)];
        record({ path: fp, prev, next, had, removed: false });
        notify(fp);
        return true;
      },
      deleteProperty(o, k) {
        if (typeof k === "symbol") return Reflect.deleteProperty(o, k);
        const had = Object.prototype.hasOwnProperty.call(o, k);
        const prev = (o as Record<string, unknown>)[k as string];
        Reflect.deleteProperty(o, k);
        if (had) {
          const fp = [...path, String(k)];
          record({ path: fp, prev, next: undefined, had: true, removed: true });
          notify(fp);
        }
        return true;
      },
    });

    cache.set(target, proxy);
    return proxy as O;
  };

  const state = makeProxy(raw, []);

  function get(): T;
  function get(path: PathInput): unknown;
  function get(path?: PathInput): unknown {
    if (path == null) return structuredClone(raw);
    let n: unknown = raw;
    for (const k of norm(path)) n = isObj(n) ? n[k] : undefined;
    return structuredClone(n);
  }

  return {
    state,
    get,
    subscribe(path, fn) {
      const entry = { path: norm(path), fn };
      listeners.add(entry);
      return () => {
        listeners.delete(entry);
      };
    },
    batch(fn) {
      if (batching) {
        fn();
        return;
      }
      batching = true;
      const tx: Patch[] = [];
      currentTx = tx;
      pending = [];
      try {
        fn();
      } finally {
        batching = false;
        currentTx = null;
        if (tx.length) {
          undoStack.push(tx);
          redoStack = [];
          if (undoStack.length > limit) undoStack.shift();
        }
        const flush = pending;
        pending = [];
        runListeners(flush);
      }
    },
    undo() {
      const tx = undoStack.pop();
      if (!tx) return false;
      const paths: Path[] = [];
      for (let i = tx.length - 1; i >= 0; i--) {
        const p = tx[i];
        applyRaw(p.path, p.prev, !p.had);
        paths.push(p.path);
      }
      redoStack.push(tx);
      runListeners(paths);
      return true;
    },
    redo() {
      const tx = redoStack.pop();
      if (!tx) return false;
      const paths: Path[] = [];
      for (const p of tx) {
        applyRaw(p.path, p.next, p.removed);
        paths.push(p.path);
      }
      undoStack.push(tx);
      runListeners(paths);
      return true;
    },
    canUndo: () => undoStack.length > 0,
    canRedo: () => redoStack.length > 0,
  };
}
