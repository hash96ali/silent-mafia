import { describe, expect, it } from "vitest";
import { initSinJeem, reduceSinJeem, sinJeemPublic } from "@/challenge/features/sin-jeem/logic";
import type { SinJeemAction, SinJeemState } from "@/challenge/features/sin-jeem/types";
import type { Player } from "@/challenge/shared/types";

const players: Player[] = [
  { id: "a1", name: "علي", team: 0 },
  { id: "a2", name: "سعد", team: 0 },
  { id: "b1", name: "فهد", team: 1 },
];
const ctx = { now: 1000, players };

function run(s: SinJeemState, ...actions: SinJeemAction[]): SinJeemState {
  for (const a of actions) {
    const r = reduceSinJeem(s, a, ctx);
    if (!r.ok) throw new Error(`${a.type}: ${r.error}`);
    s = r.state;
  }
  return s;
}

const q = { id: null, text: "عاصمة اليابان؟", answer: "طوكيو", notes: "سهل" };
const started = () => run(initSinJeem(), { type: "configure", lineup: [["a1", "a2"], ["b1"]], points: 3 }, { type: "start" });

describe("Sin Jeem", () => {
  it("defaults to 5 rounds and needs players on both teams", () => {
    const s = initSinJeem();
    expect(s.totalRounds).toBe(5);
    expect(reduceSinJeem(s, { type: "start" }, ctx).ok).toBe(false);
  });

  it("first buzz gets the turn and a correct answer earns the configured points", () => {
    let s = run(started(), { type: "load", question: q }, { type: "open-buzzers" }, { type: "buzz", playerId: "b1" });
    expect(s.responder).toEqual({ team: 1, playerId: "b1" });
    // A later press is ignored: the turn is taken.
    expect(reduceSinJeem(s, { type: "buzz", playerId: "a1" }, ctx).ok).toBe(false);
    s = run(s, { type: "judge", correct: true });
    expect(s.scores).toEqual([0, 3]);
    expect(s.stage).toBe("done");
    expect(s.roundWinner).toBe(1);
  });

  it("a wrong answer passes the chance to the other team", () => {
    let s = run(started(), { type: "load", question: q }, { type: "open-buzzers" }, { type: "buzz", playerId: "a2" }, { type: "judge", correct: false });
    expect(s.responder?.team).toBe(1);
    expect(s.stage).toBe("answering");
    s = run(s, { type: "judge", correct: true });
    expect(s.scores).toEqual([0, 3]);
  });

  it("both wrong ends the round with no points", () => {
    const s = run(started(), { type: "load", question: q }, { type: "open-buzzers" }, { type: "buzz", playerId: "a1" }, { type: "judge", correct: false }, { type: "judge", correct: false });
    expect(s.scores).toEqual([0, 0]);
    expect(s.stage).toBe("done");
    expect(s.roundWinner).toBeNull();
  });

  it("a team that already answered wrong can't buzz again on the same question", () => {
    let s = run(started(), { type: "load", question: q }, { type: "open-buzzers" }, { type: "buzz", playerId: "a1" });
    s = { ...s, stage: "buzzing", tried: [true, false], responder: null };
    expect(reduceSinJeem(s, { type: "buzz", playerId: "a2" }, ctx).ok).toBe(false);
  });

  it("players outside the lineup can't buzz", () => {
    const s = run(started(), { type: "load", question: q }, { type: "open-buzzers" });
    expect(reduceSinJeem(s, { type: "buzz", playerId: "zz" }, ctx).ok).toBe(false);
  });

  it("finishes after the last round and reports the winner", () => {
    let s = run(initSinJeem(), { type: "configure", totalRounds: 2, lineup: [["a1"], ["b1"]] }, { type: "start" });
    s = run(s, { type: "load", question: q }, { type: "open-buzzers" }, { type: "buzz", playerId: "a1" }, { type: "judge", correct: true }, { type: "next-round" });
    expect(s.round).toBe(2);
    s = run(s, { type: "load", question: q }, { type: "close-round" }, { type: "next-round" });
    expect(s.status).toBe("finished");
    expect(sinJeemPublic(s, players).winner).toBe(0);
  });

  it("blocks play while paused", () => {
    const s = run(started(), { type: "load", question: q }, { type: "pause" });
    expect(reduceSinJeem(s, { type: "open-buzzers" }, ctx).ok).toBe(false);
    expect(run(s, { type: "resume" }).status).toBe("playing");
  });

  it("the public view hides the question until shown, the answer until revealed, and notes always", () => {
    let s = run(started(), { type: "load", question: q });
    let pub = JSON.stringify(sinJeemPublic(s, players));
    expect(pub).not.toContain("عاصمة اليابان");
    expect(pub).not.toContain("طوكيو");
    expect(pub).not.toContain("سهل");
    s = run(s, { type: "show-question" });
    pub = JSON.stringify(sinJeemPublic(s, players));
    expect(pub).toContain("عاصمة اليابان");
    expect(pub).not.toContain("طوكيو");
    s = run(s, { type: "reveal-answer" });
    pub = JSON.stringify(sinJeemPublic(s, players));
    expect(pub).toContain("طوكيو");
    expect(pub).not.toContain("سهل");
  });
});
