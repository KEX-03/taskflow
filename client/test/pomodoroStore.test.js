import { test } from "node:test";
import assert from "node:assert/strict";
import { createPomodoroStore } from "../src/utils/pomodoroStore.js";
import { DURATIONS } from "../src/utils/pomodoro.js";

function environment() {
  let now = 1000;
  let raw = null;
  let held = false;
  let tail = Promise.resolve();
  let failWrite = false;
  let failRead = false;
  let failLock = false;
  let reads = 0;
  let writes = 0;
  const storage = {
    getItem() {
      assert.equal(held, true, "storage reads must be locked");
      reads += 1;
      if (failRead) throw new Error("read denied");
      return raw;
    },
    setItem(key, value) {
      assert.equal(held, true, "storage writes must be locked");
      writes += 1;
      if (failWrite) throw new Error("quota exceeded");
      raw = value;
    },
  };
  const locks = {
    request(name, options, callback) {
      assert.equal(name, "user:lock");
      assert.equal(options.mode, "exclusive");
      if (failLock) return Promise.reject(new Error("lock denied"));
      const result = tail.then(async () => {
        assert.equal(held, false);
        held = true;
        try { return await callback(); } finally { held = false; }
      });
      tail = result.catch(() => {});
      return result;
    },
  };
  const options = { clock: () => now, storage, locks };
  return {
    options, locks, store: () => createPomodoroStore("user", options),
    time(value) { now = value; },
    failWrite() { failWrite = true; }, failRead() { failRead = true; }, failLock() { failLock = true; },
    counts: () => [reads, writes], saved: () => JSON.parse(raw),
  };
}

test("queued pause and stale expiry use exclusive storage access", async () => {
  const e = environment();
  const a = e.store();
  const b = e.store();
  await a.dispatch("start");
  await b.dispatch("tick");
  const deadline = b.getSnapshot().state.deadline;
  let release;
  const blocker = e.locks.request("user:lock", { mode: "exclusive" }, () => new Promise((resolve) => { release = resolve; }));
  await Promise.resolve();
  e.time(deadline - 1000);
  const pause = a.dispatch("pause");
  await Promise.resolve();
  e.time(deadline + 1000);
  const expiry = b.dispatch("tick");
  await Promise.resolve();
  release();
  await Promise.all([blocker, pause, expiry]);
  assert.equal(e.saved().mode, "focus");
  assert.equal(e.saved().deadline, null);
  assert.equal(e.saved().remaining, 1000);
  assert.deepEqual(a.getSnapshot().state, b.getSnapshot().state);
});

test("failed write preserves the new state and ignores stale reads", async () => {
  const e = environment();
  const a = e.store();
  await a.dispatch("start");
  const deadline = e.saved().deadline;
  e.time(deadline - 1000);
  e.failWrite();
  await a.dispatch("pause");
  assert.equal(a.getSnapshot().persistence, "memory");
  const counts = e.counts();
  e.time(deadline + 1000);
  await a.dispatch("tick");
  await a.dispatch("task", "new-task");
  assert.equal(a.getSnapshot().state.remaining, 1000);
  assert.equal(a.getSnapshot().state.deadline, null);
  assert.equal(a.getSnapshot().state.taskId, "new-task");
  assert.equal(e.saved().deadline, deadline);
  assert.deepEqual(e.counts(), counts);
});

test("normal completion is persisted once and restored by another controller", async () => {
  const e = environment();
  const a = e.store();
  const b = e.store();
  await a.dispatch("start");
  await b.dispatch("tick");
  e.time(e.saved().deadline);
  await Promise.all([a.dispatch("tick"), b.dispatch("tick")]);
  assert.equal(e.saved().completed, 1);
  assert.equal(e.saved().mode, "short");
  assert.equal(e.counts()[1], 2);
  const refreshed = e.store();
  await refreshed.dispatch("tick");
  assert.deepEqual(refreshed.getSnapshot().state, e.saved());
});

test("read failure switches to memory without losing the current timer", async () => {
  const e = environment();
  const a = e.store();
  await a.dispatch("start");
  e.time(2000);
  e.failRead();
  await a.dispatch("pause");
  assert.equal(a.getSnapshot().persistence, "memory");
  assert.equal(a.getSnapshot().remaining, DURATIONS.focus - 1000);
  const counts = e.counts();
  await a.dispatch("start");
  assert.deepEqual(e.counts(), counts);
  assert.equal(a.getSnapshot().state.deadline, 2000 + DURATIONS.focus - 1000);
});

test("lock rejection and absent locks never use unlocked storage", async () => {
  for (const absent of [false, true]) {
    const e = environment();
    e.failLock();
    const a = createPomodoroStore("user", { ...e.options, locks: absent ? undefined : e.locks });
    await a.dispatch("start");
    assert.equal(a.getSnapshot().persistence, "memory");
    assert.equal(a.getSnapshot().state.deadline, 1000 + DURATIONS.focus);
    assert.deepEqual(e.counts(), [0, 0]);
  }
});

test("queued work from a disposed subscription does not mutate storage", async () => {
  const e = environment();
  const a = e.store();
  await a.dispatch("start");
  const counts = e.counts();
  let active = true;
  const tick = a.dispatch("tick", undefined, () => active);
  active = false;
  await tick;
  assert.deepEqual(e.counts(), counts);
});

test("an update that throws does not block the updates after it", async () => {
  const e = environment();
  const a = e.store();
  let fail = true;
  a.subscribe(() => {
    if (fail) { fail = false; throw new Error("listener failed"); }
  });
  await assert.rejects(a.dispatch("start"), /listener failed/);
  e.time(2000);
  await a.dispatch("pause");
  assert.equal(a.getSnapshot().state.deadline, null);
  assert.equal(a.getSnapshot().state.remaining, DURATIONS.focus - 1000);
  assert.equal(e.saved().remaining, DURATIONS.focus - 1000);
});
