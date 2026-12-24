import { makeTimer, pauseTimer, remaining, resetTimer, startTimer } from "../../shared/timer";
import { LEVELS, type Player, type Team, type TeamIndex, type Timer } from "../../shared/types";
import type {
  BankQuestion,
  ActingAction,
  ActingState,
  AuctionAction,
  AuctionState,
  BankAction,
  BankState,
  CareerAction,
  CareerState,
  CommentatorAction,
  CommentatorState,
  FootballAction,
  FootballState,
  HabdAction,
  HabdState,
  PasswordAction,
  PasswordState,
  SubCtx,
  SubId,
  SubResult,
  SubStates,
  WhoAction,
  WhoState,
} from "./types";
import { SUB_IDS, SUB_NAMES } from "./types";

/** Defaults from the spec (Part 6). Acting counts player turns, Bank counts team turns. */
export const FOOTBALL_DEFAULTS = {
  rounds: 5,
  actingTurns: 10,
  actingSec: 60,
  stealSec: 10,
  passwordSec: 30,
  auctionSec: 30,
  bankSec: 120,
  whoLockMs: 50_000,
  playersPerTeam: 2,
};

/** Points بنك gives its winner (and each team on a tie). */
export const BANK_POINTS = 3;
/** A Bank turn ends after this many questions, or when its time runs out, whichever comes first. */
export const BANK_QUESTIONS = 12;

const other = (t: TeamIndex): TeamIndex => (t === 0 ? 1 : 0);
const err = <S>(error: string): SubResult<S> => ({ ok: false, error });
const okS = <S>(state: S, extra: { award?: [number, number]; log?: string } = {}): SubResult<S> => ({ ok: true, state, ...extra });
const point = (t: TeamIndex, n = 1): [number, number] => (t === 0 ? [n, 0] : [0, n]);
const cleanText = (v: unknown, max = 500) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");
const isTeam = (t: unknown): t is TeamIndex => t === 0 || t === 1;

function timerOp(t: Timer, op: unknown, now: number): Timer | null {
  if (op === "start") return startTimer(t, now);
  if (op === "pause") return pauseTimer(t, now);
  if (op === "reset") return resetTimer(t);
  return null;
}

// ======================= init =======================

export function initHabd(total = FOOTBALL_DEFAULTS.rounds): HabdState {
  return { round: 1, total, done: false, stage: "pick", question: null, questionShown: false, estimates: [null, null], estimatesShown: false, result: null };
}
export function initActing(total = FOOTBALL_DEFAULTS.actingTurns, list: ActingState["list"] = []): ActingState {
  return { turn: 1, total, done: false, list, used: [], stage: "pick", current: null, revealed: false, timer: makeTimer(FOOTBALL_DEFAULTS.actingSec), result: null };
}
export function initPassword(total = FOOTBALL_DEFAULTS.rounds): PasswordState {
  return { round: 1, total, done: false, stage: "pick", secret: null, shown: false, turnTeam: 0, turns: 0, timer: makeTimer(FOOTBALL_DEFAULTS.passwordSec), result: null };
}
export function initAuction(total = FOOTBALL_DEFAULTS.rounds): AuctionState {
  return { round: 1, total, done: false, stage: "pick", question: null, questionShown: false, winner: null, timer: makeTimer(FOOTBALL_DEFAULTS.auctionSec), result: null };
}
export function initCommentator(total = FOOTBALL_DEFAULTS.rounds): CommentatorState {
  return { round: 1, total, done: false, stage: "pick", clip: null, playback: { playing: false, startedAt: null, offset: 0, seq: 0 }, answerShown: false, result: null };
}
export function initBank(mode: BankState["mode"] = "A", turnSec = FOOTBALL_DEFAULTS.bankSec): BankState {
  return { mode, turnSec, turnIndex: 0, done: false, stage: "ready", balance: 0, banks: [0, 0], playerIdx: 0, question: null, usedIds: [], timer: makeTimer(turnSec) };
}
export function initWho(total = FOOTBALL_DEFAULTS.rounds): WhoState {
  return { round: 1, total, done: false, stage: "pick", item: null, revealed: 0, pendingLock: [false, false], lockUntil: [null, null], answerShown: false, result: null };
}
export function initCareer(total = FOOTBALL_DEFAULTS.rounds): CareerState {
  return { round: 1, total, done: false, stage: "pick", item: null, revealed: 0, answerShown: false, result: null };
}

export function initSubs(): SubStates {
  return {
    habd: initHabd(),
    acting: initActing(),
    password: initPassword(),
    auction: initAuction(),
    commentator: initCommentator(),
    bank: initBank(),
    who: initWho(),
    career: initCareer(),
  };
}

export function initFootball(): FootballState {
  return { status: "setup", lineup: [[], []], selected: [...SUB_IDS], current: null, completed: [], scores: [0, 0], history: [], lastAward: null, bySub: {}, subs: initSubs() };
}

/** Rounds (or turns) a subcategory is set to play. */
export function subTotal(subs: SubStates, id: SubId): number {
  if (id === "bank") return bankTurns(subs.bank.mode);
  if (id === "acting") return subs.acting.total;
  return (subs[id] as { total: number }).total;
}

/** Reset keeps the setup (subcategories, lineup, round counts, Bank options) and clears play. The Acting names go too: they were drawn for the old match and its level. */
export function resetFootball(s: FootballState): FootballState {
  const t = s.subs;
  return {
    ...initFootball(),
    selected: s.selected,
    lineup: s.lineup,
    ...(s.level ? { level: s.level } : {}),
    subs: {
      habd: initHabd(t.habd.total),
      acting: initActing(t.acting.total),
      password: initPassword(t.password.total),
      auction: initAuction(t.auction.total),
      commentator: initCommentator(t.commentator.total),
      bank: initBank(t.bank.mode, t.bank.turnSec),
      who: initWho(t.who.total),
      career: initCareer(t.career.total),
    },
  };
}

// ======================= الهبد =======================

export function habdScore(answer: number, est: [number, number]): [number, number] {
  const exact: [boolean, boolean] = [est[0] === answer, est[1] === answer];
  if (exact[0] || exact[1]) return [exact[0] ? 2 : 0, exact[1] ? 2 : 0];
  const d0 = Math.abs(est[0] - answer);
  const d1 = Math.abs(est[1] - answer);
  if (d0 === d1) return [1, 1];
  return d0 < d1 ? [1, 0] : [0, 1];
}

export function reduceHabd(s: HabdState, a: HabdAction, ctx: SubCtx): SubResult<HabdState> {
  switch (a.type) {
    case "load": {
      if (s.stage !== "pick") return err("أنهِ الجولة الحالية أولًا.");
      const text = cleanText(a.question?.text, 1000);
      const answer = Number(a.question?.answer);
      if (!text) return err("اكتب السؤال.");
      if (!Number.isFinite(answer)) return err("الجواب لازم يكون رقم.");
      const id = typeof a.question.id === "string" ? a.question.id : null;
      const used = id && !(s.used ?? []).includes(id) ? [...(s.used ?? []), id] : (s.used ?? []);
      return okS({ ...s, stage: "question", question: { id, text, answer, notes: cleanText(a.question.notes, 1000) }, questionShown: false, estimates: [null, null], estimatesShown: false, result: null, used });
    }
    case "show-question":
      if (s.stage !== "question") return err("لا يوجد سؤال.");
      return okS({ ...s, questionShown: true });
    case "estimate": {
      if (s.stage !== "question") return err("لا يوجد سؤال مفتوح.");
      if (!isTeam(a.team) || !Number.isFinite(Number(a.value))) return err("اكتب رقم.");
      const estimates: HabdState["estimates"] = [...s.estimates];
      estimates[a.team] = Number(a.value);
      return okS({ ...s, estimates, estimatesShown: false });
    }
    case "show-estimates":
      if (s.stage !== "question") return err("لا يوجد سؤال مفتوح.");
      if (s.estimates[0] === null || s.estimates[1] === null) return err("سجّل تقدير الفريقين أولًا.");
      return okS({ ...s, estimatesShown: true });
    case "reveal-answer": {
      if (s.stage !== "question" || !s.question) return err("لا يوجد سؤال مفتوح.");
      const [e0, e1] = s.estimates;
      if (e0 === null || e1 === null) return err("سجّل تقدير الفريقين أولًا.");
      const result = habdScore(s.question.answer, [e0, e1]);
      const parts = ([0, 1] as const).filter((t) => result[t] > 0).map((t) => `${ctx.teamName(t)} +${result[t]}`);
      return okS({ ...s, stage: "revealed", questionShown: true, estimatesShown: true, result }, { award: result, log: `الهبد: الجواب ${s.question.answer}. ${parts.join("، ")}` });
    }
    case "next-round":
      if (s.stage !== "revealed") return err("اكشف الجواب أولًا.");
      if (s.round >= s.total) return okS({ ...s, done: true });
      return okS({ ...initHabd(s.total), round: s.round + 1, used: s.used ?? [] });
  }
  return err("طلب غير معروف.");
}

// ======================= بدون كلام (acting) =======================

/** Team 1 acts first, then the turns alternate. */
export const actingTeam = (turn: number): TeamIndex => ((turn - 1) % 2 === 0 ? 0 : 1);

export function reduceActing(s: ActingState, a: ActingAction, ctx: SubCtx): SubResult<ActingState> {
  const team = actingTeam(s.turn);
  switch (a.type) {
    case "set-list": {
      if (s.stage !== "pick") return err("عدّل القائمة بين الأدوار.");
      const names = (Array.isArray(a.names) ? a.names : []).map((n) => cleanText(n, 60));
      if (names.length > 10) return err("القائمة من 1 إلى 10.");
      const list = names.map((name, i) => ({ num: i + 1, name })).filter((x) => x.name);
      return okS({ ...s, list, used: s.used.filter((n) => list.some((x) => x.num === n)) });
    }
    case "draw": {
      if (s.stage !== "pick" && s.stage !== "ready") return err("السحب قبل بداية الدور فقط.");
      const left = s.list.filter((x) => !s.used.includes(x.num) && x.num !== s.current?.num);
      if (!left.length) return err(s.list.length ? "كل الأسماء انلعبت. أضف أسماء جديدة للقائمة." : "أضف أسماء اللاعبين للقائمة أولًا.");
      const pick = left[Math.floor(ctx.rng() * left.length) % left.length];
      return okS({ ...s, stage: "ready", current: pick, revealed: false, timer: makeTimer(FOOTBALL_DEFAULTS.actingSec) });
    }
    case "pick": {
      if (s.stage !== "pick" && s.stage !== "ready") return err("اختيار الرقم قبل بداية الدور فقط.");
      if (!s.list.length) return err("أضف أسماء اللاعبين للقائمة أولًا.");
      const pick = s.list.find((x) => x.num === a.num);
      if (!pick) return err("الرقم مو في القائمة.");
      if (s.used.includes(pick.num)) return err("الرقم هذا انلعب.");
      return okS({ ...s, stage: "ready", current: pick, revealed: false, timer: makeTimer(FOOTBALL_DEFAULTS.actingSec) });
    }
    case "start":
      if (s.stage !== "ready" || !s.current) return err("اختر رقم أولًا.");
      return okS({ ...s, stage: "acting", used: [...s.used, s.current.num], timer: startTimer(makeTimer(FOOTBALL_DEFAULTS.actingSec), ctx.now) });
    case "correct":
      if (s.stage !== "acting") return err("الدور لم يبدأ.");
      return okS({ ...s, stage: "over", result: team, revealed: true, timer: pauseTimer(s.timer, ctx.now) }, { award: point(team), log: `بدون كلام: ${ctx.teamName(team)} عرف ${s.current?.name ?? ""} (+1)` });
    case "fail":
      if (s.stage !== "acting") return err("الدور لم يبدأ.");
      return okS({ ...s, stage: "steal", timer: startTimer(makeTimer(FOOTBALL_DEFAULTS.stealSec), ctx.now) });
    case "steal": {
      if (s.stage !== "steal") return err("فرصة الخصم لم تبدأ.");
      const thief = other(team);
      const base = { ...s, stage: "over" as const, revealed: true, timer: pauseTimer(s.timer, ctx.now) };
      if (a.correct) return okS({ ...base, result: thief }, { award: point(thief), log: `بدون كلام: ${ctx.teamName(thief)} خطف ${s.current?.name ?? ""} (+1)` });
      return okS({ ...base, result: null }, { log: `بدون كلام: ما أحد عرف ${s.current?.name ?? ""}` });
    }
    case "reveal":
      if (!s.current) return err("لا يوجد لاعب.");
      return okS({ ...s, revealed: true });
    case "timer": {
      if (s.stage !== "acting" && s.stage !== "steal") return err("لا يوجد وقت شغال.");
      const timer = timerOp(s.timer, a.op, ctx.now);
      return timer ? okS({ ...s, timer }) : err("طلب غير معروف.");
    }
    case "next-turn":
      if (s.stage !== "over") return err("أنهِ الدور أولًا.");
      if (s.turn >= s.total) return okS({ ...s, done: true });
      return okS({ ...s, turn: s.turn + 1, stage: "pick", current: null, revealed: false, result: null, timer: makeTimer(FOOTBALL_DEFAULTS.actingSec) });
  }
  return err("طلب غير معروف.");
}

// ======================= كلمة السر =======================

export function reducePassword(s: PasswordState, a: PasswordAction, ctx: SubCtx): SubResult<PasswordState> {
  const fresh = () => startTimer(makeTimer(FOOTBALL_DEFAULTS.passwordSec), ctx.now);
  switch (a.type) {
    case "load": {
      if (s.stage !== "pick" && s.stage !== "ready") return err("أنهِ الجولة الحالية أولًا.");
      const name = cleanText(a.secret?.name, 100);
      if (!name) return err("اكتب اسم اللاعب.");
      return okS({ ...s, stage: "ready", secret: { id: a.secret.id ?? null, name, image: a.secret.image ? cleanText(a.secret.image, 100) : null }, shown: false });
    }
    case "start":
      if (s.stage !== "ready") return err("اختر اللاعب أولًا.");
      if (!isTeam(a.team)) return err("اختر الفريق.");
      return okS({ ...s, stage: "playing", turnTeam: a.team, turns: 1, timer: fresh() });
    case "next-turn":
      if (s.stage !== "playing") return err("الجولة لم تبدأ.");
      return okS({ ...s, turnTeam: other(s.turnTeam), turns: s.turns + 1, timer: fresh() });
    case "time-up":
      // When the turn's time runs out, the other team's turn starts at once.
      if (s.stage !== "playing" || a.turns !== s.turns || s.timer.startedAt === null || remaining(s.timer, ctx.now) > 0) return err("الوقت ما خلص.");
      return okS({ ...s, turnTeam: other(s.turnTeam), turns: s.turns + 1, timer: fresh() }, { log: `كلمة السر: خلص وقت ${ctx.teamName(s.turnTeam)}، الدور لـ ${ctx.teamName(other(s.turnTeam))}` });
    case "correct":
      if (s.stage !== "playing") return err("الجولة لم تبدأ.");
      return okS({ ...s, stage: "over", result: s.turnTeam, timer: pauseTimer(s.timer, ctx.now) }, { award: point(s.turnTeam), log: `كلمة السر: ${ctx.teamName(s.turnTeam)} عرف ${s.secret?.name ?? ""} (+1)` });
    case "end":
      if (s.stage !== "playing") return err("الجولة لم تبدأ.");
      return okS({ ...s, stage: "over", result: null, timer: pauseTimer(s.timer, ctx.now) }, { log: `كلمة السر: انتهت بدون نقاط (${s.secret?.name ?? ""})` });
    case "show":
      if (!s.secret) return err("لا يوجد لاعب.");
      return okS({ ...s, shown: !!a.shown });
    case "timer": {
      if (s.stage !== "playing") return err("الجولة لم تبدأ.");
      const timer = timerOp(s.timer, a.op, ctx.now);
      return timer ? okS({ ...s, timer }) : err("طلب غير معروف.");
    }
    case "next-round":
      if (s.stage !== "over") return err("أنهِ الجولة أولًا.");
      if (s.round >= s.total) return okS({ ...s, done: true });
      return okS({ ...initPassword(s.total), round: s.round + 1 });
  }
  return err("طلب غير معروف.");
}

// ======================= المزاد =======================

export function reduceAuction(s: AuctionState, a: AuctionAction, ctx: SubCtx): SubResult<AuctionState> {
  switch (a.type) {
    case "load": {
      if (s.stage !== "pick" && s.stage !== "bidding") return err("أنهِ الجولة الحالية أولًا.");
      const text = cleanText(a.question?.text, 1000);
      if (!text) return err("اكتب السؤال.");
      return okS({ ...s, stage: "bidding", question: { id: a.question.id ?? null, text, notes: cleanText(a.question.notes, 1000) }, questionShown: false, winner: null, result: null });
    }
    case "set-winner": {
      // The host can fix the winner or the number until the clock starts.
      if (s.stage !== "bidding" && s.stage !== "won") return err("اختر السؤال أولًا.");
      if (!isTeam(a.team)) return err("اختر الفريق.");
      const bid = Number(a.bid);
      if (!Number.isInteger(bid) || bid < 1 || bid > 99) return err("العدد رقم من 1 إلى 99.");
      return okS({ ...s, stage: "won", winner: { team: a.team, bid } }, { log: `المزاد: ${ctx.teamName(a.team)} فاز بالمزاد على ${bid}` });
    }
    case "show-question":
      if (s.stage !== "won" && s.stage !== "answering" && s.stage !== "over") return err("حدد الفائز بالمزاد أولًا.");
      return okS({ ...s, questionShown: true });
    case "start-answering":
      if (s.stage !== "won") return err("حدد الفائز بالمزاد أولًا.");
      return okS({ ...s, stage: "answering", timer: startTimer(makeTimer(FOOTBALL_DEFAULTS.auctionSec), ctx.now) });
    case "judge": {
      if ((s.stage !== "answering" && s.stage !== "won") || !s.winner) return err("حدد الفائز بالمزاد أولًا.");
      const team = a.made ? s.winner.team : other(s.winner.team);
      const why = a.made ? `حقق ${s.winner.bid}` : `ما حقق ${s.winner.bid}`;
      return okS({ ...s, stage: "over", result: team, questionShown: true, timer: pauseTimer(s.timer, ctx.now) }, { award: point(team), log: `المزاد: ${ctx.teamName(s.winner.team)} ${why}. النقطة لـ${ctx.teamName(team)}` });
    }
    case "timer": {
      if (s.stage !== "answering") return err("الإجابات لم تبدأ.");
      const timer = timerOp(s.timer, a.op, ctx.now);
      return timer ? okS({ ...s, timer }) : err("طلب غير معروف.");
    }
    case "next-round":
      if (s.stage !== "over") return err("أنهِ الجولة أولًا.");
      if (s.round >= s.total) return okS({ ...s, done: true });
      return okS({ ...initAuction(s.total), round: s.round + 1 });
  }
  return err("طلب غير معروف.");
}

// ======================= صوت معلق =======================

export function reduceCommentator(s: CommentatorState, a: CommentatorAction, ctx: SubCtx): SubResult<CommentatorState> {
  const pb = s.playback;
  const position = pb.playing && pb.startedAt !== null ? pb.offset + (ctx.now - pb.startedAt) : pb.offset;
  switch (a.type) {
    case "load": {
      if (s.stage === "ready" && s.result === null && s.clip && pb.playing) return err("أوقف المقطع أولًا.");
      if (s.stage === "over") return err("انتقل للجولة الجاية.");
      const media = cleanText(a.clip?.media, 100);
      const answer = cleanText(a.clip?.answer, 300);
      if (!media) return err("اختر مقطع صوت.");
      if (!answer) return err("اكتب الجواب الصحيح.");
      return okS({ ...s, stage: "ready", clip: { id: a.clip.id ?? null, media, answer, notes: cleanText(a.clip.notes, 1000) }, playback: { playing: false, startedAt: null, offset: 0, seq: pb.seq + 1 }, answerShown: false });
    }
    case "play":
      if (!s.clip) return err("اختر مقطع أولًا.");
      if (pb.playing) return okS(s);
      return okS({ ...s, playback: { ...pb, playing: true, startedAt: ctx.now } });
    case "pause":
      if (!pb.playing) return okS(s);
      return okS({ ...s, playback: { ...pb, playing: false, startedAt: null, offset: position } });
    case "replay":
      if (!s.clip) return err("اختر مقطع أولًا.");
      return okS({ ...s, playback: { playing: true, startedAt: ctx.now, offset: 0, seq: pb.seq + 1 } });
    case "reveal-answer":
      if (!s.clip) return err("لا يوجد مقطع.");
      return okS({ ...s, answerShown: true });
    case "award": {
      if (s.stage !== "ready" || !s.clip) return err("اختر مقطع أولًا.");
      const t = a.team;
      if (t !== null && !isTeam(t)) return err("اختر الفريق.");
      const stopped = { ...pb, playing: false, startedAt: null, offset: position };
      if (t === null) return okS({ ...s, stage: "over", result: null, playback: stopped }, { log: `صوت معلق: ما أحد عرف (${s.clip.answer})` });
      return okS({ ...s, stage: "over", result: t, playback: stopped }, { award: point(t), log: `صوت معلق: ${ctx.teamName(t)} عرف (+1)` });
    }
    case "next-round":
      if (s.stage !== "over") return err("سجّل النتيجة أولًا.");
      if (s.round >= s.total) return okS({ ...s, done: true, playback: { ...pb, playing: false, startedAt: null } });
      return okS({ ...initCommentator(s.total), round: s.round + 1, playback: { playing: false, startedAt: null, offset: 0, seq: pb.seq + 1 } });
  }
  return err("طلب غير معروف.");
}

// ======================= بنك =======================

/** Option A: 3 turns per team. Option B: 2 turns per team. */
export const bankTurns = (mode: BankState["mode"]) => (mode === "A" ? 6 : 4);
export const bankTeam = (turnIndex: number): TeamIndex => (turnIndex % 2 === 0 ? 0 : 1);
/** First correct answer makes it 1, then each correct answer doubles it. */
export const doubled = (balance: number) => (balance === 0 ? 1 : balance * 2);

/** Puts a question in front of the host (and on the TV) and marks a bank question used. */
function withQuestion(s: BankState, q: BankQuestion | undefined): BankState {
  const text = cleanText(q?.text, 1000);
  if (!q || !text) return s;
  const id = q.id ?? null;
  return { ...s, question: { id, text, answer: cleanText(q.answer, 300) }, usedIds: id && !s.usedIds.includes(id) ? [...s.usedIds, id] : s.usedIds };
}

export function reduceBank(s: BankState, a: BankAction, ctx: SubCtx): SubResult<BankState> {
  const team = bankTeam(s.turnIndex);
  const timeUp = s.stage === "running" && remaining(s.timer, ctx.now) <= 0;
  const swap = (p: 0 | 1): 0 | 1 => (p === 0 ? 1 : 0);
  switch (a.type) {
    case "configure": {
      if (s.turnIndex !== 0 || s.stage !== "ready" || s.banks[0] || s.banks[1]) return err("غيّر الإعدادات قبل أول دور.");
      const next = { ...s };
      if (a.mode !== undefined) {
        if (a.mode !== "A" && a.mode !== "B") return err("اختر A أو B.");
        next.mode = a.mode;
      }
      if (a.turnSec !== undefined) {
        if (!Number.isInteger(a.turnSec) || a.turnSec < 10 || a.turnSec > 600) return err("مدة الدور من 10 إلى 600 ثانية.");
        next.turnSec = a.turnSec;
        next.timer = makeTimer(a.turnSec);
      }
      return okS(next);
    }
    case "start-turn":
      if (s.stage !== "ready") return err("الدور بدأ بالفعل.");
      return okS(withQuestion({ ...s, stage: "running", balance: 0, playerIdx: 0, question: null, asked: 0, timer: startTimer(makeTimer(s.turnSec), ctx.now) }, a.next));
    case "ask": {
      if (s.stage !== "running") return err("ابدأ الدور أولًا.");
      if (timeUp) return err("انتهى الوقت.");
      if ((s.asked ?? 0) >= BANK_QUESTIONS) return err(`خلصت الأسئلة الـ${BANK_QUESTIONS}. احفظوا الرصيد أو أنهِ الدور.`);
      if (!cleanText(a.question?.text, 1000)) return err("اكتب السؤال.");
      return okS(withQuestion(s, a.question));
    }
    case "correct":
    case "wrong": {
      if (s.stage !== "running") return err("ابدأ الدور أولًا.");
      if (timeUp) return err("انتهى الوقت.");
      const asked = (s.asked ?? 0) + 1;
      if (asked > BANK_QUESTIONS) return err(`خلصت الأسئلة الـ${BANK_QUESTIONS}.`);
      // After the last question the clock stops: the team can still bank, then the host ends the turn.
      const timer = asked >= BANK_QUESTIONS ? pauseTimer(s.timer, ctx.now) : s.timer;
      const after: BankState = { ...s, balance: a.type === "correct" ? doubled(s.balance) : 0, playerIdx: swap(s.playerIdx), question: null, asked, timer };
      return okS(asked < BANK_QUESTIONS ? withQuestion(after, a.next) : after);
    }
    case "bank": {
      if (s.stage !== "running") return err("ابدأ الدور أولًا.");
      if (timeUp) return err("انتهى الوقت. الرصيد اللي ما انحفظ راح.");
      if (s.balance === 0) return err("ما فيه رصيد تحفظه.");
      const banks: [number, number] = [...s.banks];
      banks[team] += s.balance;
      return okS({ ...s, banks, balance: 0 });
    }
    case "end-turn": {
      if (s.stage !== "running") return err("الدور لم يبدأ.");
      const ended = { ...s, stage: "over" as const, balance: 0, question: null, timer: pauseTimer(s.timer, ctx.now) };
      const last = s.turnIndex + 1 >= bankTurns(s.mode);
      if (!last) return okS(ended, { log: `بنك: انتهى دور ${ctx.teamName(team)} (البنك ${s.banks[team]})` });
      // The internal balances only decide who wins Bank; they are not added to the score.
      const [b0, b1] = s.banks;
      // The higher bank wins 3 points; a tie gives 3 to each team.
      const award: [number, number] = b0 === b1 ? [BANK_POINTS, BANK_POINTS] : b0 > b1 ? [BANK_POINTS, 0] : [0, BANK_POINTS];
      const who = b0 === b1 ? `تعادل، ${BANK_POINTS} لكل فريق` : `فاز ${ctx.teamName(b0 > b1 ? 0 : 1)} (+${BANK_POINTS})`;
      return okS(ended, { award, log: `بنك: ${b0} مقابل ${b1}. ${who}` });
    }
    case "next-turn":
      if (s.stage !== "over") return err("أنهِ الدور أولًا.");
      if (s.turnIndex + 1 >= bankTurns(s.mode)) return okS({ ...s, done: true });
      return okS({ ...s, turnIndex: s.turnIndex + 1, stage: "ready", balance: 0, playerIdx: 0, question: null, asked: 0, timer: makeTimer(s.turnSec) });
  }
  return err("طلب غير معروف.");
}

// ======================= من اللاعب؟ =======================

/** 5 points on the first clue down to 1 on the fifth. */
export const whoPoints = (revealed: number) => Math.max(1, 6 - revealed);

export function reduceWho(s: WhoState, a: WhoAction, ctx: SubCtx): SubResult<WhoState> {
  switch (a.type) {
    case "load": {
      if (s.stage !== "pick" && s.stage !== "ready") return err("أنهِ الجولة الحالية أولًا.");
      const clues = (Array.isArray(a.item?.clues) ? a.item.clues : []).map((c) => cleanText(c, 300)).filter(Boolean);
      const answer = cleanText(a.item?.answer, 100);
      if (clues.length !== 5) return err("اكتب 5 تلميحات.");
      if (!answer) return err("اكتب اسم اللاعب.");
      return okS({ ...s, stage: "ready", item: { id: a.item.id ?? null, clues, answer, notes: cleanText(a.item.notes, 1000) } });
    }
    case "start":
      if (s.stage !== "ready") return err("اختر اللاعب أولًا.");
      return okS({ ...s, stage: "playing", revealed: 1 });
    case "next-clue": {
      if (s.stage !== "playing") return err("الجولة لم تبدأ.");
      if (s.revealed >= 5) return err("كل التلميحات مكشوفة.");
      // A team that guessed wrong waits 50 seconds from this reveal; the other team gets first go.
      const lockUntil: WhoState["lockUntil"] = [
        s.pendingLock[0] ? ctx.now + FOOTBALL_DEFAULTS.whoLockMs : s.lockUntil[0],
        s.pendingLock[1] ? ctx.now + FOOTBALL_DEFAULTS.whoLockMs : s.lockUntil[1],
      ];
      return okS({ ...s, revealed: s.revealed + 1, pendingLock: [false, false], lockUntil });
    }
    case "guess": {
      if (s.stage !== "playing" || !s.item) return err("الجولة لم تبدأ.");
      if (!isTeam(a.team)) return err("اختر الفريق.");
      if (s.pendingLock[a.team]) return err("هذا الفريق جاوب غلط على هذا التلميح.");
      const until = s.lockUntil[a.team];
      if (until !== null && until > ctx.now) return err(`هذا الفريق ممنوع ${Math.ceil((until - ctx.now) / 1000)} ثانية.`);
      if (!a.correct) {
        const pendingLock: WhoState["pendingLock"] = [...s.pendingLock];
        const lockUntil: WhoState["lockUntil"] = [...s.lockUntil];
        pendingLock[a.team] = true;
        // If the other team was banned (or waiting for its ban), a wrong answer here frees it:
        // it can answer now or ask for the next clue.
        const o = other(a.team);
        const freed = pendingLock[o] || (lockUntil[o] !== null && lockUntil[o]! > ctx.now);
        pendingLock[o] = false;
        lockUntil[o] = null;
        const log = `من اللاعب؟ ${ctx.teamName(a.team)} جاوب غلط على التلميح ${s.revealed}${freed ? `، وانفك المنع عن ${ctx.teamName(o)}` : ""}`;
        return okS({ ...s, pendingLock, lockUntil }, { log });
      }
      const points = whoPoints(s.revealed);
      return okS({ ...s, stage: "over", answerShown: true, result: { team: a.team, points } }, { award: point(a.team, points), log: `من اللاعب؟ ${ctx.teamName(a.team)} عرف ${s.item.answer} على التلميح ${s.revealed} (+${points})` });
    }
    case "end":
      if (s.stage !== "playing") return err("الجولة لم تبدأ.");
      return okS({ ...s, stage: "over", result: null }, { log: `من اللاعب؟ انتهت بدون نقاط (${s.item?.answer ?? ""})` });
    case "reveal-answer":
      if (!s.item) return err("لا يوجد لاعب.");
      return okS({ ...s, answerShown: true });
    case "next-round":
      if (s.stage !== "over") return err("أنهِ الجولة أولًا.");
      if (s.round >= s.total) return okS({ ...s, done: true });
      return okS({ ...initWho(s.total), round: s.round + 1 });
  }
  return err("طلب غير معروف.");
}

// ======================= مسيرة لاعب =======================

/** 2 points for knowing the player before the last stage is shown, 1 after. */
export const careerPoints = (revealed: number, stages: number) => (revealed < stages ? 2 : 1);
const MEDIA_ID = /^[a-f0-9]{24}$/;

export function reduceCareer(s: CareerState, a: CareerAction, ctx: SubCtx): SubResult<CareerState> {
  switch (a.type) {
    case "load": {
      if (s.stage !== "pick" && s.stage !== "ready") return err("أنهِ الجولة الحالية أولًا.");
      const rawLogos = Array.isArray(a.item?.logos) ? a.item.logos : [];
      // Keep each logo with its stage while empty stages are dropped.
      const pairs = (Array.isArray(a.item?.stages) ? a.item.stages : [])
        .map((c, i) => ({ stage: cleanText(c, 200), logo: typeof rawLogos[i] === "string" && MEDIA_ID.test(rawLogos[i] as string) ? (rawLogos[i] as string) : null }))
        .filter((p) => p.stage);
      const answer = cleanText(a.item?.answer, 100);
      if (pairs.length < 2 || pairs.length > 15) return err("اكتب من 2 إلى 15 محطة.");
      if (!answer) return err("اكتب اسم اللاعب.");
      return okS({ ...s, stage: "ready", item: { id: a.item.id ?? null, stages: pairs.map((p) => p.stage), logos: pairs.map((p) => p.logo), answer, notes: cleanText(a.item.notes, 1000) } });
    }
    case "start":
      if (s.stage !== "ready") return err("اختر اللاعب أولًا.");
      return okS({ ...s, stage: "playing", revealed: 1 });
    case "next-stage":
      if (s.stage !== "playing" || !s.item) return err("الجولة لم تبدأ.");
      if (s.revealed >= s.item.stages.length) return err("كل المحطات مكشوفة.");
      return okS({ ...s, revealed: s.revealed + 1 });
    case "reveal-all":
      if (s.stage !== "playing" || !s.item) return err("الجولة لم تبدأ.");
      return okS({ ...s, revealed: s.item.stages.length });
    case "award": {
      if (s.stage !== "playing" || !s.item) return err("الجولة لم تبدأ.");
      const t = a.team;
      if (t !== null && !isTeam(t)) return err("اختر الفريق.");
      if (t === null) return okS({ ...s, stage: "over", result: null }, { log: `مسيرة لاعب: ما أحد عرف (${s.item.answer})` });
      const pts = careerPoints(s.revealed, s.item.stages.length);
      const award: [number, number] = t === 0 ? [pts, 0] : [0, pts];
      return okS({ ...s, stage: "over", result: t, points: pts, answerShown: true }, { award, log: `مسيرة لاعب: ${ctx.teamName(t)} عرف ${s.item.answer} (+${pts})` });
    }
    case "reveal-answer":
      if (!s.item) return err("لا يوجد لاعب.");
      return okS({ ...s, answerShown: true });
    case "next-round":
      if (s.stage !== "over") return err("أنهِ الجولة أولًا.");
      if (s.round >= s.total) return okS({ ...s, done: true });
      return okS({ ...initCareer(s.total), round: s.round + 1 });
  }
  return err("طلب غير معروف.");
}

// ======================= the whole game =======================

export type FootballCtx = { now: number; players: Player[]; teams?: [Team, Team]; rng?: () => number };
type Result = { ok: true; state: FootballState } | { ok: false; error: string };
const fail = (error: string): Result => ({ ok: false, error });

export function footballTeamOf(s: FootballState, playerId: string): TeamIndex | null {
  if (s.lineup[0].includes(playerId)) return 0;
  if (s.lineup[1].includes(playerId)) return 1;
  return null;
}

/** Applies one subcategory action to its own state. */
function reduceSub(subs: SubStates, id: SubId, action: unknown, ctx: SubCtx): SubResult<SubStates[SubId]> {
  switch (id) {
    case "habd":
      return reduceHabd(subs.habd, action as HabdAction, ctx);
    case "acting":
      return reduceActing(subs.acting, action as ActingAction, ctx);
    case "password":
      return reducePassword(subs.password, action as PasswordAction, ctx);
    case "auction":
      return reduceAuction(subs.auction, action as AuctionAction, ctx);
    case "commentator":
      return reduceCommentator(subs.commentator, action as CommentatorAction, ctx);
    case "bank":
      return reduceBank(subs.bank, action as BankAction, ctx);
    case "who":
      return reduceWho(subs.who, action as WhoAction, ctx);
    case "career":
      return reduceCareer(subs.career, action as CareerAction, ctx);
  }
}

export function reduceFootball(s: FootballState, a: FootballAction, ctx: FootballCtx): Result {
  const { now } = ctx;
  const teamName = (t: TeamIndex) => ctx.teams?.[t].name ?? `الفريق ${t + 1}`;

  switch (a.type) {
    case "configure": {
      if (s.status !== "setup") return fail("يمكن تغيير الإعدادات قبل بدء اللعبة فقط.");
      const next = { ...s, subs: { ...s.subs } };
      if (a.selected !== undefined) {
        if (!Array.isArray(a.selected) || a.selected.some((x) => !SUB_IDS.includes(x))) return fail("فئة غير معروفة.");
        next.selected = SUB_IDS.filter((x) => a.selected!.includes(x)); // keep the spec's order
      }
      if (a.lineup) {
        const [l0, l1] = a.lineup;
        if (!Array.isArray(l0) || !Array.isArray(l1)) return fail("تشكيلة غير صالحة.");
        for (const [t, list] of [[0, l0], [1, l1]] as const) {
          if (list.length > FOOTBALL_DEFAULTS.playersPerTeam) return fail("لاعبين اثنين لكل فريق.");
          for (const id of list) {
            const p = ctx.players.find((x) => x.id === id);
            if (!p) return fail("لاعب غير معروف.");
            if (p.team !== t) return fail(`${p.name} مو من هذا الفريق.`);
          }
        }
        if (new Set([...l0, ...l1]).size !== l0.length + l1.length) return fail("لاعب مكرر.");
        next.lineup = [[...l0], [...l1]];
      }
      if (a.level !== undefined) {
        if (!LEVELS.includes(a.level)) return fail("مستوى غير معروف.");
        next.level = a.level;
      }
      if (a.totals) {
        for (const [id, n] of Object.entries(a.totals) as [SubId, number][]) {
          if (!SUB_IDS.includes(id) || id === "bank") return fail("فئة غير معروفة.");
          const max = id === "acting" ? 20 : 15;
          if (!Number.isInteger(n) || n < 1 || n > max) return fail(`عدد الجولات من 1 إلى ${max}.`);
          next.subs = { ...next.subs, [id]: { ...next.subs[id], total: n } };
        }
      }
      return { ok: true, state: next };
    }
    case "start":
      if (s.status !== "setup") return fail("اللعبة بدأت بالفعل.");
      if (!s.level) return fail("اختر المستوى.");
      if (!s.selected.length) return fail("اختر فئة واحدة على الأقل.");
      if (s.lineup[0].length !== 2 || s.lineup[1].length !== 2) return fail("كل فريق يحتاج لاعبين اثنين.");
      // Names are drawn during a match, at its level. Any still here were kept by an older reset, maybe from another level.
      return { ok: true, state: { ...s, subs: { ...s.subs, acting: initActing(s.subs.acting.total) }, status: "playing", history: [{ at: now, round: 0, text: "بدأت \u206690+\u2069" }] } };
    case "pause":
      if (s.status !== "playing") return fail("اللعبة ليست قيد اللعب.");
      return { ok: true, state: { ...s, status: "paused" } };
    case "resume":
      if (s.status !== "paused") return fail("اللعبة ليست متوقفة.");
      return { ok: true, state: { ...s, status: "playing" } };
    case "finish":
      if (s.status !== "playing" && s.status !== "paused") return fail("اللعبة ليست قيد اللعب.");
      return { ok: true, state: { ...s, status: "finished", current: null, history: [...s.history, { at: now, round: 0, text: "انتهت \u206690+\u2069" }] } };
    case "open":
      if (s.status !== "playing") return fail("اللعبة ليست قيد اللعب.");
      if (!s.selected.includes(a.sub)) return fail("هذه الفئة غير مختارة.");
      if (s.completed.includes(a.sub)) return fail("هذه الفئة انلعبت.");
      if (s.current && s.current !== a.sub) return fail(`أنهِ ${SUB_NAMES[s.current]} أولًا.`);
      // Opening a round type first shows its rules on the TV.
      return { ok: true, state: { ...s, current: a.sub, briefing: true, history: [...s.history, { at: now, round: 0, text: `بدأت ${SUB_NAMES[a.sub]}` }] } };
    case "rules":
      if (s.status !== "playing" || !s.current) return fail("افتح فقرة أولًا.");
      return { ok: true, state: { ...s, briefing: !!a.show } };
    case "sub": {
      if (s.status !== "playing") return fail(s.status === "paused" ? "اللعبة متوقفة." : "اللعبة ليست قيد اللعب.");
      if (s.current !== a.sub) return fail("افتح هذه الفئة أولًا.");
      // Bank's options (A or B, turn length) are set while its rules show, since the rules quote them.
      const bankSetup = a.sub === "bank" && (a.action as { type?: string }).type === "configure";
      if (s.briefing && !bankSetup) return fail("القوانين على الشاشة. ابدأ الفقرة أولًا.");
      if (!a.action || typeof a.action !== "object") return fail("طلب غير صالح.");
      const res = reduceSub(s.subs, a.sub, a.action, { now, rng: ctx.rng ?? Math.random, teamName });
      if (!res.ok) return res;
      const subs = { ...s.subs, [a.sub]: res.state } as SubStates;
      let next: FootballState = { ...s, subs };
      // Remember which bank item was drawn, so the next random draw picks a new one.
      if ((a.action as { type?: string }).type === "load") {
        const x = a.action as { question?: { id?: unknown }; secret?: { id?: unknown }; clip?: { id?: unknown }; item?: { id?: unknown } };
        const id = (x.question ?? x.secret ?? x.clip ?? x.item)?.id;
        if (typeof id === "string" && !(s.drawn ?? []).includes(id)) next.drawn = [...(s.drawn ?? []), id];
      }
      if (res.award && (res.award[0] || res.award[1])) {
        next.scores = [s.scores[0] + res.award[0], s.scores[1] + res.award[1]];
        next.lastAward = { at: now, award: res.award };
        const had = s.bySub?.[a.sub] ?? [0, 0];
        next.bySub = { ...s.bySub, [a.sub]: [had[0] + res.award[0], had[1] + res.award[1]] };
      }
      if (res.log) next.history = [...next.history, { at: now, round: roundOf(subs, a.sub), text: res.log }];
      if (res.state.done) {
        next = { ...next, current: null, briefing: false, completed: [...s.completed, a.sub], history: [...next.history, { at: now, round: 0, text: `انتهت ${SUB_NAMES[a.sub]}` }] };
      }
      return { ok: true, state: next };
    }
  }
  return fail("طلب غير معروف.");
}

function roundOf(subs: SubStates, id: SubId): number {
  if (id === "acting") return subs.acting.turn;
  if (id === "bank") return subs.bank.turnIndex + 1;
  return (subs[id] as { round: number }).round;
}

/** Actions that only move a clock or the audio: not worth an undo step. */
export function footballUndoable(a: FootballAction): boolean {
  if (a.type !== "sub") return true;
  const t = (a.action as { type: string }).type;
  return !["timer", "play", "pause", "replay"].includes(t);
}

/**
 * The next moment the server must act by itself, if any: when كلمة السر's
 * 30 seconds run out, the turn passes to the other team.
 */
export function footballDeadline(s: FootballState): { at: number; action: FootballAction } | null {
  if (s.status !== "playing" || s.current !== "password" || s.briefing) return null;
  const p = s.subs.password;
  if (p.stage !== "playing" || p.timer.startedAt === null) return null;
  return { at: p.timer.startedAt + p.timer.remainingMs, action: { type: "sub", sub: "password", action: { type: "time-up", turns: p.turns } } };
}
