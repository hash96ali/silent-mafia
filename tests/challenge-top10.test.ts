import { describe, expect, it } from "vitest";
import { initTop10, reduceTop10, resetTop10, starterOf, top10Deadline, top10Public, top10Restored, top10Rules } from "@/challenge/features/top10/logic";
import type { Top10Action, Top10State } from "@/challenge/features/top10/types";

let now = 1000;
function run(s: Top10State, ...actions: Top10Action[]): Top10State {
  for (const a of actions) {
    const r = reduceTop10(s, a, { now });
    if (!r.ok) throw new Error(`${a.type}: ${r.error}`);
    s = r.state;
  }
  return s;
}
const answers = ["أ1", "أ2", "أ3", "أ4", "أ5", "أ6", "أ7", "أ8", "أ9", "أ10"];
const q = { id: "q1", text: "أكثر الدول سكانًا؟", answers, notes: "سري" };
const started = (total = 2) => run(initTop10(), { type: "configure", totalQuestions: total, turnSec: 20 }, { type: "start" }, { type: "rules", show: false });
const live = (total = 2) => run(started(total), { type: "load", question: q }, { type: "show-question" });

describe("توب 10", () => {
  it("team 1 starts the first question, team 2 the second", () => {
    expect(starterOf(1)).toBe(0);
    expect(starterOf(2)).toBe(1);
    expect(live().turn).toBe(0);
  });

  it("needs ten answers", () => {
    const r = reduceTop10(started(), { type: "load", question: { ...q, answers: answers.slice(0, 9) } }, { now });
    expect(r.ok).toBe(false);
  });

  it("a right answer scores its rank and passes the turn", () => {
    let s = run(live(), { type: "correct", rank: 7 });
    expect(s.scores).toEqual([7, 0]);
    expect(s.found[6]).toBe(0);
    expect(s.turn).toBe(1);
    s = run(s, { type: "correct", rank: 10 });
    expect(s.scores).toEqual([7, 10]);
    expect(s.turn).toBe(0);
    expect(reduceTop10(s, { type: "correct", rank: 7 }, { now }).ok).toBe(false);
  });

  it("a wrong answer scores nothing and passes the turn", () => {
    const s = run(live(), { type: "wrong" });
    expect(s.scores).toEqual([0, 0]);
    expect(s.turn).toBe(1);
    expect(s.lastJudgement).toMatchObject({ team: 0, correct: false });
  });

  it("time running out counts as wrong, only for the current turn", () => {
    const s = live();
    const d = top10Deadline(s)!;
    expect(d.at).toBe(now + 20_000);
    const after = run(s, d.action);
    expect(after.turn).toBe(1);
    expect(after.lastJudgement?.timeout).toBe(true);
    expect(reduceTop10(after, d.action, { now }).ok).toBe(false);
    expect(top10Deadline(run(after, { type: "pause" }))).toBeNull();
  });

  it("finding all ten ends the question", () => {
    let s = live();
    for (let r = 1; r <= 10; r++) s = run(s, { type: "correct", rank: r });
    expect(s.stage).toBe("done");
    expect(s.scores).toEqual([1 + 3 + 5 + 7 + 9, 2 + 4 + 6 + 8 + 10]);
    expect(top10Deadline(s)).toBeNull();
  });

  it("the host ends a question, the rest is revealed, and the game ends after the set count", () => {
    let s = run(live(2), { type: "correct", rank: 3 }, { type: "end-question" });
    expect(s.shown.every(Boolean)).toBe(true);
    expect(s.found.filter((f) => f !== null)).toHaveLength(1);
    s = run(s, { type: "next-question" });
    expect(s.round).toBe(2);
    expect(s.stage).toBe("load");
    expect(s.usedQuestionIds).toEqual(["q1"]);
    s = run(s, { type: "load", question: { ...q, id: "q2" } }, { type: "show-question" });
    expect(s.turn).toBe(1);
    s = run(s, { type: "end-question" }, { type: "next-question" });
    expect(s.status).toBe("finished");
    expect(s.scores).toEqual([3, 0]);
  });

  it("the TV sees no question before it is shown and only shown answers", () => {
    let s = run(started(), { type: "load", question: q });
    let tv = top10Public(s);
    expect(tv.question).toBeNull();
    expect(JSON.stringify(tv)).not.toContain("أ1");
    s = run(s, { type: "show-question" }, { type: "correct", rank: 2 });
    tv = top10Public(s);
    expect(tv.question).toBe(q.text);
    expect(tv.answers[1]).toEqual({ rank: 2, text: "أ2", team: 0 });
    expect(tv.answers.filter((a) => a.text)).toHaveLength(1);
    expect(JSON.stringify(tv)).not.toContain("سري");
  });

  it("reset keeps the setup", () => {
    const s = resetTop10(run(live(4), { type: "correct", rank: 5 }));
    expect(s.status).toBe("setup");
    expect(s.totalQuestions).toBe(4);
    expect(s.turnSec).toBe(20);
    expect(s.scores).toEqual([0, 0]);
  });
});

describe("توب 10 rules", () => {
  it("the rules show on the TV at the start and hold play until the host begins", () => {
    let s = run(initTop10(), { type: "configure", totalQuestions: 3, turnSec: 25 }, { type: "start" });
    expect(top10Public(s).briefing).toBe(true);
    expect(top10Public(s).turnSec).toBe(25);
    expect(reduceTop10(s, { type: "load", question: q }, { now }).ok).toBe(false);
    s = run(s, { type: "rules", show: false }, { type: "load", question: q });
    expect(top10Public(s).briefing).toBe(false);
    // Again between questions, never while a turn is in play.
    expect(run(s, { type: "rules", show: true }).briefing).toBe(true);
    s = run(s, { type: "show-question" });
    expect(reduceTop10(s, { type: "rules", show: true }, { now }).ok).toBe(false);
  });

  it("the rules list the host's numbers", () => {
    const r = top10Rules(4, 45).join(" ");
    expect(r).toContain("45");
    expect(r).toContain("4");
  });
});

describe("توب 10 undo", () => {
  it("a turn brought back by undo gets a fresh timer", () => {
    const s = live();
    {
      const back = top10Restored(s, now + 60_000);
      expect(back.timer.startedAt).toBe(now + 60_000);
      expect(top10Deadline(back)!.at).toBe(now + 60_000 + 20_000);
      expect(back.turns).toBe(s.turns + 1);
    }
    const ready = run(started(), { type: "load", question: q });
    expect(top10Restored(ready, now).timer.startedAt).toBeNull();
  });
});
