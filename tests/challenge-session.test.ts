import { createServer } from "node:http";
import type { SinJeemPublic } from "../src/challenge/features/sin-jeem/types";
import type { AddressInfo } from "node:net";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { Server } from "socket.io";
import { io as connect, type Socket } from "socket.io-client";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { registerChallengeHandlers } from "@/challenge/server/handlers";
import { buzz, buzzView, createSession, hostView, publicView, reduceSession } from "@/challenge/server/session";
import { filePersistence, noPersistence } from "@/challenge/server/persistence";
import { openStore } from "@/challenge/server/store";
import { applyHostUpdate } from "@/challenge/shared/hostUpdate";
import type { BuzzView, ChallengeSession, HostUpdate, HostView, PublicView, SessionAction } from "@/challenge/shared/types";

function apply(s: ChallengeSession, ...actions: SessionAction[]): ChallengeSession {
  for (const a of actions) {
    const r = reduceSession(s, a, 5000);
    if (!r.ok) throw new Error(`${a.type}: ${r.error}`);
    s = r.session;
  }
  return s;
}

function withTeams(): ChallengeSession {
  let s = createSession("ABCD", 0);
  s = apply(s, { type: "player:add", team: 0, name: "علي" }, { type: "player:add", team: 1, name: "فهد" });
  const [a, b] = s.players;
  return apply(s, { type: "game", game: "sinJeem", action: { type: "configure", lineup: [[a.id], [b.id]] } });
}

describe("challenge session", () => {
  it("manages teams and players", () => {
    let s = apply(createSession("ABCD", 0), { type: "team:rename", team: 0, name: "  الصقور " }, { type: "player:add", team: 1, name: "سالم" });
    expect(s.teams[0].name).toBe("الصقور");
    const id = s.players[0].id;
    s = apply(s, { type: "player:rename", playerId: id, name: "سالم ٢" }, { type: "player:move", playerId: id, team: 0 });
    expect(s.players[0]).toMatchObject({ name: "سالم ٢", team: 0 });
    s = apply(s, { type: "player:remove", playerId: id });
    expect(s.players).toHaveLength(0);
  });

  it("undo restores the previous game state, including the score", () => {
    let s = withTeams();
    const [a] = s.players;
    s = apply(
      s,
      { type: "game", game: "sinJeem", action: { type: "start" } },
      { type: "game", game: "sinJeem", action: { type: "load", question: { id: null, text: "س", answer: "ج", notes: "" } } },
      { type: "game", game: "sinJeem", action: { type: "open-buzzers" } },
      { type: "game", game: "sinJeem", action: { type: "buzz", playerId: a.id } },
      { type: "game", game: "sinJeem", action: { type: "judge", correct: true } },
    );
    expect(s.games.sinJeem.scores).toEqual([1, 0]);
    s = apply(s, { type: "game:undo", game: "sinJeem" });
    expect(s.games.sinJeem.scores).toEqual([0, 0]);
    expect(s.games.sinJeem.stage).toBe("answering");
  });

  it("can't remove a player who is in a running game", () => {
    let s = withTeams();
    s = apply(s, { type: "game", game: "sinJeem", action: { type: "start" } });
    expect(reduceSession(s, { type: "player:remove", playerId: s.players[0].id }, 1).ok).toBe(false);
  });

  it("plays حروف through the session: buzz routing, phones, TV privacy, undo and reset", () => {
    let s = withTeams();
    const [a, b] = s.players;
    s = apply(
      s,
      { type: "game", game: "letters", action: { type: "configure", lineup: [[a.id], [b.id]], vertical: 1, totalBoards: 2 } },
      { type: "game", game: "letters", action: { type: "start" } },
      { type: "game", game: "letters", action: { type: "rules", show: false } },
      { type: "display:show", game: "letters" },
    );
    expect(s.games.letters.cells).toHaveLength(25);
    expect(new Set(s.games.letters.cells.map((c) => c.letter)).size).toBe(25);
    s = apply(
      s,
      { type: "game", game: "letters", action: { type: "pick", cell: 12 } },
      { type: "game", game: "letters", action: { type: "load", question: { id: null, text: "سؤال سري", answer: "جواب سري", notes: "" } } },
    );
    // The TV doesn't see the question before it is shown.
    expect(JSON.stringify(publicView(s, 0))).not.toContain("سؤال سري");
    s = apply(s, { type: "game", game: "letters", action: { type: "open-buzzers" } });
    const tv = publicView(s, 0);
    expect(tv.game?.id).toBe("letters");
    expect(JSON.stringify(tv)).not.toContain("سؤال سري"); // حروف never shows the question on the TV
    expect(JSON.stringify(tv)).not.toContain("جواب سري");
    expect(buzzView(s, a, 0).state).toBe("open");

    const r = buzz(s, b.id, 0);
    if (!r.ok) throw new Error(r.error);
    s = r.session;
    expect(s.games.letters.responder).toEqual({ team: 1, playerId: b.id });
    expect(buzzView(s, b, 0).state).toBe("mine");
    expect(buzzView(s, a, 0).state).toBe("other");
    // A player in a running game can't be removed.
    expect(reduceSession(s, { type: "player:remove", playerId: a.id }, 1).ok).toBe(false);

    s = apply(s, { type: "game", game: "letters", action: { type: "judge", correct: true } });
    expect(s.games.letters.cells[12].owner).toBe(1);
    expect(s.games.letters.picker).toBe(1);
    expect(hostView(s, [], 0).undoCount.letters).toBeGreaterThan(0);

    // Timer clicks are not undo steps.
    const steps = s.undo.letters.length;
    s = apply(s, { type: "game", game: "letters", action: { type: "timer", op: "start" } });
    expect(s.undo.letters.length).toBe(steps);

    s = apply(s, { type: "game:undo", game: "letters" });
    expect(s.games.letters.cells[12].owner).toBe(null);
    expect(s.games.letters.stage).toBe("answering");

    s = apply(s, { type: "game:reset", game: "letters" });
    expect(s.games.letters.status).toBe("setup");
    expect(s.games.letters.vertical).toBe(1);
    expect(s.undo.letters).toHaveLength(0);
    // Other games are untouched.
    expect(s.games.sinJeem.lineup[0]).toEqual([a.id]);
  });

  it("buzzes nothing when حروف isn't on the TV", () => {
    let s = withTeams();
    const [a, b] = s.players;
    s = apply(
      s,
      { type: "game", game: "letters", action: { type: "configure", lineup: [[a.id], [b.id]] } },
      { type: "game", game: "letters", action: { type: "start" } },
      { type: "game", game: "letters", action: { type: "rules", show: false } },
      { type: "game", game: "letters", action: { type: "pick", cell: 0 } },
      { type: "game", game: "letters", action: { type: "load", question: { id: null, text: "س", answer: "ج", notes: "" } } },
      { type: "game", game: "letters", action: { type: "open-buzzers" } },
    );
    expect(buzz(s, a.id, 0).ok).toBe(false);
  });

  it("the public view never carries the host token", () => {
    const s = withTeams();
    expect(JSON.stringify(publicView(s, 0))).not.toContain(s.hostToken);
  });
});

describe("host, display and buzzers over sockets", () => {
  let io: Server;
  let url: string;
  let dir: string;
  const sockets: Socket[] = [];

  beforeAll(async () => {
    dir = mkdtempSync(path.join(tmpdir(), "challenge-"));
    const http = createServer();
    io = new Server(http);
    registerChallengeHandlers(io, await openStore(filePersistence(dir)));
    await new Promise<void>((r) => http.listen(0, r));
    url = `http://localhost:${(http.address() as AddressInfo).port}/challenge`;
  });
  afterAll(() => {
    sockets.forEach((s) => s.close());
    io.close();
    rmSync(dir, { recursive: true, force: true });
  });

  const open = () => {
    const s = connect(url, { transports: ["websocket"], forceNew: true });
    sockets.push(s);
    return s;
  };
  type Res<T> = { ok: true; data: T } | { ok: false; error: string };
  const call = <T = undefined>(s: Socket, ev: string, ...args: unknown[]) => s.timeout(2000).emitWithAck(ev, ...args) as Promise<Res<T>>;
  const next = <T>(s: Socket, ev: string, until: (v: T) => boolean = () => true) =>
    new Promise<T>((resolve) => {
      const h = (v: T) => {
        if (until(v)) {
          s.off(ev, h);
          resolve(v);
        }
      };
      s.on(ev, h);
    });

  it("syncs a Sin Jeem round across host, TV and phones, keeping the answer private", async () => {
    const host = open();
    const created = await call<{ code: string; token: string }>(host, "host:create", {});
    if (!created.ok) throw new Error(created.error);
    const { code, token } = created.data;
    expect((await call(host, "host:join", { code, token: "wrong" })).ok).toBe(false);
    expect((await call(host, "host:join", { code, token })).ok).toBe(true);

    const act = (a: SessionAction) => call(host, "host:act", a);
    await act({ type: "player:add", team: 0, name: "علي" });
    let hv = next<HostView>(host, "host:state", (v) => v.players.length === 2);
    await act({ type: "player:add", team: 1, name: "فهد" });
    const [ali, fahad] = (await hv).players;

    // The TV joins with only the code, and can't send host actions.
    const tv = open();
    expect((await call(tv, "display:join", { code })).ok).toBe(true);
    expect((await call(tv, "host:act", { type: "team:rename", team: 0, name: "x" })).ok).toBe(false);

    const phoneA = open();
    const phoneB = open();
    expect((await call(phoneA, "buzz:join", { code, playerId: ali.id })).ok).toBe(true);
    expect((await call(phoneB, "buzz:join", { code, playerId: fahad.id })).ok).toBe(true);

    await act({ type: "display:show", game: "sinJeem" });
    await act({ type: "game", game: "sinJeem", action: { type: "configure", lineup: [[ali.id], [fahad.id]] } });
    await act({ type: "game", game: "sinJeem", action: { type: "start" } });
    await act({ type: "game", game: "sinJeem", action: { type: "load", question: { id: null, text: "عاصمة اليابان؟", answer: "طوكيو", notes: "" } } });

    const tvOpen = next<PublicView>(tv, "display:state", (v) => (v.game?.state as SinJeemPublic | undefined)?.stage === "buzzing");
    const phoneOpen = next<BuzzView>(phoneB, "buzz:state", (v) => v.state === "open");
    await act({ type: "game", game: "sinJeem", action: { type: "open-buzzers" } });
    const shown = await tvOpen;
    expect((shown.game?.state as SinJeemPublic).question).toBe("عاصمة اليابان؟");
    expect(JSON.stringify(shown)).not.toContain("طوكيو");
    await phoneOpen;

    // Fahad presses first; Ali's later press is refused.
    const mine = next<BuzzView>(phoneB, "buzz:state", (v) => v.state === "mine");
    expect((await call(phoneB, "buzz:press")).ok).toBe(true);
    expect((await call(phoneA, "buzz:press")).ok).toBe(false);
    await mine;

    const scored = next<PublicView>(tv, "display:state", (v) => v.game?.state.scores[1] === 1);
    await act({ type: "game", game: "sinJeem", action: { type: "judge", correct: true } });
    const after = await scored;
    expect((after.game?.state as SinJeemPublic).answer).toBe("طوكيو");

    // A reconnecting TV gets the current state straight away.
    const tv2 = open();
    const first = next<PublicView>(tv2, "display:state");
    await call(tv2, "display:join", { code });
    expect((await first).game?.state.scores).toEqual([0, 1]);
  });

  it("sends the host the whole bank once, then only the questions that changed", async () => {
    const host = open();
    const created = await call<{ code: string; token: string }>(host, "host:create", {});
    if (!created.ok) throw new Error(created.error);
    const updates: HostUpdate[] = [];
    let view: HostView | null = null;
    host.on("host:state", (u: HostUpdate) => {
      updates.push(u);
      view = applyHostUpdate(view, u);
    });
    // An update is sent before the next call's answer, so after this everything earlier has arrived.
    const settle = () => call(host, "host:info");
    const content = () => (view as HostView | null)!.content;
    const draft = { game: "sinJeem", sub: null, hint: "", notes: "" };

    await call(host, "host:join", created.data);
    await settle();
    expect(updates[0].content).toBeDefined();
    const start = content().length;

    const a = await call<{ id: string }>(host, "content:save", { ...draft, text: "سؤال أول", answer: "أ" });
    const b = await call<{ id: string }>(host, "content:save", { ...draft, text: "سؤال ثاني", answer: "ب" });
    if (!a.ok || !b.ok) throw new Error("save failed");
    await settle();
    expect(content().slice(start).map((q) => q.text)).toEqual(["سؤال أول", "سؤال ثاني"]);

    // A plain action carries no questions at all.
    await call(host, "host:act", { type: "display:show", game: "sinJeem" });
    await settle();
    expect(updates.at(-1)!.activeGame).toBe("sinJeem");
    expect(updates.at(-1)).not.toHaveProperty("content");
    expect(updates.at(-1)).not.toHaveProperty("bank");

    // An edit sends only that question, and keeps its place.
    await call(host, "content:save", { ...draft, id: a.data.id, text: "سؤال أول معدّل", answer: "أ" });
    await settle();
    expect(updates.at(-1)!.bank?.set.map((q) => q.id)).toEqual([a.data.id]);
    expect(content().slice(start).map((q) => q.text)).toEqual(["سؤال أول معدّل", "سؤال ثاني"]);

    await call(host, "content:delete", a.data.id);
    await settle();
    expect(updates.at(-1)!.bank).toEqual({ set: [], removed: [a.data.id] });

    // A second host screen, or a reconnect, starts from the whole bank and matches.
    const host2 = open();
    const first = next<HostUpdate>(host2, "host:state");
    await call(host2, "host:join", created.data);
    expect((await first).content).toEqual(content());
    await call(host2, "content:delete", b.data.id);
  });

  it("asks for the host password when one is set", async () => {
    const http = createServer();
    const io2 = new Server(http);
    registerChallengeHandlers(io2, await openStore(noPersistence), { hostPassword: "سر123" });
    await new Promise<void>((r) => http.listen(0, r));
    const s = connect(`http://localhost:${(http.address() as AddressInfo).port}/challenge`, { transports: ["websocket"], forceNew: true });
    sockets.push(s);
    expect(await call(s, "host:info")).toEqual({ ok: true, data: { passwordRequired: true } });
    expect((await call(s, "host:create", {})).ok).toBe(false);
    expect((await call(s, "host:create", { password: "خطأ" })).ok).toBe(false);
    expect((await call(s, "host:create", { password: "سر123" })).ok).toBe(true);
    io2.close();
  });

  it("keeps sessions after a server restart", async () => {
    const store = await openStore(filePersistence(dir));
    const s = createSession("WXYZ", Date.now());
    store.put(s);
    await store.flush();
    expect((await openStore(filePersistence(dir))).get("WXYZ")?.hostToken).toBe(s.hostToken);
  });

  it("gives sessions saved before حروف existed a fresh حروف", async () => {
    const store = await openStore(filePersistence(dir));
    const s = createSession("OLDS", Date.now()) as unknown as { games: Record<string, unknown>; undo: Record<string, unknown> };
    delete s.games.letters;
    delete s.undo.letters;
    store.put(s as unknown as ChallengeSession);
    await store.flush();
    const back = (await openStore(filePersistence(dir))).get("OLDS");
    expect(back?.games.letters.status).toBe("setup");
    expect(back?.undo.letters).toEqual([]);
  });
});
