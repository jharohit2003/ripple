// Run after building:  node examples/counter.mjs
import { createStore } from "../dist/index.js";

const store = createStore({ count: 0, user: { name: "rohit" } });

// fine-grained: only fires for count
store.subscribe("count", () => console.log("count is now", store.state.count));

store.state.count++;          // -> count is now 1
store.state.user.name = "x";  // (no count log)
store.state.count += 10;      // -> count is now 11

store.undo();                 // -> count is now 1
console.log("snapshot:", store.get());
