import { useEffect, useRef, useState } from "react";
import {
  initialTimer,
  remainingTime,
  restoreTimer,
  timerReducer,
} from "../utils/pomodoro.js";

function readTimer(key, fallback) {
  try {
    const raw = localStorage.getItem(key);

    // Restore without advancing an expired session.
    return raw === null
      ? fallback
      : restoreTimer(raw, 0);
  } catch {
    return fallback;
  }
}

export default function usePomodoro(userId) {
  const key = `taskflow:pomodoro:${userId}`;

  const [state, setState] = useState(() =>
    readTimer(key, initialTimer())
  );

  const [now, setNow] = useState(() => Date.now());
  const stateRef = useRef(state);

  useEffect(() => {
    const synchronize = (event) => {
      if (event && event.key !== key && event.key !== null) {
        return;
      }

      const latest = readTimer(key, initialTimer());

      stateRef.current = latest;
      setState(latest);
      setNow(Date.now());
    };

    synchronize();

    window.addEventListener("storage", synchronize);

    return () => {
      window.removeEventListener("storage", synchronize);
    };
  }, [key]);

  useEffect(() => {
    if (state.deadline === null) return;

    const tick = () => {
      const time = Date.now();

      setNow(time);

      // Read the latest shared state before processing expiry.
      const latest = readTimer(key, stateRef.current);

      const next = timerReducer(latest, {
        type: "tick",
        now: time,
      });

      if (next !== latest) {
        try {
          localStorage.setItem(key, JSON.stringify(next));
        } catch {
          // Continue in memory if storage is unavailable.
        }
      }

      stateRef.current = next;
      setState(next);
    };

    tick();

    const interval = window.setInterval(tick, 250);

    window.addEventListener("focus", tick);
    document.addEventListener("visibilitychange", tick);

    return () => {
      window.clearInterval(interval);
      window.removeEventListener("focus", tick);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [key, state.deadline]);

  const act = (type, taskId) => {
    const time = Date.now();

    setNow(time);

    // Apply user actions to the latest persisted state.
    const latest = readTimer(key, stateRef.current);

    const next = timerReducer(latest, {
      type,
      now: time,
      taskId,
    });

    if (next !== latest) {
      try {
        localStorage.setItem(key, JSON.stringify(next));
      } catch {
        // Continue in memory if storage is unavailable.
      }
    }

    stateRef.current = next;
    setState(next);
  };

  return {
    state,
    act,
    remaining: remainingTime(state, now),
  };
}