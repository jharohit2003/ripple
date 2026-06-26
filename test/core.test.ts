import { test } from "node:test";
import assert from "node:assert";
import { createStore } from "../src/core.js";

test("direct mutation updates state and get() returns a snapshot", () => {
  const s = createStore({ count: 0, user: { name: "rohit", age: 22 } });
  s.state.count++;
  s.state.user.name = "ROHIT";
  assert.equal(s.state.count, 1);
  assert.equal(s.state.user.name, "ROHIT");
  assert.deepEqual(s.get("user"), { name: "ROHIT", age: 22 });
});

test("fine-grained path subscriptions stay isolated", () => {
  const s = createStore({ user: { name: "a", age: 1 }, theme: "dark" });
  let nameHits = 0;
  let themeHits = 0;
  s.subscribe("user.name", () => nameHits++);
  s.subscribe("theme", () => themeHits++);

  s.state.user.age = 99;
  assert.equal(nameHits, 0);
  assert.equal(themeHits, 0);

  s.state.user.name = "b";
  assert.equal(nameHits, 1);
  assert.equal(themeHits, 0);

  s.state.theme = "light";
  assert.equal(nameHits, 1);
  assert.equal(themeHits, 1);
});

test("ancestor subscribers receive descendant changes", () => {
  const s = createStore({ user: { name: "a" } });
  let hits = 0;
  s.subscribe("user", () => hits++);
  s.state.user.name = "b";
  assert.equal(hits, 1);
});

test("undo/redo covers update, create, and delete", () => {
  const s = createStore<{ count?: number; newKey?: string }>({ count: 5 });
  s.state.count = 10;
  s.state.count = 20;

  s.undo();
  assert.equal(s.state.count, 10);
  s.undo();
  assert.equal(s.state.count, 5);
  s.redo();
  assert.equal(s.state.count, 10);

  s.state.newKey = "hi";
  assert.equal(s.state.newKey, "hi");
  s.undo();
  assert.equal("newKey" in s.state, false);

  s.state.count = 99;
  delete s.state.count;
  assert.equal("count" in s.state, false);
  s.undo();
  assert.equal(s.state.count, 99);
});

test("batch = one undo step + one flush", () => {
  const s = createStore({ a: 0, b: 0, c: 0 });
  let hits = 0;
  s.subscribe("", () => hits++);
  s.batch(() => {
    s.state.a = 1;
    s.state.b = 2;
    s.state.c = 3;
  });
  assert.equal(hits, 1);
  assert.deepEqual(s.get(), { a: 1, b: 2, c: 3 });
  s.undo();
  assert.deepEqual(s.get(), { a: 0, b: 0, c: 0 });
});

test("nested proxy identity is stable", () => {
  const s = createStore({ user: { name: "a" } });
  assert.equal(s.state.user, s.state.user);
});

test("canUndo / canRedo reflect history", () => {
  const s = createStore({ n: 0 });
  assert.equal(s.canUndo(), false);
  s.state.n = 1;
  assert.equal(s.canUndo(), true);
  assert.equal(s.canRedo(), false);
  s.undo();
  assert.equal(s.canRedo(), true);
});
