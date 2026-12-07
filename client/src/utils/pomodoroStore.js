import { initialTimer, remainingTime, restoreTimer, timerReducer } from "./pomodoro.js";

// One controller per mounted timer. Every persistent transition uses the same
// origin-wide, per-user lock. A failed controller never reads stale storage again.
export function createPomodoroStore(key, environment) {
  const { clock, storage, locks } = environment;
  let snapshot = { state: initialTimer(), remaining: initialTimer().remaining, persistence: "loading" };
  let memoryOnly = false;
  let queue = Promise.resolve();
  const listeners = new Set();

  function publish(state, persistence) {
    snapshot = { state, persistence, remaining: remainingTime(state, clock()) };
    listeners.forEach((listener) => listener());
  }

  function transition(action, active) {
    if (!active()) return;
    let next = snapshot.state;
    if (action.type === "tick") action = { ...action, now: clock() };
    if (!memoryOnly) {
      let latest;
      try {
        const raw = storage.getItem(key);
        latest = raw === null ? initialTimer() : restoreTimer(raw, 0);
      } catch {
        memoryOnly = true;
        publish(timerReducer(next, action), "memory");
        return;
      }
      next = timerReducer(latest, action);
      try {
        if (next !== latest) storage.setItem(key, JSON.stringify(next));
      } catch {
        memoryOnly = true;
      }
      publish(next, memoryOnly ? "memory" : "persistent");
      return;
    }
    publish(timerReducer(next, action), "memory");
  }

  function dispatch(type, taskId, active = () => true) {
    const action = { type, taskId, now: clock() };
    const run = async () => {
      if (!active()) return;
      if (memoryOnly || !locks) {
        memoryOnly = true;
        transition(action, active);
        return;
      }
      let entered = false;
      try {
        await locks.request(`${key}:lock`, { mode: "exclusive" }, () => {
          entered = true;
          transition(action, active);
        });
      } catch (error) {
        if (entered) throw error;
        if (!active()) return;
        memoryOnly = true;
        transition(action, active);
      }
    };
    // The caller still sees this update's error, but it doesn't block the ones after it.
    const result = queue.then(run);
    queue = result.catch(() => {});
    return result;
  }

  return {
    dispatch,
    getSnapshot: () => snapshot,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
