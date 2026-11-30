import { useEffect, useMemo, useSyncExternalStore } from "react";
import { createPomodoroStore } from "../utils/pomodoroStore.js";

export default function usePomodoro(userId) {
  const key = `taskflow:pomodoro:${userId}`;
  const store = useMemo(() => createPomodoroStore(key, {
    clock: () => Date.now(),
    storage: {
      getItem: (name) => window.localStorage.getItem(name),
      setItem: (name, value) => window.localStorage.setItem(name, value),
    },
    locks: {
      request: (...args) => navigator.locks.request(...args),
    },
  }), [key]);
  const snapshot = useSyncExternalStore(store.subscribe, store.getSnapshot);

  useEffect(() => {
    let active = true;
    const tick = () => store.dispatch("tick", undefined, () => active);
    const synchronize = (event) => {
      if (event.key === key || event.key === null) void tick();
    };
    window.addEventListener("storage", synchronize);
    window.addEventListener("focus", tick);
    document.addEventListener("visibilitychange", tick);
    void tick();
    return () => {
      active = false;
      window.removeEventListener("storage", synchronize);
      window.removeEventListener("focus", tick);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [key, store]);

  const deadline = snapshot.state.deadline;
  useEffect(() => {
    if (deadline === null) return;
    let active = true;
    let pending = false;
    const tick = async () => {
      if (pending) return;
      pending = true;
      try {
        await store.dispatch("tick", undefined, () => active);
      } finally {
        pending = false;
      }
    };
    const interval = window.setInterval(tick, 250);
    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, [deadline, store]);

  return { ...snapshot, act: (type, taskId) => store.dispatch(type, taskId) };
}
