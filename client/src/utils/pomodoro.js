export const DURATIONS = { focus: 25 * 60_000, short: 5 * 60_000, long: 15 * 60_000 };

export const initialTimer = () => ({ mode: "focus", completed: 0, remaining: DURATIONS.focus, deadline: null, taskId: "" });

export const remainingTime = (state, now) => state.deadline === null
  ? state.remaining
  : Math.max(0, Math.min(DURATIONS[state.mode], state.deadline - now));

// A finished focus counts toward the long break; a skipped focus does not.
function advance(state, finished) {
  const completed = state.mode === "focus" && finished ? state.completed + 1 : state.completed;
  const mode = state.mode === "focus" ? (completed === 4 ? "long" : "short") : "focus";
  return { ...state, mode, completed: state.mode === "long" ? 0 : completed, remaining: DURATIONS[mode], deadline: null };
}

// Only the current phase expires. The next phase waits for an explicit Start.
export function settleTimer(state, now) {
  return state.deadline !== null && state.deadline <= now ? advance(state, true) : state;
}

export function timerReducer(state, { type, now, taskId }) {
  const current = settleTimer(state, now);
  if (type === "tick") return current;
  if (type === "task") return { ...current, taskId };
  // Do not accidentally skip or start the next phase when a click races expiry.
  if (current !== state) return current;
  switch (type) {
    case "start":
      return current.deadline === null ? { ...current, deadline: now + current.remaining } : current;
    case "pause":
      return current.deadline === null ? current : { ...current, remaining: remainingTime(current, now), deadline: null };
    case "reset":
      return { ...current, remaining: DURATIONS[current.mode], deadline: null };
    case "skip":
      return advance(current, false);
    default:
      return current;
  }
}

export function restoreTimer(raw, now) {
  try {
    const state = JSON.parse(raw);
    if (!state || !Object.hasOwn(DURATIONS, state.mode) ||
        !Number.isInteger(state.completed) || state.completed < 0 || state.completed > 4 ||
        (state.mode === "long") !== (state.completed === 4) ||
        !Number.isFinite(state.remaining) || state.remaining <= 0 || state.remaining > DURATIONS[state.mode] ||
        (state.deadline !== null && (!Number.isFinite(state.deadline) || state.deadline <= 0)) ||
        typeof state.taskId !== "string") return initialTimer();
    return settleTimer(state, now);
  } catch {
    return initialTimer();
  }
}
