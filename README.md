# Ripple

A tiny state manager you control by **mutating state directly**, with **fine-grained path subscriptions** and **built-in time travel**. Framework-agnostic core, optional React adapter, zero dependencies.

```bash
npm install @jharohit2003/ripple
```

## Why Ripple

Most stores make you choose: easy mutations (but no undo, coarse updates) or strict immutability (but boilerplate). Ripple gives you all three at once:

1. **Write naturally.** `store.state.count++` just works. No reducers, no actions, no `set(prev => ...)`.
2. **Surgical updates.** A subscriber on `user.name` does not fire when `user.age` changes. Changes ripple out only to the paths that care.
3. **Undo/redo for free.** Time travel is in the core, not an add-on. Every change is a reversible patch.

## Quick start

```ts
import { createStore } from "@jharohit2003/ripple";

const store = createStore({
  count: 0,
  user: { name: "rohit", age: 22 },
});

// Mutate directly
store.state.count++;
store.state.user.name = "Rohit";

// Subscribe to an exact path (fires only for that path or its sub-paths)
const stop = store.subscribe("user.name", () => {
  console.log("name changed to", store.state.user.name);
});

// Time travel
store.undo(); // reverts the last change
store.redo();

// Plain snapshot (deep clone, safe to pass around)
console.log(store.get());        // whole state
console.log(store.get("user"));  // a sub-path

stop(); // unsubscribe
```

## Batching

Group several mutations into one undo step and one notification flush:

```ts
store.batch(() => {
  store.state.user.name = "A";
  store.state.user.age = 30;
  store.state.count = 100;
});
// listeners fire once; undo() reverts all three together
```

## React

```tsx
import { useStore } from "@jharohit2003/ripple/react";
import { store } from "./store";

function Counter() {
  // re-renders only when `count` changes
  const count = useStore(store, (s) => s.count);
  return <button onClick={() => store.state.count++}>Count: {count}</button>;
}
```

The hook is built on `useSyncExternalStore` (React 18+) and uses a selector with an equality check, so unrelated state changes never re-render your component. Selecting an object slice is safe because nested values keep a stable identity until they are replaced.

## Persistence

```ts
import { createStore } from "@jharohit2003/ripple";
import { persist } from "@jharohit2003/ripple/persist";

const store = createStore({ theme: "dark", count: 0 });

// hydrates from localStorage on load, saves (debounced) on change
persist(store, { key: "my-app" });
```

## API

| Method | Description |
| --- | --- |
| `createStore(initial, opts?)` | Create a store. `opts.history` sets the undo limit (default 100). |
| `store.state` | The reactive, directly-mutable state object. |
| `store.get(path?)` | Deep-cloned snapshot of the whole tree or a sub-path (e.g. `"user.name"`). |
| `store.subscribe(path, fn)` | Listen to a path. `""` listens to everything. Returns an unsubscribe function. |
| `store.batch(fn)` | Group mutations into one undo step and one notification. |
| `store.undo()` / `store.redo()` | Step backward/forward through history. Return `false` if nothing to do. |
| `store.canUndo()` / `store.canRedo()` | History availability. |

Paths can be a dotted string (`"user.name"`) or an array (`["user", "name"]`).

## Notes and limits

- Array mutations work, but operations like `push` produce multiple internal changes (the index and `length`). Wrap them in `batch()` for clean single-step undo.
- Each nested object should live at one path. Aliasing the same object into two places is not tracked specially.
- `get()` uses `structuredClone`, so values must be cloneable (no functions or class instances in state).

## License

MIT (c) jharohit2003
