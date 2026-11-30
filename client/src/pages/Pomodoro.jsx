import React, { useEffect, useState } from "react";
import { useAuth } from "../context/AuthContext.jsx";
import api from "../utils/api.js";
import usePageTitle from "../utils/usePageTitle.js";
import usePomodoro from "../hooks/usePomodoro.js";
import { DURATIONS } from "../utils/pomodoro.js";

const labels = { focus: "Focus", short: "Short break", long: "Long break" };
const secondaryButton = "rounded-lg border border-border px-4 py-2.5 text-sm font-medium text-text hover:bg-surface-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-400";

const FocusTimer = ({ userId }) => {
  const { state, act, remaining, persistence } = usePomodoro(userId);
  const initializing = persistence === "loading";
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const fetchTasks = async () => {
      setLoading(true);
      setError(false);
      try {
        const results = [];
        let page = 1;
        let pages;
        do {
          const { data } = await api.get("/tasks", { params: { page, limit: 50 }, signal: controller.signal });
          results.push(...data.tasks);
          pages = data.meta.pages;
          page += 1;
        } while (page <= pages && !controller.signal.aborted);
        if (!controller.signal.aborted) setTasks(results);
      } catch {
        if (!controller.signal.aborted) setError(true);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    };
    fetchTasks();
    return () => controller.abort();
  }, [attempt]);

  const seconds = Math.ceil(remaining / 1000);
  const time = `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
  const running = state.deadline !== null;
  const ready = state.remaining === DURATIONS[state.mode];
  const progress = 1 - remaining / DURATIONS[state.mode];
  const selectedMissing = state.taskId && !tasks.some((task) => task._id === state.taskId);

  return (
    <section aria-label="Pomodoro timer" className="mx-auto w-full max-w-xl rounded-2xl border border-border-subtle bg-surface-card p-5 sm:p-8">
      <p className="text-center text-lg font-semibold text-text" role="status">{labels[state.mode]} · {running ? "Running" : ready ? "Ready" : "Paused"}</p>
      <div className="relative mx-auto my-6 aspect-square w-full max-w-64">
        <svg viewBox="0 0 220 220" className="h-full w-full" aria-hidden="true">
          <circle cx="110" cy="110" r="98" fill="none" stroke="currentColor" strokeWidth="8" className="text-border" />
          <circle cx="110" cy="110" r="98" fill="none" stroke="currentColor" strokeWidth="8" pathLength="100" strokeDasharray={`${progress * 100} 100`} transform="rotate(-90 110 110)" className={state.mode === "focus" ? "text-primary-400" : "text-emerald-400"} />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span role="timer" aria-label={`${Math.floor(seconds / 60)} minutes ${seconds % 60} seconds remaining`} className="text-5xl font-bold tabular-nums text-text">{time}</span>
          <span className="mt-2 text-sm text-text-secondary">{DURATIONS[state.mode] / 60_000} minute session</span>
        </div>
      </div>
      <div className="mb-6 flex justify-center gap-2" aria-hidden="true">
        {Array.from({ length: 4 }, (_, i) => <span key={i} className={`h-2.5 w-2.5 rounded-full ${i < state.completed ? "bg-primary-400" : "bg-border"}`} />)}
      </div>
      <p className="mb-5 text-center text-sm text-text-secondary">{state.completed} of 4 focus sessions completed</p>
      <div className="flex flex-wrap justify-center gap-2">
        <button type="button" disabled={initializing} onClick={() => act(running ? "pause" : "start")} className="rounded-lg bg-primary-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-primary-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-400">{running ? "Pause" : ready ? "Start" : "Resume"}</button>
        <button type="button" disabled={initializing} onClick={() => act("reset")} className={secondaryButton}>Reset</button>
        <button type="button" disabled={initializing} onClick={() => act("skip")} className={secondaryButton}>Skip</button>
      </div>
      <div className="mt-7 border-t border-border-subtle pt-5">
        <label htmlFor="pomodoro-task" className="mb-2 block text-sm font-medium text-text-label">Link a task (optional)</label>
        <select id="pomodoro-task" disabled={initializing} value={state.taskId} onChange={(event) => act("task", event.target.value)} className="w-full px-3 py-2.5 text-sm">
          <option value="">No task</option>
          {selectedMissing && <option value={state.taskId} disabled>{loading ? "Loading selected task…" : "Selected task unavailable"}</option>}
          {tasks.map((task) => <option key={task._id} value={task._id}>{task.title}</option>)}
        </select>
        {loading && <p className="mt-2 text-sm text-text-secondary" role="status">Loading tasks…</p>}
        {error && <p className="mt-2 text-sm text-red-400" role="alert">Could not load tasks. <button type="button" className="underline" onClick={() => setAttempt((value) => value + 1)}>Retry</button></p>}
        <p className="mt-3 text-sm text-text-secondary">{persistence === "persistent" ? "Your timer is saved on this device." : persistence === "memory" ? "Timer storage or synchronization is unavailable. Changes are not saved or shared across tabs." : "Restoring timer…"} Each new phase starts manually; skipping a focus session does not count toward the long break.</p>
      </div>
    </section>
  );
};

const Pomodoro = () => {
  const { user } = useAuth();
  usePageTitle("Focus Timer");
  return (
    <div className="flex-1 overflow-y-auto p-4 sm:p-6">
      <header className="mb-6">
        <h1 className="text-2xl font-bold text-text">Focus Timer</h1>
        <p className="mt-1 text-sm text-text-secondary">Focus for 25 minutes, then take a break.</p>
      </header>
      <FocusTimer key={user._id} userId={user._id} />
    </div>
  );
};

export default Pomodoro;
