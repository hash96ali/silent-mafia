"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { io, type Socket } from "socket.io-client";
import { applyHostUpdate } from "../shared/hostUpdate";
import type { BuzzView, ClientToServer, HostUpdate, HostView, PublicView, ServerToClient, SessionAction } from "../shared/types";

type ChallengeSocket = Socket<ServerToClient, ClientToServer>;
export type CallResult<T = undefined> = { ok: true; data: T } | { ok: false; error: string };

let socket: ChallengeSocket | null = null;

/** One connection per tab to the challenge namespace on the same server. */
export function getSocket(): ChallengeSocket {
  socket ??= io("/challenge", { autoConnect: false, transports: ["websocket", "polling"] });
  if (!socket.connected) socket.connect();
  return socket;
}

export async function call<T = undefined>(event: keyof ClientToServer, ...args: unknown[]): Promise<CallResult<T>> {
  try {
    const s = getSocket() as unknown as { timeout(ms: number): { emitWithAck(e: string, ...a: unknown[]): Promise<CallResult<T>> } };
    return await s.timeout(8000).emitWithAck(event, ...args);
  } catch {
    return { ok: false, error: "مشكلة في الاتصال. حاول مرة أخرى." };
  }
}

// ---- Host credentials, kept so a refresh resumes the same session ----

const HOST_KEY = "challenge-host";
export type HostCreds = { code: string; token: string };
export function loadHost(): HostCreds | null {
  try {
    return JSON.parse(localStorage.getItem(HOST_KEY) ?? "null");
  } catch {
    return null;
  }
}
export const saveHost = (c: HostCreds) => localStorage.setItem(HOST_KEY, JSON.stringify(c));
export const clearHost = () => localStorage.removeItem(HOST_KEY);

/** Uploads an image or audio clip for the current host session; returns its media id. */
export async function uploadMedia(file: File): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  const creds = loadHost();
  if (!creds) return { ok: false, error: "الجلسة غير موجودة." };
  if (file.size > 8 * 1024 * 1024) return { ok: false, error: "الملف أكبر من 8 ميغا." };
  try {
    const res = await fetch("/challenge-media", {
      method: "POST",
      headers: { "content-type": file.type || "application/octet-stream", "x-challenge-code": creds.code, "x-challenge-token": creds.token },
      body: file,
    });
    const body = (await res.json()) as { id?: string; error?: string };
    return res.ok && body.id ? { ok: true, id: body.id } : { ok: false, error: body.error ?? "تعذر رفع الملف." };
  } catch {
    return { ok: false, error: "تعذر رفع الملف." };
  }
}

export type LogoHit = { name: string; country: string; badge: string };

/** Search club logos (TheSportsDB, through our server). */
export async function searchLogos(q: string): Promise<{ ok: true; hits: LogoHit[] } | { ok: false; error: string }> {
  const creds = loadHost();
  if (!creds) return { ok: false, error: "الجلسة غير موجودة." };
  try {
    const res = await fetch(`/challenge-media/logos?q=${encodeURIComponent(q)}`, { headers: { "x-challenge-code": creds.code, "x-challenge-token": creds.token } });
    const body = (await res.json()) as { hits?: LogoHit[]; error?: string };
    return res.ok && body.hits ? { ok: true, hits: body.hits } : { ok: false, error: body.error ?? "تعذر البحث." };
  } catch {
    return { ok: false, error: "تعذر البحث." };
  }
}

/** Save a chosen badge as our own media; returns its media id. */
export async function saveLogo(url: string): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  const creds = loadHost();
  if (!creds) return { ok: false, error: "الجلسة غير موجودة." };
  try {
    const res = await fetch("/challenge-media/logo", { method: "POST", headers: { "content-type": "application/json", "x-challenge-code": creds.code, "x-challenge-token": creds.token }, body: JSON.stringify({ url }) });
    const body = (await res.json()) as { id?: string; error?: string };
    return res.ok && body.id ? { ok: true, id: body.id } : { ok: false, error: body.error ?? "تعذر حفظ الشعار." };
  } catch {
    return { ok: false, error: "تعذر حفظ الشعار." };
  }
}

const buzzKey = (code: string) => `challenge-buzz-${code}`;
export const loadBuzzPlayer = (code: string) => (typeof localStorage === "undefined" ? null : localStorage.getItem(buzzKey(code)));
export const saveBuzzPlayer = (code: string, id: string) => localStorage.setItem(buzzKey(code), id);
export const clearBuzzPlayer = (code: string) => localStorage.removeItem(buzzKey(code));

/** Server clock minus ours, so every screen shows the same countdown. */
function useClockOffset() {
  const offset = useRef(0);
  const sync = useCallback((serverNow: number) => {
    offset.current = serverNow - Date.now();
  }, []);
  return { offset, sync };
}

export type Conn = "connecting" | "live" | "offline" | "gone";

const replace = <V,>(_prev: V | null, v: V): V | null => v;

/** Joins and rejoins (after every reconnect) with `join`, and keeps the latest state. `merge` must be a stable, pure function. */
function useLive<V extends { serverNow: number }, U extends { serverNow: number } = V>(
  event: "host:state" | "display:state" | "buzz:state",
  join: (() => Promise<CallResult>) | null,
  merge: (prev: V | null, update: U) => V | null,
) {
  const [view, setView] = useState<V | null>(null);
  const [conn, setConn] = useState<Conn>("connecting");
  const { offset, sync } = useClockOffset();

  useEffect(() => {
    if (!join) return;
    const s = getSocket();
    const onState = (u: U) => {
      sync(u.serverNow);
      setView((prev) => merge(prev, u));
    };
    const rejoin = async () => {
      const res = await join();
      setConn(res.ok ? "live" : "gone");
    };
    const onDown = () => setConn("offline");
    const onGone = () => setConn("gone");
    s.on(event, onState as never);
    s.on("connect", rejoin);
    s.on("disconnect", onDown);
    s.on("session:gone", onGone);
    if (s.connected) void rejoin();
    return () => {
      s.off(event, onState as never);
      s.off("connect", rejoin);
      s.off("disconnect", onDown);
      s.off("session:gone", onGone);
    };
  }, [event, join, sync, merge]);

  return { view, conn, offset };
}

export function useHost(creds: HostCreds | null) {
  const join = useCallback(() => call("host:join", creds), [creds]);
  const live = useLive<HostView, HostUpdate>("host:state", creds ? join : null, applyHostUpdate);
  const act = useCallback((a: SessionAction) => call("host:act", a), []);
  return { ...live, act };
}

export function useDisplay(code: string) {
  const join = useCallback(() => call("display:join", { code }), [code]);
  return useLive<PublicView>("display:state", join, replace);
}

export function useBuzz(code: string, playerId: string | null) {
  const join = useCallback(() => call("buzz:join", { code, playerId }), [code, playerId]);
  return useLive<BuzzView>("buzz:state", playerId ? join : null, replace);
}

/** Re-renders a few times a second while a countdown runs. */
export function useNow(active: boolean, offsetMs: number, everyMs = 200) {
  const [now, setNow] = useState(() => Date.now() + offsetMs);
  useEffect(() => {
    setNow(Date.now() + offsetMs);
    if (!active) return;
    const id = setInterval(() => setNow(Date.now() + offsetMs), everyMs);
    return () => clearInterval(id);
  }, [active, offsetMs, everyMs]);
  return now;
}
