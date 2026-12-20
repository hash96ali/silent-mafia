import { describe, expect, it } from "vitest";
import { dealLetters, initLetters, lettersPublic, neighbours, reduceLetters, SIZE, winningPath } from "@/challenge/features/letters/logic";
import type { LetterCell, LettersAction, LettersState } from "@/challenge/features/letters/types";
import type { Player } from "@/challenge/shared/types";

const players: Player[] = [
  { id: "a1", name: "علي", team: 0 },
  { id: "b1", name: "فهد", team: 1 },
];
const ctx = { now: 1000, players, rng: () => 0.3 };

function run(s: LettersState, ...actions: LettersAction[]): LettersState {
  for (const a of actions) {
    const r = reduceLetters(s, a, ctx);
    if (!r.ok) throw new Error(`${a.type}: ${r.error}`);
    s = r.state;
  }
  return s;
}
const q = { id: null, text: "عاصمة بلجيكا؟", answer: "بروكسل", notes: "سري" };
const started = (boards = 2) => run(initLetters(), { type: "configure", lineup: [["a1"], ["b1"]], totalBoards: boards, vertical: 0 }, { type: "start" });
/** Plays one cell: pick, load, buzz by `team`, judge. */
const win = (s: LettersState, cell: number, team: 0 | 1) =>
  run(s, { type: "pick", cell }, { type: "load", question: q }, { type: "open-buzzers" }, { type: "buzz", playerId: team === 0 ? "a1" : "b1" }, { type: "judge", correct: true });

describe("حروف board", () => {
  it("deals 25 different letters", () => {
    const cells = dealLetters(Math.random);
    expect(cells).toHaveLength(25);
    expect(new Set(cells.map((c) => c.letter)).size).toBe(25);
  });

  it("neighbours are mutual", () => {
    for (let i = 0; i < SIZE * SIZE; i++) for (const n of neighbours(i)) expect(neighbours(n)).toContain(i);
  });

  it("finds a top-to-bottom chain and a side-to-side chain", () => {
    const cells: LetterCell[] = Array.from({ length: 25 }, () => ({ letter: "ا", owner: null }));
    [2, 7, 12, 17, 22].forEach((i) => (cells[i].owner = 0));
    expect(winningPath(cells, 0, true)).toEqual([2, 7, 12, 17, 22]);
    expect(winningPath(cells, 0, false)).toBeNull();
    [10, 11, 13, 14].forEach((i) => (cells[i].owner = 1));
    expect(winningPath(cells, 1, false)).toBeNull(); // cell 12 belongs to team 0
    cells[12].owner = 1;
    expect(winningPath(cells, 1, false)).toEqual([10, 11, 12, 13, 14]);
  });
});

describe("حروف play", () => {
  it("host picks first, then the team that answers right picks", () => {
    let s = started();
    expect(s.picker).toBeNull();
    s = run(s, { type: "pick", cell: 0 }, { type: "load", question: q }, { type: "open-buzzers" }, { type: "buzz", playerId: "a1" }, { type: "judge", correct: false });
    expect(s.responder).toEqual({ team: 1, playerId: null }); // the chance passes
    s = run(s, { type: "judge", correct: true });
    expect(s.cells[0].owner).toBe(1);
    expect(s.picker).toBe(1);
    s = run(s, { type: "next-cell" });
    expect(reduceLetters(s, { type: "pick", cell: 0 }, ctx).ok).toBe(false); // taken
  });

  it("both wrong leaves the cell empty", () => {
    let s = run(started(), { type: "pick", cell: 3 }, { type: "load", question: q }, { type: "open-buzzers" }, { type: "buzz", playerId: "b1" }, { type: "judge", correct: false }, { type: "judge", correct: false });
    expect(s.stage).toBe("cell-done");
    expect(s.cells[3].owner).toBeNull();
    s = run(s, { type: "next-cell" });
    expect(s.stage).toBe("pick");
  });

  it("linking the edges wins the board (1 point), then a new board, then the end", () => {
    let s = started(2);
    for (const i of [2, 7, 12, 17]) s = run(win(s, i, 0), { type: "next-cell" });
    s = win(s, 22, 0);
    expect(s.stage).toBe("board-done");
    expect(s.scores).toEqual([1, 0]);
    expect(s.path).toEqual([2, 7, 12, 17, 22]);
    s = run(s, { type: "next-board" });
    expect(s.board).toBe(2);
    expect(s.picker).toBeNull();
    expect(s.cells.every((c) => c.owner === null)).toBe(true);
    for (const i of [10, 11, 12, 13]) s = run(win(s, i, 1), { type: "next-cell" });
    s = run(win(s, 14, 1), { type: "next-board" });
    expect(s.status).toBe("finished");
    expect(s.scores).toEqual([1, 1]);
  });

  it("keeps the question, answer and notes off the TV until shown", () => {
    let s = run(started(), { type: "pick", cell: 0 }, { type: "load", question: q });
    let tv = JSON.stringify(lettersPublic(s, players));
    expect(tv).not.toContain("بلجيكا");
    expect(tv).not.toContain("بروكسل");
    s = run(s, { type: "open-buzzers" });
    tv = JSON.stringify(lettersPublic(s, players));
    expect(tv).toContain("بلجيكا");
    expect(tv).not.toContain("بروكسل");
    expect(tv).not.toContain("سري");
  });
});
