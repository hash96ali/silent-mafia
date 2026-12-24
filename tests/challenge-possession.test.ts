import { describe, expect, it } from "vitest";
import { canBuzz, initPossession, possessionDeadline, possessionPublic, possessionRestored, reducePossession, resetPossession } from "@/challenge/features/possession/logic";
import type { PossessionAction, PossessionState } from "@/challenge/features/possession/types";
import type { Player } from "@/challenge/shared/types";

const now = 1000;
const players: Player[] = [
  { id: "a1", name: "علي", team: 0 },
  { id: "a2", name: "سعد", team: 0 },
  { id: "a3", name: "فهد", team: 0 },
  { id: "b1", name: "خالد", team: 1 },
  { id: "b2", name: "ناصر", team: 1 },
  { id: "b3", name: "ماجد", team: 1 },
];
const ctx = { now, players };
function run(s: PossessionState, ...actions: PossessionAction[]): PossessionState {
  for (const a of actions) {
    const r = reducePossession(s, a, ctx);
    if (!r.ok) throw new Error(`${a.type}: ${r.error}`);
    s = r.state;
  }
  return s;
}
const err = (s: PossessionState, a: PossessionAction) => {
  const r = reducePossession(s, a, ctx);
  return r.ok ? null : r.error;
};
const q = { id: "q1", text: "عاصمة عمان؟", answer: "مسقط", notes: "سري" };
const started = () => run(initPossession(), { type: "configure", lineup: [["a1", "a2", "a3"], ["b1", "b2", "b3"]] }, { type: "start" }, { type: "rules", show: false });
const open = (s = started()) => run(s, { type: "load", question: q });
/** One full question: `who` buzzes, is right and marks himself. */
const markSelf = (s: PossessionState, who: string) => run(open(s), { type: "buzz", playerId: who }, { type: "judge", correct: true }, { type: "claim", kind: "self" }, { type: "next-question" });

describe("الاستحواذ", () => {
  it("allows at most three players a team", () => {
    const s = run(initPossession());
    expect(err(s, { type: "configure", lineup: [["a1", "a2", "a3", "b1"], []] })).toBeTruthy();
    expect(err(s, { type: "start" })).toBeTruthy();
  });

  it("starts on the rules screen; play waits until the host begins", () => {
    const s = run(initPossession(), { type: "configure", lineup: [["a1"], ["b1"]] }, { type: "start" });
    expect(s.briefing).toBe(true);
    expect(possessionPublic(s, players).briefing).toBe(true);
    expect(err(s, { type: "load", question: q })).toBeTruthy();
    const go = run(s, { type: "rules", show: false }, { type: "load", question: q });
    expect(go.stage).toBe("buzzing");
    // The rules can come back until someone buzzes; the buzzers wait behind them.
    const again = run(go, { type: "rules", show: true });
    expect(canBuzz(again, "a1")).toBe(false);
    expect(canBuzz(run(again, { type: "rules", show: false }), "a1")).toBe(true);
    expect(err(run(go, { type: "buzz", playerId: "a1" }), { type: "rules", show: true })).toBeTruthy();
  });

  it("the first buzz answers and starts the timer", () => {
    const s = run(open(), { type: "buzz", playerId: "b2" });
    expect(s.stage).toBe("answering");
    expect(s.responder).toEqual({ playerId: "b2", team: 1 });
    expect(s.timer.startedAt).toBe(now);
    expect(err(s, { type: "buzz", playerId: "a1" })).toBeTruthy();
  });

  it("a right answer can mark the answerer", () => {
    let s = run(open(), { type: "buzz", playerId: "a1" }, { type: "judge", correct: true });
    expect(s.stage).toBe("reward");
    expect(s.timer.startedAt).toBeNull();
    s = run(s, { type: "claim", kind: "self" });
    expect(s.marks).toEqual(["a1"]);
    expect(s.stage).toBe("done");
  });

  it("a player with a mark can't buzz", () => {
    const s = open(markSelf(started(), "a1"));
    expect(canBuzz(s, "a1")).toBe(false);
    expect(err(s, { type: "buzz", playerId: "a1" })).toBeTruthy();
    expect(err(s, { type: "set-responder", playerId: "a1" })).toBeTruthy();
    expect(canBuzz(s, "a2")).toBe(true);
  });

  it("a right answer can take an opponent's mark instead, and the answerer gets none", () => {
    let s = markSelf(started(), "a1");
    s = run(open(s), { type: "buzz", playerId: "b1" }, { type: "judge", correct: true });
    expect(err(s, { type: "claim", kind: "pull", playerId: "a2" })).toBeTruthy(); // a2 has no mark
    expect(err(s, { type: "claim", kind: "pull", playerId: "b2" })).toBeTruthy(); // own team
    s = run(s, { type: "claim", kind: "pull", playerId: "a1" });
    expect(s.marks).toEqual([]);
    expect(s.lastClaim).toMatchObject({ by: "b1", kind: "pull", from: "a1" });
  });

  it("can't take a mark when the opponent has none", () => {
    const s = run(open(), { type: "buzz", playerId: "b1" }, { type: "judge", correct: true });
    expect(err(s, { type: "claim", kind: "pull", playerId: "a1" })).toBeTruthy();
  });

  it("a wrong answer passes to the other team, then opens to everyone without a mark", () => {
    let s = run(open(markSelf(started(), "a3")), { type: "buzz", playerId: "a1" }, { type: "judge", correct: false });
    expect(s.stage).toBe("buzzing");
    expect(s.phase).toBe("steal");
    expect(s.stealTeam).toBe(1);
    expect(canBuzz(s, "a2")).toBe(false);
    expect(err(s, { type: "buzz", playerId: "a2" })).toBeTruthy();
    s = run(s, { type: "buzz", playerId: "b1" }, { type: "judge", correct: false });
    expect(s.phase).toBe("all");
    // Everyone without a mark, the ones who missed included.
    expect(canBuzz(s, "a1")).toBe(true);
    expect(canBuzz(s, "b1")).toBe(true);
    expect(canBuzz(s, "a3")).toBe(false);
    s = run(s, { type: "buzz", playerId: "a1" }, { type: "judge", correct: false });
    expect(s.phase).toBe("all");
    expect(s.stage).toBe("buzzing");
    s = run(s, { type: "buzz", playerId: "b3" }, { type: "judge", correct: true }, { type: "claim", kind: "self" });
    expect(s.marks).toEqual(["a3", "b3"]);
  });

  it("the buzzers are open as soon as the question is loaded, with it still off the TV", () => {
    let s = open(markSelf(started(), "a1"));
    expect(s.stage).toBe("buzzing");
    expect(canBuzz(s, "a1")).toBe(false); // flag up
    expect(canBuzz(s, "a2")).toBe(true);
    // Until someone buzzes the host can swap the question.
    s = run(s, { type: "load", question: { ...q, id: "q2", text: "سؤال ثاني" } });
    s = run(s, { type: "buzz", playerId: "b1" });
    expect(possessionPublic(s, players).question).toBeNull();
    expect(err(s, { type: "load", question: q })).toBeTruthy();
    s = run(s, { type: "judge", correct: false });
    expect(err(s, { type: "load", question: q })).toBeTruthy();
    expect(possessionPublic(run(s, { type: "show-question" }), players).question).toBe("سؤال ثاني");
  });

  it("the other team has 20 seconds after a wrong answer, then the buzzers open to everyone", () => {
    const at = (s: PossessionState, a: PossessionAction, t: number) => reducePossession(s, a, { now: t, players });
    let s = run(open(), { type: "buzz", playerId: "a1" });
    expect(possessionDeadline(s)).toBeNull(); // the answer timer never moves the game on
    s = run(s, { type: "judge", correct: false });
    expect(possessionDeadline(s)).toEqual({ at: now + 20_000, action: { type: "steal-over" } });
    expect(at(s, { type: "steal-over" }, now + 19_000).ok).toBe(false);

    // A buzz in time stops the window and starts a normal answer.
    const taken = run(s, { type: "buzz", playerId: "b1" });
    expect(taken.timer.durationMs).toBe(10_000);
    expect(possessionDeadline(taken)).toBeNull();

    const over = at(s, { type: "steal-over" }, now + 20_050);
    if (!over.ok) throw new Error(over.error);
    expect(over.state.phase).toBe("all");
    expect(canBuzz(over.state, "a1")).toBe(true);
    expect(canBuzz(over.state, "b1")).toBe(true);
    expect(possessionDeadline(over.state)).toBeNull();

    // A pause holds the window; resuming carries on with what was left.
    const held = at(s, { type: "pause" }, now + 5_000);
    if (!held.ok) throw new Error(held.error);
    expect(possessionDeadline(held.state)).toBeNull();
    const back = at(held.state, { type: "resume" }, now + 60_000);
    if (!back.ok) throw new Error(back.error);
    expect(possessionDeadline(back.state)?.at).toBe(now + 75_000);

    // Undoing a slip press gives the team its full window again.
    expect(possessionDeadline(possessionRestored(s, now + 90_000))?.at).toBe(now + 110_000);
  });

  it("the host can cancel a question; nobody gets a mark", () => {
    const s = run(open(), { type: "buzz", playerId: "a1" }, { type: "judge", correct: false }, { type: "cancel-question" });
    expect(s.stage).toBe("done");
    expect(s.marks).toEqual([]);
    expect(run(s, { type: "next-question" }).round).toBe(2);
  });

  it("with three flags up, a right answer must take one down", () => {
    let s = markSelf(markSelf(markSelf(started(), "a1"), "a2"), "b1");
    expect(s.marks.length).toBe(3);
    s = run(open(s), { type: "buzz", playerId: "b2" }, { type: "judge", correct: true });
    expect(err(s, { type: "claim", kind: "self" })).toContain("٣ أعلام");
    s = run(s, { type: "claim", kind: "pull", playerId: "a1" });
    expect(s.marks).toEqual(["a2", "b1"]);
  });

  it("the first team with every player marked wins", () => {
    let s = markSelf(started(), "a1");
    s = markSelf(s, "a2");
    s = run(open(s), { type: "buzz", playerId: "a3" }, { type: "judge", correct: true }, { type: "claim", kind: "self" });
    expect(s.status).toBe("finished");
    expect(s.winner).toBe(0);
  });

  it("the TV sees no question before it is shown, no answer before it is revealed, no notes", () => {
    let s = run(started(), { type: "load", question: q });
    let p = possessionPublic(s, players);
    expect(p.question).toBeNull();
    expect(JSON.stringify(p)).not.toContain("مسقط");
    expect(JSON.stringify(p)).not.toContain("سري");
    s = run(s, { type: "show-question" });
    p = possessionPublic(s, players);
    expect(p.question).toBe(q.text);
    expect(p.answer).toBeNull();
    s = run(s, { type: "buzz", playerId: "a1" }, { type: "judge", correct: true });
    p = possessionPublic(s, players);
    expect(p.answer).toBe("مسقط");
    expect(p.lineup[0][0]).toEqual({ id: "a1", name: "علي", marked: false, banned: false });
  });

  it("the host can bar a cheater from answering this question only", () => {
    let s = run(open(), { type: "ban", playerId: "a1" });
    expect(canBuzz(s, "a1")).toBe(false);
    expect(err(s, { type: "buzz", playerId: "a1" })).toBeTruthy();
    expect(possessionPublic(s, players).lineup[0][0].banned).toBe(true);
    s = run(s, { type: "cancel-question" }, { type: "next-question" });
    expect(canBuzz(open(s), "a1")).toBe(true);
  });

  it("a ban given between questions covers the next one", () => {
    let s = run(open(), { type: "cancel-question" }, { type: "ban", playerId: "b1" });
    s = open(run(s, { type: "next-question" }));
    expect(canBuzz(s, "b1")).toBe(false);
    s = run(s, { type: "unban", playerId: "b1" });
    expect(canBuzz(s, "b1")).toBe(true);
  });

  it("the host can take a cheater's mark away", () => {
    let s = markSelf(started(), "a1");
    s = run(s, { type: "strip", playerId: "a1" });
    expect(s.marks).toEqual([]);
    expect(s.scores).toEqual([0, 0]);
    expect(err(s, { type: "strip", playerId: "a1" })).toBeTruthy();
  });

  it("reset keeps the lineup and clears the marks", () => {
    const s = resetPossession(markSelf(started(), "a1"));
    expect(s.status).toBe("setup");
    expect(s.marks).toEqual([]);
    expect(s.lineup[0]).toEqual(["a1", "a2", "a3"]);
  });
});
