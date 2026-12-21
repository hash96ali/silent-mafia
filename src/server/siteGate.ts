import { createHmac, timingSafeEqual } from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";

/**
 * A password on the whole site. Until the right password is entered, every
 * page shows a password form instead. The players' buzzers (/buzz/…, opened
 * from the QR code) never need it, nor do the files those pages load.
 * Once entered, a cookie keeps the browser in for a year.
 */

export const GATE_COOKIE = "site_pass";
export const LOGIN_PATH = "/__site-login";
const YEAR_S = 365 * 24 * 60 * 60;

/** What the cookie holds: a keyed hash of the password, so the password itself is never stored. */
export function gateToken(password: string): string {
  return createHmac("sha256", password).update("challenge-arena-site").digest("hex");
}

function same(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export function readCookie(header: string | undefined, name: string): string | null {
  for (const part of (header ?? "").split(";")) {
    const i = part.indexOf("=");
    if (i > 0 && part.slice(0, i).trim() === name) return decodeURIComponent(part.slice(i + 1).trim());
  }
  return null;
}

/** True when the request's cookies hold the right password. */
export function hasPass(cookieHeader: string | undefined, password: string): boolean {
  const v = readCookie(cookieHeader, GATE_COOKIE);
  return v !== null && same(v, gateToken(password));
}

/** Paths anyone may open: the buzzers and what they load. */
export function isOpenPath(method: string, url: string): boolean {
  const path = url.split("?")[0];
  if (path.startsWith("/buzz/")) return true;
  if (path.startsWith("/_next/") || path.startsWith("/socket.io/")) return true;
  // Uploaded images and audio, by their unguessable id (read only).
  if (method === "GET" && /^\/challenge-media\/[a-f0-9]{24}$/.test(path)) return true;
  // Public files (icons and the like): nothing secret lives there.
  if (method === "GET" && /^\/[^/]+\.(ico|png|svg|webp|jpg|jpeg|txt|webmanifest|json)$/.test(path)) return true;
  return false;
}

function loginPage(wrong: boolean, next: string): string {
  const safeNext = next.replace(/[&"<>]/g, "");
  return `<!DOCTYPE html>
<html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>التحدي Arena</title>
<style>
body{margin:0;min-height:100dvh;display:flex;align-items:center;justify-content:center;background:#07070c;color:#fff;font-family:system-ui,-apple-system,"Segoe UI",Tahoma,sans-serif}
form{display:flex;flex-direction:column;gap:14px;width:min(320px,88vw);text-align:center}
h1{margin:0 0 6px;font-size:30px}
input{padding:14px;border-radius:12px;border:1px solid #333;background:#15151d;color:#fff;font-size:18px;text-align:center}
button{padding:14px;border:0;border-radius:12px;background:#2563eb;color:#fff;font-size:18px;font-weight:700;cursor:pointer}
p{margin:0;color:#f87171}
</style></head><body>
<form method="post" action="${LOGIN_PATH}">
<h1>التحدي Arena</h1>
<input type="password" name="password" placeholder="كلمة السر" autocomplete="current-password" autofocus required>
<input type="hidden" name="next" value="${safeNext}">
${wrong ? "<p>كلمة السر غلط.</p>" : ""}
<button type="submit">دخول</button>
</form></body></html>`;
}

async function readBody(req: IncomingMessage): Promise<string> {
  let raw = "";
  for await (const chunk of req) {
    raw += chunk;
    if (raw.length > 4096) break;
  }
  return raw;
}

/** Where to go after logging in: only a path on this site. */
function safeNextPath(next: string | null): string {
  return next && next.startsWith("/") && !next.startsWith("//") ? next : "/";
}

/**
 * Handles the request when the gate has to: the login form, the login itself,
 * or a locked page. Returns false when the request may go on as usual.
 */
export async function siteGate(req: IncomingMessage, res: ServerResponse, password: string | null, secure: boolean): Promise<boolean> {
  if (!password) return false;
  const method = req.method ?? "GET";
  const url = req.url ?? "/";

  if (method === "POST" && url.split("?")[0] === LOGIN_PATH) {
    const form = new URLSearchParams(await readBody(req));
    const next = safeNextPath(form.get("next"));
    if (!same(form.get("password") ?? "", password)) {
      res.writeHead(401, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" });
      res.end(loginPage(true, next));
      return true;
    }
    const cookie = `${GATE_COOKIE}=${gateToken(password)}; Path=/; Max-Age=${YEAR_S}; HttpOnly; SameSite=Lax${secure ? "; Secure" : ""}`;
    res.writeHead(303, { Location: next, "Set-Cookie": cookie, "Cache-Control": "no-store" });
    res.end();
    return true;
  }

  if (isOpenPath(method, url) || hasPass(req.headers.cookie, password)) return false;

  res.writeHead(401, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" });
  res.end(method === "GET" ? loginPage(false, url) : "");
  return true;
}
