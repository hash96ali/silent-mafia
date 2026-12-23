"use client";

import { useEffect, useRef } from "react";
import type { Timer } from "../shared/types";
import { secondsLeft } from "./kit";

/**
 * The TV's small sound kit, made with Web Audio (no files): a beep for each of the
 * last 3 seconds, a buzz when time runs out, a bright chime for a right answer and a
 * low buzz for a wrong one. Browsers only play sound after the page has been touched
 * once, so the first click or key press on the TV (the fullscreen button) unlocks it.
 */

let ctx: AudioContext | null = null;

function audio(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return null;
  ctx ??= new AC();
  if (ctx.state === "suspended") void ctx.resume();
  return ctx;
}

if (typeof window !== "undefined") {
  const unlock = () => audio();
  window.addEventListener("pointerdown", unlock, { passive: true });
  window.addEventListener("keydown", unlock);
}

/** One note: `type` wave at `freq` Hz from `at` seconds for `dur` seconds, with a soft attack and fade. */
function tone(freq: number, at: number, dur: number, type: OscillatorType = "sine", gain = 0.25, slideTo?: number) {
  const a = audio();
  if (!a || a.state !== "running") return;
  const t = a.currentTime + at;
  const osc = a.createOscillator();
  const g = a.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(g).connect(a.destination);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

export const sfx = {
  /** One of the last 3 seconds. */
  tick: () => tone(880, 0, 0.12, "square", 0.12),
  /** Time is up. */
  timeUp: () => {
    tone(660, 0, 0.18, "square", 0.14);
    tone(440, 0.2, 0.5, "square", 0.14);
  },
  /** A right answer: a quick rising chime. */
  correct: () => {
    tone(784, 0, 0.14, "triangle", 0.3);
    tone(1047, 0.1, 0.14, "triangle", 0.3);
    tone(1568, 0.2, 0.35, "triangle", 0.28);
  },
  /** A wrong answer: a low falling buzz. */
  wrong: () => {
    tone(196, 0, 0.45, "sawtooth", 0.18, 110);
    tone(185, 0, 0.45, "square", 0.08, 104);
  },
};

/** Beeps on 3, 2 and 1 while `timer` runs, and buzzes when it reaches 0. */
export function useCountdownBeeps(timer: Timer | null | undefined, now: number) {
  const running = !!timer && timer.startedAt !== null;
  const sec = timer ? secondsLeft(timer, now) : null;
  const last = useRef<number | null>(null);
  useEffect(() => {
    const prev = last.current;
    last.current = sec;
    if (!running || sec === null || prev === null || sec === prev) return;
    if (sec >= 1 && sec <= 3 && sec < prev) sfx.tick();
    else if (sec <= 0 && prev > 0) sfx.timeUp();
  }, [sec, running]);
}

/**
 * Plays the right or wrong sound when `key` changes to a new value (a judgement's
 * time, say). The first value seen is skipped, so opening or reloading the TV is silent.
 */
export function useAnswerSound(key: string | number | null | undefined, correct: boolean | null | undefined) {
  const last = useRef<string | number | null | undefined>(undefined);
  const seen = useRef(false);
  useEffect(() => {
    const prev = last.current;
    last.current = key;
    if (!seen.current) {
      seen.current = true;
      return;
    }
    if (key == null || key === prev || correct == null) return;
    if (correct) sfx.correct();
    else sfx.wrong();
  }, [key, correct]);
}
