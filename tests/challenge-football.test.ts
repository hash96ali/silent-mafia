import { describe, expect, it } from "vitest";
import { footballDeadline, habdScore, initFootball, reduceFootball, resetFootball, type FootballCtx } from "@/challenge/features/football/logic";
import { footballPublic } from "@/challenge/features/football/public";
import type { FootballAction, FootballState, SubActions, SubId } from "@/challenge/features/football/types";
import { fitsLevel, LEVEL_NAMES, type Player } from "@/challenge/shared/types";

const players: Player[] = [
  { id: "a1", name: "علي", team: 0 },
  { id: "a2", name: "سعد", team: 0 },
  { id: "b1", name: "فهد", team: 1 },
  { id: "b2", name: "ناصر", team: 1 },
  { id: "b3", name: "خالد", team: 1 },
];

let clock = 1_000_000;
const ctx = (extra: Partial<FootballCtx> = {}): FootballCtx => ({ now: clock, players, rng: () => 0, ...extra });

function run(s: FootballState, a: FootballAction, extra?: Partial<FootballCtx>): FootballState {
  const r = reduceFootball(s, a, ctx(extra));
  if (!r.ok) throw new Error(r.error);
  return r.state;
}
function refuse(s: FootballState, a: FootballAction, extra?: Partial<FootballCtx>): string {
  const r = reduceFootball(s, a, ctx(extra));
  if (r.ok) throw new Error("expected a refusal");
  return r.error;
}
const sub = <K extends SubId>(id: K, action: SubActions[K]) => ({ type: "sub", sub: id, action }) as FootballAction;

/** A started game with only `subs` selected, and the first one open. */
function started(subs: SubId[]): FootballState {
  let s = initFootball();
  s = run(s, { type: "configure", selected: subs, lineup: [["a1", "a2"], ["b1", "b2"]], level: "medium" });
  s = run(s, { type: "start" });
  s = run(s, { type: "open", sub: subs[0] });
  return run(s, { type: "rules", show: false });
}

describe("Football Information session", () => {
  it("needs exactly 2 players per team from the right team", () => {
    const s = initFootball();
    expect(refuse(s, { type: "configure", lineup: [["a1", "b1"], []] })).toContain("مو من هذا الفريق");
    expect(refuse(s, { type: "configure", lineup: [["a1"], ["b1", "b2", "b3"]] })).toContain("اثنين");
    const one = run(s, { type: "configure", lineup: [["a1"], ["b1", "b2"]], level: "easy" });
    expect(refuse(one, { type: "start" })).toContain("اثنين");
  });

  it("plays only the selected subcategories, one at a time", () => {
    let s = started(["habd", "career"]);
    expect(s.current).toBe("habd");
    expect(refuse(s, { type: "open", sub: "career" })).toContain("أنهِ");
    expect(refuse(s, sub("career", { type: "start" }))).toContain("افتح");
    s = run(s, { type: "pause" });
    expect(refuse(s, sub("habd", { type: "show-question" }))).toContain("متوقفة");
    s = run(s, { type: "resume" });
    const fresh = run(run(initFootball(), { type: "configure", selected: ["habd"], lineup: [["a1", "a2"], ["b1", "b2"]], level: "medium" }), { type: "start" });
    expect(refuse(fresh, { type: "open", sub: "bank" })).toContain("غير مختارة");
  });
});

describe("rules screen", () => {
  it("shows a round type's rules first and waits for the host to begin", () => {
    let s = run(initFootball(), { type: "configure", selected: ["who"], lineup: [["a1", "a2"], ["b1", "b2"]], level: "medium" });
    s = run(run(s, { type: "start" }), { type: "open", sub: "who" });
    expect(footballPublic(s, players).briefing).toBe(true);
    expect(refuse(s, sub("who", { type: "start" }))).toContain("القوانين");
    s = run(s, { type: "rules", show: false });
    expect(footballPublic(s, players).briefing).toBe(false);
    s = run(s, { type: "rules", show: true });
    expect(footballPublic(s, players).briefing).toBe(true);
  });
});

describe("الهبد", () => {
  it("remembers played bank questions across rounds", () => {
    let s = started(["habd"]);
    const q = (id: string) => sub("habd", { type: "load", question: { id, text: "س", answer: 5, notes: "" } });
    for (const a of [q("q1"), sub("habd", { type: "estimate", team: 0, value: 4 }), sub("habd", { type: "estimate", team: 1, value: 9 }), sub("habd", { type: "reveal-answer" }), sub("habd", { type: "next-round" })]) s = run(s, a);
    expect(s.subs.habd.round).toBe(2);
    s = run(s, q("q2"));
    expect(s.subs.habd.used).toEqual(["q1", "q2"]);
  });

  it("remembers every drawn bank item for the match", () => {
    let s = started(["auction"]);
    s = run(s, sub("auction", { type: "load", question: { id: "a1", text: "س", notes: "" } }));
    expect(s.drawn).toEqual(["a1"]);
  });

  it("scores closest 1, exact 2, equal distance 1 each, both exact 2 each", () => {
    expect(habdScore(100, [90, 120])).toEqual([1, 0]);
    expect(habdScore(100, [100, 101])).toEqual([2, 0]);
    expect(habdScore(100, [90, 110])).toEqual([1, 1]);
    expect(habdScore(100, [100, 100])).toEqual([2, 2]);
    expect(habdScore(100, [50, 100])).toEqual([0, 2]);
  });

  it("hides the question and answer from the TV until revealed, then scores", () => {
    let s = started(["habd"]);
    s = run(s, sub("habd", { type: "load", question: { id: null, text: "كم هدف سجل ميسي؟", answer: 850, notes: "سري" } }));
    let tv = JSON.stringify(footballPublic(s, players));
    expect(tv).not.toContain("ميسي");
    expect(tv).not.toContain("850");
    s = run(s, sub("habd", { type: "show-question" }));
    s = run(s, sub("habd", { type: "estimate", team: 0, value: 800 }));
    expect(refuse(s, sub("habd", { type: "reveal-answer" }))).toContain("الفريقين");
    s = run(s, sub("habd", { type: "estimate", team: 1, value: 850 }));
    tv = JSON.stringify(footballPublic(s, players));
    expect(tv).toContain("ميسي");
    expect(tv).not.toContain("800"); // estimates stay hidden until shown
    s = run(s, sub("habd", { type: "reveal-answer" }));
    expect(s.scores).toEqual([0, 2]);
    tv = JSON.stringify(footballPublic(s, players));
    expect(tv).toContain("850");
    expect(tv).not.toContain("سري");
  });

  it("finishes after the configured rounds", () => {
    let s = run(initFootball(), { type: "configure", selected: ["habd", "who"], lineup: [["a1", "a2"], ["b1", "b2"]], totals: { habd: 2 }, level: "easy" });
    s = run(run(run(s, { type: "start" }), { type: "open", sub: "habd" }), { type: "rules", show: false });
    for (let r = 0; r < 2; r++) {
      s = run(s, sub("habd", { type: "load", question: { id: null, text: `س${r}`, answer: 10, notes: "" } }));
      s = run(s, sub("habd", { type: "estimate", team: 0, value: 9 }));
      s = run(s, sub("habd", { type: "estimate", team: 1, value: 20 }));
      s = run(s, sub("habd", { type: "reveal-answer" }));
      s = run(s, sub("habd", { type: "next-round" }));
    }
    expect(s.scores).toEqual([2, 0]);
    expect(s.bySub).toEqual({ habd: [2, 0] });
    expect(footballPublic(s, players).bySub).toEqual({ habd: [2, 0] });
    expect(s.current).toBeNull();
    expect(s.completed).toEqual(["habd"]);
    expect(refuse(s, { type: "open", sub: "habd" })).toContain("انلعبت");
    s = run(s, { type: "open", sub: "who" });
    expect(s.current).toBe("who");
    expect(s.briefing).toBe(true);
  });
});

describe("بدون كلام", () => {
  const list = ["ميسي", "رونالدو", "نيمار"];

  it("alternates teams, keeps the identity secret, and gives the steal to the other team", () => {
    let s = started(["acting"]);
    expect(refuse(s, sub("acting", { type: "draw" }))).toContain("أضف");
    s = run(s, sub("acting", { type: "set-list", names: list }));
    s = run(s, sub("acting", { type: "draw" }));
    const secret = s.subs.acting.current!.name;
    let tv = footballPublic(s, players);
    expect(tv.current).toMatchObject({ id: "acting", team: 0, number: s.subs.acting.current!.num, name: null });
    expect(JSON.stringify(tv)).not.toContain(secret);
    s = run(s, sub("acting", { type: "start" }));
    expect(s.subs.acting.timer.durationMs).toBe(60_000);
    s = run(s, sub("acting", { type: "fail" }));
    expect(s.subs.acting.timer.durationMs).toBe(10_000);
    s = run(s, sub("acting", { type: "steal", correct: true }));
    expect(s.scores).toEqual([0, 1]);
    tv = footballPublic(s, players);
    expect(JSON.stringify(tv)).toContain(secret);

    s = run(s, sub("acting", { type: "next-turn" }));
    s = run(s, sub("acting", { type: "draw" }));
    expect(footballPublic(s, players).current).toMatchObject({ team: 1 });
    expect(s.subs.acting.current!.name).not.toBe(secret); // no repeats
    s = run(s, sub("acting", { type: "start" }));
    s = run(s, sub("acting", { type: "correct" }));
    expect(s.scores).toEqual([0, 2]);
  });

  it("defaults to 10 turns, not 5 rounds", () => {
    expect(initFootball().subs.acting.total).toBe(10);
    expect(initFootball().subs.habd.total).toBe(5);
  });

  it("gives nobody a point when the steal fails", () => {
    let s = started(["acting"]);
    s = run(s, sub("acting", { type: "set-list", names: list }));
    s = run(s, sub("acting", { type: "draw" }));
    s = run(s, sub("acting", { type: "start" }));
    s = run(s, sub("acting", { type: "fail" }));
    s = run(s, sub("acting", { type: "steal", correct: false }));
    expect(s.scores).toEqual([0, 0]);
  });
});

describe("بدون كلام: picking a number", () => {
  it("the team picks a number, the TV sees which numbers are left but no names, and the clock waits for the host", () => {
    let s = started(["acting"]);
    s = run(s, sub("acting", { type: "set-list", names: ["ميسي", "رونالدو", "صلاح"] }));
    s = run(s, sub("acting", { type: "pick", num: 2 }));
    let tv = footballPublic(s, players).current;
    expect(tv).toMatchObject({ stage: "ready", number: 2, name: null });
    expect(JSON.stringify(tv)).not.toContain("رونالدو");
    expect(s.subs.acting.timer.startedAt).toBeNull();
    s = run(s, sub("acting", { type: "pick", num: 3 }));
    expect(s.subs.acting.current?.num).toBe(3);
    s = run(s, sub("acting", { type: "start" }));
    expect(s.subs.acting.timer.startedAt).not.toBeNull();
    s = run(run(s, sub("acting", { type: "correct" })), sub("acting", { type: "next-turn" }));
    tv = footballPublic(s, players).current;
    expect(tv).toMatchObject({ numbers: [{ num: 1, used: false }, { num: 2, used: false }, { num: 3, used: true }] });
    expect(refuse(s, sub("acting", { type: "pick", num: 3 }))).toContain("انلعب");
    expect(refuse(s, sub("acting", { type: "pick", num: 9 }))).toContain("مو في القائمة");
  });
});

describe("كلمة السر: time runs out", () => {
  it("passes the turn to the other team once, when the 30 seconds are up", () => {
    let s = started(["password"]);
    s = run(s, sub("password", { type: "load", secret: { id: null, name: "بنزيما", image: null } }));
    s = run(s, sub("password", { type: "start", team: 0 }));
    const d = footballDeadline(s);
    expect(d?.at).toBe(clock + 30_000);
    expect(refuse(s, sub("password", { type: "time-up", turns: 1 }))).toContain("ما خلص");
    clock += 30_000;
    s = run(s, d!.action);
    expect(s.subs.password).toMatchObject({ turnTeam: 1, turns: 2 });
    expect(s.subs.password.timer.startedAt).toBe(clock);
    // A repeated or late call for the old turn does nothing.
    expect(refuse(s, sub("password", { type: "time-up", turns: 1 }))).toContain("ما خلص");
    s = run(s, sub("password", { type: "timer", op: "pause" }));
    expect(footballDeadline(s)).toBeNull();
  });
});

describe("كلمة السر", () => {
  it("alternates 30-second turns until a team gets it, and hides the player until shown", () => {
    let s = started(["password"]);
    s = run(s, sub("password", { type: "load", secret: { id: null, name: "محمد صلاح", image: null } }));
    expect(JSON.stringify(footballPublic(s, players))).not.toContain("صلاح");
    s = run(s, sub("password", { type: "start", team: 1 }));
    expect(s.subs.password.timer).toMatchObject({ durationMs: 30_000, startedAt: clock });
    s = run(s, sub("password", { type: "next-turn" }));
    s = run(s, sub("password", { type: "next-turn" }));
    expect(s.subs.password).toMatchObject({ turnTeam: 1, turns: 3 });
    s = run(s, sub("password", { type: "correct" }));
    expect(s.scores).toEqual([0, 1]);
    expect(JSON.stringify(footballPublic(s, players))).not.toContain("صلاح");
    s = run(s, sub("password", { type: "show", shown: true }));
    expect(JSON.stringify(footballPublic(s, players))).toContain("صلاح");
  });

  it("lets the host end a round with no points", () => {
    let s = started(["password"]);
    s = run(s, sub("password", { type: "load", secret: { id: null, name: "بنزيما", image: null } }));
    s = run(s, sub("password", { type: "start", team: 0 }));
    s = run(s, sub("password", { type: "end" }));
    expect(s.scores).toEqual([0, 0]);
    expect(s.subs.password.stage).toBe("over");
  });
});

describe("المزاد", () => {
  function won() {
    let s = started(["auction"]);
    s = run(s, sub("auction", { type: "load", question: { id: null, text: "لاعبين لعبوا لأرسنال", notes: "" } }));
    // The question stays off the TV while the teams bid at the host's screen.
    expect(refuse(s, sub("auction", { type: "show-question" }))).toContain("الفائز");
    expect(footballPublic(s, players).current).toMatchObject({ id: "auction", question: null });
    expect(refuse(s, sub("auction", { type: "set-winner", team: 1, bid: 0 }))).toContain("1 إلى 99");
    s = run(s, sub("auction", { type: "set-winner", team: 0, bid: 4 }));
    s = run(s, sub("auction", { type: "set-winner", team: 1, bid: 5 })); // fixed before the clock
    expect(s.subs.auction.winner).toEqual({ team: 1, bid: 5 });
    expect(footballPublic(s, players).current).toMatchObject({ question: null });
    s = run(s, sub("auction", { type: "show-question" }));
    expect(footballPublic(s, players).current).toMatchObject({ question: "لاعبين لعبوا لأرسنال" });
    s = run(s, sub("auction", { type: "start-answering" }));
    expect(s.subs.auction.timer.durationMs).toBe(30_000);
    expect(refuse(s, sub("auction", { type: "set-winner", team: 0, bid: 3 }))).toContain("السؤال");
    return s;
  }

  it("gives the point to the winner when it reaches its number", () => {
    const s = run(won(), sub("auction", { type: "judge", made: true }));
    expect(s.scores).toEqual([0, 1]);
  });

  it("gives the point to the other team when the winner falls short", () => {
    const s = run(won(), sub("auction", { type: "judge", made: false }));
    expect(s.scores).toEqual([1, 0]);
  });
});

describe("صوت معلق", () => {
  it("keeps the answer hidden and syncs playback", () => {
    let s = started(["commentator"]);
    const media = "a".repeat(24);
    s = run(s, sub("commentator", { type: "load", clip: { id: null, media, answer: "هدف أغويرو", notes: "" } }));
    s = run(s, sub("commentator", { type: "play" }));
    expect(s.subs.commentator.playback).toMatchObject({ playing: true, startedAt: clock, offset: 0 });
    clock += 4000;
    s = run(s, sub("commentator", { type: "pause" }));
    expect(s.subs.commentator.playback).toMatchObject({ playing: false, offset: 4000 });
    const tv = JSON.stringify(footballPublic(s, players));
    expect(tv).toContain(media);
    expect(tv).not.toContain("أغويرو");
    s = run(s, sub("commentator", { type: "award", team: 0 }));
    s = run(s, sub("commentator", { type: "reveal-answer" }));
    expect(s.scores).toEqual([1, 0]);
    expect(JSON.stringify(footballPublic(s, players))).toContain("أغويرو");
  });
});

describe("بنك: next question", () => {
  it("puts the next bank question in front of the host after each answer", () => {
    let s = started(["bank"]);
    const q = (n: number) => ({ id: `q${n}`, text: `سؤال ${n}`, answer: `جواب ${n}` });
    s = run(s, sub("bank", { type: "start-turn", next: q(1) }));
    expect(s.subs.bank.question).toEqual(q(1));
    s = run(s, sub("bank", { type: "correct", next: q(2) }));
    expect(s.subs.bank.question).toEqual(q(2));
    expect(s.subs.bank.usedIds).toEqual(["q1", "q2"]);
    // The question and answer are for the host only; the TV never gets them.
    expect(JSON.stringify(footballPublic(s, players))).not.toContain("سؤال 2");
    s = run(s, sub("bank", { type: "wrong" }));
    expect(s.subs.bank.question).toBeNull();
  });
});

describe("بنك", () => {
  const q = { id: null, text: "سؤال", answer: "جواب" };

  it("doubles 1, 2, 4, resets on a wrong answer, banks, and alternates the two players", () => {
    let s = started(["bank"]);
    s = run(s, sub("bank", { type: "start-turn" }));
    expect(s.subs.bank.timer.durationMs).toBe(120_000);
    s = run(s, sub("bank", { type: "correct" }));
    expect(s.subs.bank).toMatchObject({ balance: 1, playerIdx: 1 });
    s = run(s, sub("bank", { type: "correct" }));
    s = run(s, sub("bank", { type: "correct" }));
    expect(s.subs.bank.balance).toBe(4);
    s = run(s, sub("bank", { type: "bank" }));
    expect(s.subs.bank).toMatchObject({ balance: 0, banks: [4, 0] });
    s = run(s, sub("bank", { type: "correct" }));
    s = run(s, sub("bank", { type: "wrong" }));
    expect(s.subs.bank.balance).toBe(0);
    s = run(s, sub("bank", { type: "ask", question: q }));
    expect(footballPublic(s, players).current).not.toHaveProperty("question");
    expect(JSON.stringify(footballPublic(s, players))).not.toContain("جواب");
    expect(s.scores).toEqual([0, 0]); // the internal balance never touches the scoreboard
  });

  it("loses unbanked balance when time runs out", () => {
    let s = started(["bank"]);
    s = run(s, sub("bank", { type: "start-turn" }));
    s = run(s, sub("bank", { type: "correct" }));
    s = run(s, sub("bank", { type: "correct" }));
    clock += 121_000;
    expect(refuse(s, sub("bank", { type: "bank" }))).toContain("انتهى الوقت");
    s = run(s, sub("bank", { type: "end-turn" }));
    expect(s.subs.bank).toMatchObject({ balance: 0, banks: [0, 0] });
  });

  /** Plays one turn that banks `amount` (a power of 2). */
  function turn(s: FootballState, amount: number): FootballState {
    s = run(s, sub("bank", { type: "start-turn" }));
    for (let b = 0; b === 0 || 2 ** (b - 1) < amount; b++) s = run(s, sub("bank", { type: "correct" }));
    if (amount) s = run(s, sub("bank", { type: "bank" }));
    s = run(s, sub("bank", { type: "end-turn" }));
    return run(s, sub("bank", { type: "next-turn" }));
  }

  it("option A: 3 turns each, and the winner gets 3 points", () => {
    let s = started(["bank"]);
    for (const amount of [64, 32, 16, 16, 8, 8]) s = turn(s, amount);
    expect(s.subs.bank.banks).toEqual([88, 56]);
    expect(s.scores).toEqual([3, 0]);
    expect(s.completed).toEqual(["bank"]);
  });

  it("a turn stops at 12 questions, but the team can still bank after the last one", () => {
    let s = started(["bank"]);
    s = run(s, sub("bank", { type: "start-turn" }));
    for (let i = 0; i < 12; i++) s = run(s, sub("bank", { type: "correct" }));
    expect(s.subs.bank.asked).toBe(12);
    expect(s.subs.bank.timer.startedAt).toBeNull();
    expect(refuse(s, sub("bank", { type: "correct" }))).toContain("12");
    expect(refuse(s, sub("bank", { type: "ask", question: { id: null, text: "س", answer: "ج" } }))).toContain("12");
    s = run(s, sub("bank", { type: "bank" }));
    expect(s.subs.bank.banks[0]).toBe(2048);
  });

  it("option B: 2 turns each; a tie is 3 points each", () => {
    let s = run(initFootball(), { type: "configure", selected: ["bank"], lineup: [["a1", "a2"], ["b1", "b2"]], level: "medium" });
    s = run(run(run(s, { type: "start" }), { type: "open", sub: "bank" }), { type: "rules", show: false });
    s = run(s, sub("bank", { type: "configure", mode: "B", turnSec: 60 }));
    for (const amount of [8, 4, 4, 8]) s = turn(s, amount);
    expect(s.subs.bank.banks).toEqual([12, 12]);
    expect(s.scores).toEqual([3, 3]);
    expect(s.completed).toEqual(["bank"]);
  });
});

describe("من اللاعب؟", () => {
  const clues = ["ت1", "ت2", "ت3", "ت4", "ت5"];

  it("scores 5 down to 1 and never shows future clues", () => {
    let s = started(["who"]);
    s = run(s, sub("who", { type: "load", item: { id: null, clues, answer: "زيدان", notes: "" } }));
    s = run(s, sub("who", { type: "start" }));
    let tv = JSON.stringify(footballPublic(s, players));
    expect(tv).toContain("ت1");
    expect(tv).not.toContain("ت2");
    expect(tv).not.toContain("زيدان");
    s = run(s, sub("who", { type: "next-clue" }));
    s = run(s, sub("who", { type: "next-clue" }));
    s = run(s, sub("who", { type: "guess", team: 1, correct: true }));
    expect(s.scores).toEqual([0, 3]);
    tv = JSON.stringify(footballPublic(s, players));
    expect(tv).toContain("زيدان");
  });

  it("frees a banned team when the other team then answers wrong", () => {
    let s = started(["who"]);
    s = run(s, sub("who", { type: "load", item: { id: null, clues, answer: "زيدان", notes: "" } }));
    s = run(s, sub("who", { type: "start" }));
    s = run(s, sub("who", { type: "guess", team: 0, correct: false }));
    s = run(s, sub("who", { type: "next-clue" }));
    expect(refuse(s, sub("who", { type: "guess", team: 0, correct: true }))).toContain("ممنوع");
    s = run(s, sub("who", { type: "guess", team: 1, correct: false }));
    expect(s.subs.who.lockUntil[0]).toBeNull();
    expect(s.subs.who.pendingLock).toEqual([false, true]);
    s = run(s, sub("who", { type: "guess", team: 0, correct: true }));
    expect(s.scores).toEqual([4, 0]);
  });

  it("locks a team that guessed wrong for 50 seconds after the next clue", () => {
    let s = started(["who"]);
    s = run(s, sub("who", { type: "load", item: { id: null, clues, answer: "زيدان", notes: "" } }));
    s = run(s, sub("who", { type: "start" }));
    s = run(s, sub("who", { type: "guess", team: 0, correct: false }));
    expect(refuse(s, sub("who", { type: "guess", team: 0, correct: true }))).toContain("غلط");
    s = run(s, sub("who", { type: "next-clue" }));
    clock += 49_000;
    expect(refuse(s, sub("who", { type: "guess", team: 0, correct: true }))).toContain("ممنوع");
    clock += 2_000;
    s = run(s, sub("who", { type: "guess", team: 0, correct: true }));
    expect(s.scores).toEqual([4, 0]);
  });
});

describe("مسيرة لاعب", () => {
  const logo = "a".repeat(24);
  it("reveals the career club by club, with each club's logo, and gives 2 points before the last stage", () => {
    let s = started(["career"]);
    s = run(s, sub("career", { type: "load", item: { id: null, stages: ["سبورتنغ", "", "مانشستر يونايتد", "ريال مدريد"], logos: [logo, null, "bad", logo], answer: "رونالدو", notes: "" } }));
    expect(s.subs.career.item?.logos).toEqual([logo, null, logo]);
    s = run(s, sub("career", { type: "start" }));
    let tv = footballPublic(s, players);
    expect(tv.current).toMatchObject({ stages: ["سبورتنغ"], logos: [logo], stageCount: 3, answer: null });
    s = run(s, sub("career", { type: "next-stage" }));
    s = run(s, sub("career", { type: "award", team: 0 }));
    expect(s.scores).toEqual([2, 0]);
    tv = footballPublic(s, players);
    expect(tv.current).toMatchObject({ answer: "رونالدو", points: 2 });
  });

  it("gives 1 point once the whole career is shown", () => {
    let s = started(["career"]);
    s = run(s, sub("career", { type: "load", item: { id: null, stages: ["سبورتنغ", "مانشستر يونايتد"], answer: "رونالدو", notes: "" } }));
    s = run(s, sub("career", { type: "start" }));
    s = run(s, sub("career", { type: "next-stage" }));
    s = run(s, sub("career", { type: "award", team: 1 }));
    expect(s.scores).toEqual([0, 1]);
  });
});

describe("reset", () => {
  it("keeps the setup and clears the play", () => {
    let s = started(["career", "habd"]);
    s = run(s, sub("career", { type: "load", item: { id: null, stages: ["أ", "ب"], answer: "س", notes: "" } }));
    s = run(s, sub("career", { type: "start" }));
    s = run(s, sub("career", { type: "award", team: 1 }));
    const r = resetFootball(s);
    expect(r).toMatchObject({ status: "setup", scores: [0, 0], selected: ["habd", "career"], lineup: [["a1", "a2"], ["b1", "b2"]], current: null });
  });
});

describe("levels", () => {
  const setup = (): FootballState => run(initFootball(), { type: "configure", selected: ["habd"], lineup: [["a1", "a2"], ["b1", "b2"]] });

  it("needs a level before the match starts, and keeps it through a reset", () => {
    let s = setup();
    expect(refuse(s, { type: "start" })).toContain("المستوى");
    expect(refuse(s, { type: "configure", level: "x" as never })).toContain("مستوى");
    s = run(s, { type: "configure", level: "insane" });
    s = run(s, { type: "start" });
    expect(s.level).toBe("insane");
    expect(refuse(s, { type: "configure", level: "easy" })).toContain("قبل بدء");
    expect(resetFootball(s).level).toBe("insane");
  });

  it("draws only questions of the match's level, plus ones with no level", () => {
    const qs = [{ level: "easy" as const }, { level: "insane" as const }, {}];
    expect(qs.filter((q) => fitsLevel(q, "insane"))).toEqual([{ level: "insane" }, {}]);
    expect(qs.filter((q) => fitsLevel(q, undefined))).toHaveLength(3);
    expect(LEVEL_NAMES.insane).toBe("فل حنكه");
  });

  it("keeps «فل حنكه» to itself in بدون كلام and كلمة السر", () => {
    for (const sub of ["acting", "password"]) {
      const qs = [{ sub }, { sub, level: "easy" as const }, { sub, level: "hard" as const }, { sub, level: "insane" as const }];
      expect(qs.filter((q) => fitsLevel(q, "insane"))).toEqual([{ sub, level: "insane" }]);
      expect(qs.filter((q) => fitsLevel(q, "easy"))).toEqual([{ sub }, { sub, level: "easy" }]);
    }
  });

  it("draws new بدون كلام names for each match, so one level's names never carry into another", () => {
    const names = Array.from({ length: 10 }, (_, i) => `سهل ${i}`);
    let s = run(initFootball(), { type: "configure", selected: ["acting"], lineup: [["a1", "a2"], ["b1", "b2"]], level: "easy" });
    s = run(s, { type: "start" });
    s = run(s, { type: "open", sub: "acting" });
    s = run(s, { type: "rules", show: false });
    s = run(s, { type: "sub", sub: "acting", action: { type: "set-list", names } });
    expect(s.subs.acting.list).toHaveLength(10);
    const old = s.subs.acting.list;
    s = run(resetFootball(s), { type: "configure", level: "insane" });
    expect(s.subs.acting.list).toEqual([]);
    // A session saved with a leftover list (from before this fix) is cleaned when the match starts.
    s = { ...s, subs: { ...s.subs, acting: { ...s.subs.acting, list: old } } };
    expect(run(s, { type: "start" }).subs.acting.list).toEqual([]);
  });

  it("بنك draws from every level, mixed, whatever the match's level", () => {
    const qs = [
      { sub: "bank", level: "easy" as const },
      { sub: "bank", level: "insane" as const },
      { sub: "who", level: "easy" as const },
    ];
    expect(qs.filter((q) => fitsLevel(q, "hard"))).toEqual(qs.slice(0, 2));
  });
});

describe("levels on the TV", () => {
  it("sends the picked level to the display", () => {
    let s = run(initFootball(), { type: "configure", selected: ["habd"], lineup: [["a1", "a2"], ["b1", "b2"]] });
    expect(footballPublic(s, players).level).toBeNull();
    s = run(s, { type: "configure", level: "hard" });
    expect(footballPublic(s, players).level).toBe("hard");
  });
});
