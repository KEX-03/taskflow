// Runs real React hooks in separate same-origin documents, using native Web Locks.
// Open /test/pomodoroHook.browser.html on the client Vite development server.
import { createElement, useEffect } from "react";
import { createRoot } from "react-dom/client";
import usePomodoro from "../src/hooks/usePomodoro.js";

const params = new URLSearchParams(location.search);
const results = document.querySelector("#results");
const wait = (ms) => new Promise((resolve) => window.setTimeout(resolve, ms));

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

async function until(condition, message) {
  for (let attempt = 0; attempt < 250; attempt += 1) {
    if (await condition()) return;
    await wait(20);
  }
  throw new Error(message);
}

if (params.has("frame")) {
  let current;
  let now = 1000;
  let failWrites = false;
  let failReads = false;
  const originalGet = Storage.prototype.getItem;
  const originalSet = Storage.prototype.setItem;
  Date.now = () => now;
  // Drive ticks explicitly via focus events to make the lock ordering deterministic.
  const interval = window.setInterval.bind(window);
  window.setInterval = (callback, delay, ...args) =>
    delay === 250 ? 0 : interval(callback, delay, ...args);
  Storage.prototype.getItem = function (key) {
    if (failReads && key.startsWith("taskflow:pomodoro:")) throw new Error("Read denied");
    return originalGet.call(this, key);
  };
  Storage.prototype.setItem = function (key, value) {
    if (failWrites && key.startsWith("taskflow:pomodoro:")) throw new Error("Write denied");
    return originalSet.call(this, key, value);
  };
  if (params.has("noLocks")) Object.defineProperty(navigator, "locks", { value: undefined });
  const user = params.get("user");
  const root = createRoot(document.querySelector("#root"));
  function Probe() {
    const timer = usePomodoro(user);
    useEffect(() => { current = timer; }, [timer]);
    return null;
  }
  root.render(createElement(Probe));
  window.timerProbe = {
    current: () => current,
    act: (type, taskId) => current.act(type, taskId),
    time: (value) => { now = value; },
    tick: () => window.dispatchEvent(new Event("focus")),
    failWrites: () => { failWrites = true; },
    failReads: () => { failReads = true; },
  };
} else {
  const frames = [];
  const keys = new Set();
  const messages = [];
  const prefix = `hook-test-${crypto.randomUUID()}`;
  const key = (name) => `taskflow:pomodoro:${prefix}-${name}`;

  async function tab(name, noLocks = false) {
    keys.add(key(name));
    const frame = document.createElement("iframe");
    frame.hidden = true;
    const query = new URLSearchParams({ frame: "1", user: `${prefix}-${name}` });
    if (noLocks) query.set("noLocks", "1");
    frame.src = `${location.pathname}?${query}`;
    frames.push(frame);
    document.body.append(frame);
    await until(() => {
      const timer = frame.contentWindow.timerProbe?.current();
      return timer && timer.persistence !== "loading";
    }, "Hook failed to initialize");
    return frame.contentWindow.timerProbe;
  }

  async function run() {
    assert(navigator.locks, "Web Locks unavailable in this browser context");
    const a = await tab("race");
    const b = await tab("race");
    await a.act("start");
    await until(() => b.current().state.deadline !== null, "Storage event did not sync start");
    const deadline = b.current().state.deadline;
    const lockName = `${key("race")}:lock`;
    let release;
    const blocker = navigator.locks.request(lockName, () => new Promise((resolve) => { release = resolve; }));
    await until(() => release, "Failed to acquire test lock");
    try {
      a.time(deadline - 1000);
      const pause = a.act("pause");
      await until(async () => (await navigator.locks.query()).pending.some((lock) => lock.name === lockName), "Pause did not wait for exclusive lock");
      b.time(deadline + 1000);
      b.tick();
      await wait(300);
      assert(JSON.parse(localStorage.getItem(key("race"))).deadline === deadline, "Storage changed without the lock");
      release();
      await pause;
      await until(() => b.current().state.deadline === null, "Pause did not synchronize");
      await until(() => a.current().state.deadline === null, "Pause not reflected in first tab");
      const saved = JSON.parse(localStorage.getItem(key("race")));
      assert(saved.mode === "focus" && saved.completed === 0 && saved.remaining === 1000, "Stale expiry overwrote pause");
    } finally {
      release();
      await blocker;
    }
    const refreshed = await tab("race");
    assert(refreshed.current().state.remaining === 1000 && refreshed.current().state.deadline === null, "Reload did not preserve pause");
    messages.push("PASS: actual hooks serialize pause/expiry, sync storage events, and restore pause");

    const c = await tab("write-failure");
    await c.act("start");
    await until(() => c.current().state.deadline !== null, "Start failed");
    const oldDeadline = c.current().state.deadline;
    c.time(oldDeadline - 2000);
    c.failWrites();
    await c.act("pause");
    await until(() => c.current().persistence === "memory", "Write failure not reported");
    c.time(oldDeadline + 1000);
    c.tick();
    await c.act("task", "kept-in-memory");
    await until(() => c.current().state.taskId === "kept-in-memory", "Memory action not applied");
    assert(c.current().state.remaining === 2000 && c.current().state.deadline === null && c.current().state.mode === "focus", "Stale persisted data overwrote memory");
    assert(JSON.parse(localStorage.getItem(key("write-failure"))).deadline === oldDeadline, "Failed write unexpectedly changed storage");
    messages.push("PASS: actual hook preserves failed-write state despite later ticks and readable old data");

    const d = await tab("expiry");
    await d.act("start");
    await until(() => d.current().state.deadline !== null, "Start failed");
    d.time(d.current().state.deadline + 1);
    d.tick();
    await until(() => d.current().state.mode === "short", "Normal expiry failed");
    assert(d.current().state.completed === 1 && d.current().state.deadline === null, "Normal expiry state invalid");
    const restored = await tab("expiry");
    assert(restored.current().state.completed === 1, "Completed session not persisted");
    messages.push("PASS: normal expiry and completion restoration");

    const e = await tab("fallback", true);
    assert(e.current().persistence === "memory", "Missing locks not reported");
    await e.act("start");
    await until(() => e.current().state.deadline !== null, "Fallback start failed");
    assert(localStorage.getItem(key("fallback")) === null, "Fallback wrote unlocked storage");
    const f = await tab("read-failure");
    await f.act("start");
    await until(() => f.current().state.deadline !== null, "Start failed");
    f.time(2000);
    f.failReads();
    await f.act("pause");
    await until(() => f.current().persistence === "memory", "Read failure not reported");
    assert(f.current().state.deadline === null && f.current().state.remaining === 1499000, "Read failure lost state");
    messages.push("PASS: absent locks and storage read failure use safe memory fallback");
  }

  try {
    await run();
    document.documentElement.dataset.result = "passed";
  } catch (error) {
    messages.push(`FAIL: ${error.message}`);
    document.documentElement.dataset.result = "failed";
  } finally {
    frames.forEach((frame) => frame.remove());
    keys.forEach((name) => localStorage.removeItem(name));
    results.textContent = messages.join("\n");
  }
}
