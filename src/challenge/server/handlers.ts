import { timingSafeEqual } from "node:crypto";
import type { Namespace, Server, Socket } from "socket.io";
import type { Ack, ChallengeSession, ClientToServer, ServerToClient, Question, SessionAction } from "../shared/types";
import { toHostUpdate } from "../shared/hostUpdate";
import { buzz, buzzView, createSession, hostView, newCode, publicView, reduceSession, sessionDeadline } from "./session";
import type { Store } from "./store";
import { hasPass } from "../../server/siteGate";

type Data = { code?: string; role?: "host" | "display" | "buzz"; playerId?: string; /** The bank as this host last got it. */ bank?: Question[] };
type NS = Namespace<ClientToServer, ServerToClient, Record<string, never>, Data>;
type Sock = Socket<ClientToServer, ServerToClient, Record<string, never>, Data>;

/** Clients may omit or spoof the ack argument, so never call it blindly. */
function safe<T>(ack: unknown): Ack<T> {
  return typeof ack === "function" ? (ack as Ack<T>) : () => {};
}

function sameToken(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

const room = (role: "host" | "display" | "buzz", code: string) => `${role}:${code}`;

/**
 * Challenge games run on their own Socket.io namespace. Three kinds of
 * client: the host (full state, all controls), the display (public view
 * only, no controls) and player buzzers (their own button only).
 */
export function registerChallengeHandlers(io: Server, store: Store, opts: { hostPassword?: string } = {}): NS {
  // Online, only someone with the password can start a session (and so edit the question bank).
  const hostPassword = opts.hostPassword?.trim() || null;
  // A browser that already entered the same password at the site's door needn't type it again.
  const passedGate = (sock: Sock) => hostPassword !== null && hasPass(sock.handshake.headers.cookie, hostPassword);
  const ns = io.of("/challenge") as unknown as NS;

  /** One pending server action per session, such as passing the turn when time runs out. */
  const deadlines = new Map<string, ReturnType<typeof setTimeout>>();
  function schedule(s: ChallengeSession): void {
    clearTimeout(deadlines.get(s.code));
    deadlines.delete(s.code);
    const d = sessionDeadline(s);
    if (!d) return;
    const t = setTimeout(() => {
      deadlines.delete(s.code);
      const cur = store.get(s.code);
      if (!cur) return;
      const res = reduceSession(cur, d.action, Date.now());
      if (!res.ok) return;
      store.put(res.session);
      void broadcast(res.session);
    }, Math.max(0, d.at - Date.now()) + 50);
    t.unref?.();
    deadlines.set(s.code, t);
  }

  /** Sends a host its view, with only the bank changes it hasn't got yet. */
  function sendHost(sock: Sock, s: ChallengeSession, now: number): void {
    const content = store.content();
    sock.emit("host:state", toHostUpdate(hostView(s, content, now), sock.data.bank ?? null));
    sock.data.bank = content;
  }

  async function broadcast(s: ChallengeSession): Promise<void> {
    schedule(s);
    const now = Date.now();
    for (const id of ns.adapter.rooms.get(room("host", s.code)) ?? []) {
      const sock = ns.sockets.get(id);
      if (sock) sendHost(sock, s, now);
    }
    ns.to(room("display", s.code)).emit("display:state", publicView(s, now));
    for (const sock of await ns.in(room("buzz", s.code)).fetchSockets()) {
      const p = s.players.find((x) => x.id === sock.data.playerId);
      if (p) sock.emit("buzz:state", buzzView(s, p, now));
      else sock.emit("session:gone");
    }
  }

  /** Content is shared by every session, so every host sees changes. */
  function broadcastContent(): void {
    const now = Date.now();
    for (const [, sock] of ns.sockets) {
      if (sock.data.role !== "host" || !sock.data.code) continue;
      const s = store.get(sock.data.code);
      if (s) sendHost(sock, s, now);
    }
  }

  function hostSession(sock: Sock): ChallengeSession | null {
    if (sock.data.role !== "host" || !sock.data.code) return null;
    return store.get(sock.data.code) ?? null;
  }

  ns.on("connection", (sock: Sock) => {
    sock.on("host:info", (ackRaw) => {
      safe<{ passwordRequired: boolean }>(ackRaw)({ ok: true, data: { passwordRequired: hostPassword !== null && !passedGate(sock) } });
    });

    sock.on("host:create", (p, ackRaw) => {
      const ack = safe<{ code: string; token: string }>(ackRaw);
      if (hostPassword !== null && !passedGate(sock) && (typeof p?.password !== "string" || !sameToken(p.password, hostPassword))) {
        return ack({ ok: false, error: "كلمة السر غير صحيحة." });
      }
      const s = createSession(newCode((c) => store.has(c)), Date.now());
      store.put(s);
      ack({ ok: true, data: { code: s.code, token: s.hostToken } });
    });

    sock.on("host:join", (p, ackRaw) => {
      const ack = safe(ackRaw);
      const s = typeof p?.code === "string" ? store.get(p.code) : undefined;
      if (!s || typeof p.token !== "string" || !sameToken(p.token, s.hostToken)) return ack({ ok: false, error: "الجلسة غير موجودة." });
      sock.data = { code: s.code, role: "host" };
      sock.join(room("host", s.code));
      schedule(s); // after a restart, pick up a timer that was running
      ack({ ok: true, data: undefined });
      sendHost(sock, s, Date.now());
    });

    sock.on("host:act", (action: SessionAction, ackRaw) => {
      const ack = safe(ackRaw);
      const s = hostSession(sock);
      if (!s) return ack({ ok: false, error: "الجلسة غير موجودة." });
      if (!action || typeof action !== "object") return ack({ ok: false, error: "طلب غير صالح." });
      const res = reduceSession(s, action, Date.now());
      if (!res.ok) return ack(res);
      store.put(res.session);
      ack({ ok: true, data: undefined });
      void broadcast(res.session);
    });

    sock.on("content:save", (q, ackRaw) => {
      const ack = safe<{ id: string }>(ackRaw);
      if (!hostSession(sock)) return ack({ ok: false, error: "الجلسة غير موجودة." });
      const res = store.saveQuestion(q ?? {});
      if (!res.ok) return ack(res);
      ack({ ok: true, data: { id: res.id } });
      broadcastContent();
    });

    sock.on("content:delete", (id, ackRaw) => {
      const ack = safe(ackRaw);
      if (!hostSession(sock)) return ack({ ok: false, error: "الجلسة غير موجودة." });
      if (typeof id !== "string" || !store.deleteQuestion(id)) return ack({ ok: false, error: "السؤال غير موجود." });
      ack({ ok: true, data: undefined });
      broadcastContent();
    });

    // The display only ever joins. It has no way to change anything.
    sock.on("display:join", (p, ackRaw) => {
      const ack = safe(ackRaw);
      const s = typeof p?.code === "string" ? store.get(p.code) : undefined;
      if (!s) return ack({ ok: false, error: "لا توجد جلسة بهذا الرمز." });
      sock.data = { code: s.code, role: "display" };
      sock.join(room("display", s.code));
      ack({ ok: true, data: undefined });
      sock.emit("display:state", publicView(s, Date.now()));
    });

    sock.on("buzz:roster", (p, ackRaw) => {
      const ack = safe<{ code: string; teams: ChallengeSession["teams"]; players: ChallengeSession["players"] }>(ackRaw);
      const s = typeof p?.code === "string" ? store.get(p.code) : undefined;
      if (!s) return ack({ ok: false, error: "لا توجد جلسة بهذا الرمز." });
      ack({ ok: true, data: { code: s.code, teams: s.teams, players: s.players } });
    });

    sock.on("buzz:join", (p, ackRaw) => {
      const ack = safe(ackRaw);
      const s = typeof p?.code === "string" ? store.get(p.code) : undefined;
      if (!s) return ack({ ok: false, error: "لا توجد جلسة بهذا الرمز." });
      const player = s.players.find((x) => x.id === p.playerId);
      if (!player) return ack({ ok: false, error: "اللاعب غير موجود." });
      sock.data = { code: s.code, role: "buzz", playerId: player.id };
      sock.join(room("buzz", s.code));
      ack({ ok: true, data: undefined });
      sock.emit("buzz:state", buzzView(s, player, Date.now()));
    });

    sock.on("buzz:press", (ackRaw) => {
      const ack = safe(ackRaw);
      const { role, code, playerId } = sock.data;
      const s = role === "buzz" && code ? store.get(code) : undefined;
      if (!s || !playerId) return ack({ ok: false, error: "انضم أولًا." });
      // Node handles one event at a time, so the first press to arrive wins.
      const res = buzz(s, playerId, Date.now());
      if (!res.ok) return ack(res);
      store.put(res.session);
      ack({ ok: true, data: undefined });
      void broadcast(res.session);
    });
  });

  return ns;
}
