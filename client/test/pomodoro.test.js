import { test } from "node:test";
import assert from "node:assert/strict";
import { DURATIONS, initialTimer, remainingTime, restoreTimer, timerReducer } from "../src/utils/pomodoro.js";

const act = (state, type, now = 1000, taskId) => timerReducer(state, { type, now, taskId });
const finish = (state, now = 1000) => act(act(state, "start", now), "tick", now + DURATIONS[state.mode]);

test("starts at 25 minutes; pause and resume preserve elapsed time", () => {
  const start = act(initialTimer(), "start");
  assert.equal(remainingTime(start, 61_000), 24 * 60_000);
  const paused = act(start, "pause", 61_000);
  assert.equal(remainingTime(paused, 100_000), 24 * 60_000);
  const resumed = act(paused, "start", 100_000);
  assert.equal(resumed.deadline, 100_000 + 24 * 60_000);
});

test("four completed focus sessions lead to a 15-minute break", () => {
  let state = initialTimer();
  for (let i = 1; i <= 4; i += 1) {
    state = finish(state);
    assert.equal(state.completed, i);
    assert.equal(state.mode, i === 4 ? "long" : "short");
    assert.equal(state.remaining, i === 4 ? 900_000 : 300_000);
    assert.equal(state.deadline, null);
    state = finish(state);
  }
  assert.deepEqual(state, initialTimer());
});

test("skip does not count an unfinished focus and reset keeps the phase", () => {
  const firstBreak = finish(initialTimer());
  const focus = act(firstBreak, "skip");
  const running = act(focus, "start");
  const reset = act(running, "reset", 2000);
  assert.equal(reset.remaining, DURATIONS.focus);
  assert.equal(reset.completed, 1);
  assert.equal(reset.deadline, null);
  const skipped = act(running, "skip", 2000);
  assert.equal(skipped.completed, 1);
  assert.equal(skipped.mode, "short");
});

test("refresh preserves deadline and optional task", () => {
  const linked = act(initialTimer(), "task", 1000, "task-id");
  const running = act(linked, "start");
  const restored = restoreTimer(JSON.stringify(running), 61_000);
  assert.deepEqual(restored, running);
  assert.equal(remainingTime(restored, 61_000), 24 * 60_000);
  assert.equal(act(restored, "task", 61_000, "").taskId, "");
});

test("expired timer after reload advances once and waits for start", () => {
  const running = act(initialTimer(), "start");
  const restored = restoreTimer(JSON.stringify(running), running.deadline + 999_999);
  assert.equal(restored.mode, "short");
  assert.equal(restored.completed, 1);
  assert.equal(restored.deadline, null);
  assert.deepEqual(act(restored, "tick", 9_999_999), restored);
});

test("missing or malformed storage restores a safe default", () => {
  for (const raw of [null, "bad JSON", "{}", JSON.stringify({ ...initialTimer(), remaining: -1 }), JSON.stringify({ ...initialTimer(), mode: "long" })]) {
    assert.deepEqual(restoreTimer(raw, 1000), initialTimer());
  }
});

test("expiry racing a control click cannot double advance", () => {
  const running = act(initialTimer(), "start");
  const state = act(running, "skip", running.deadline);
  assert.equal(state.mode, "short");
  assert.equal(state.completed, 1);
  assert.equal(state.deadline, null);
});

test("paused timer survives refresh and repeated start does not extend deadline", () => {
  const running = act(initialTimer(), "start");
  assert.equal(act(running, "start", 2000), running);
  const paused = act(running, "pause", 5000);
  assert.deepEqual(restoreTimer(JSON.stringify(paused), 1_000_000), paused);
});

test("a stale tab must respect a pause saved by another tab", () => {
  const running = act(initialTimer(), "start", 1000);
  const paused = act(running, "pause", 5000);
  const saved = JSON.stringify(paused);

  const now = running.deadline + 1000;
  const latest = restoreTimer(saved, 0);
  const next = act(latest, "tick", now);

  assert.equal(next.deadline, null);
  assert.equal(next.mode, "focus");
  assert.equal(next.completed, 0);
  assert.equal(next.remaining, paused.remaining);
  assert.deepEqual(next, paused);
});

test("an unpaused shared timer still completes normally", () => {
  const running = act(initialTimer(), "start", 1000);
  const saved = JSON.stringify(running);

  const latest = restoreTimer(saved, 0);
  const next = act(latest, "tick", running.deadline);

  assert.equal(next.mode, "short");
  assert.equal(next.completed, 1);
  assert.equal(next.deadline, null);
});
