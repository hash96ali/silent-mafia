import type { Timer } from "./types";

/** Countdown helpers. Pure: every change returns a new timer. */

export function makeTimer(sec: number): Timer {
  const ms = Math.max(0, Math.round(sec * 1000));
  return { durationMs: ms, startedAt: null, remainingMs: ms };
}

export function remaining(t: Timer, now: number): number {
  if (t.startedAt === null) return t.remainingMs;
  return Math.max(0, t.remainingMs - (now - t.startedAt));
}

export const isRunning = (t: Timer, now: number) => t.startedAt !== null && remaining(t, now) > 0;

export function startTimer(t: Timer, now: number): Timer {
  if (t.startedAt !== null) return t;
  const left = t.remainingMs > 0 ? t.remainingMs : t.durationMs;
  return { ...t, remainingMs: left, startedAt: now };
}

export function pauseTimer(t: Timer, now: number): Timer {
  if (t.startedAt === null) return t;
  return { ...t, remainingMs: remaining(t, now), startedAt: null };
}

export function resetTimer(t: Timer, sec?: number): Timer {
  return sec === undefined ? { ...t, startedAt: null, remainingMs: t.durationMs } : makeTimer(sec);
}
