import { useEffect, useReducer, useState } from "react";
import { initialTimer, remainingTime, restoreTimer, timerReducer } from "../utils/pomodoro.js";

export default function usePomodoro(userId) {
  const key = `taskflow:pomodoro:${userId}`;
  const [state, dispatch] = useReducer(timerReducer, key, (storageKey) => {
    try {
      return restoreTimer(localStorage.getItem(storageKey), Date.now());
    } catch {
      return initialTimer();
    }
  });
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(state));
    } catch {
      // Timer still works in memory if storage is unavailable.
    }
  }, [key, state]);

  useEffect(() => {
    if (state.deadline === null) return;
    const tick = () => {
      const time = Date.now();
      setNow(time);
      dispatch({ type: "tick", now: time });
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
  }, [state.deadline]);

  const act = (type, taskId) => {
    const time = Date.now();
    setNow(time);
    dispatch({ type, now: time, taskId });
  };
  return { state, act, remaining: remainingTime(state, now) };
}
