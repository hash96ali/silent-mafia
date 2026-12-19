import { randomBytes } from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";
import type { Persistence } from "./persistence";
import type { Store } from "./store";
import { fetchLogo, searchLogos } from "./logos";

/**
 * Uploaded images (كلمة السر) and audio clips (صوت معلق).
 * POST /challenge-media: the host uploads a file (session code and host token in headers).
 * GET /challenge-media/<id>: anyone with the id can load it. Ids are random
 * and the TV only learns one when the host shows it.
 */
const MAX_BYTES = 8 * 1024 * 1024;
const ALLOWED = /^(image\/(png|jpeg|webp|gif)|audio\/(mpeg|mp3|mp4|x-m4a|aac|wav|x-wav|ogg|webm))$/;
const ID = /^[a-f0-9]{24}$/;
export const MEDIA_PATH = "/challenge-media";

export function mediaHandler(store: Store, persistence: Persistence) {
  // Recently used clips stay in memory so replays don't hit the database.
  const cache = new Map<string, { mime: string; data: Buffer }>();
  const remember = (id: string, v: { mime: string; data: Buffer }) => {
    cache.set(id, v);
    if (cache.size > 30) cache.delete(cache.keys().next().value!);
  };

  return async function handle(req: IncomingMessage, res: ServerResponse): Promise<boolean> {
    const url = req.url ?? "";
    if (!url.startsWith(MEDIA_PATH)) return false;
    const send = (status: number, body: unknown) => {
      res.writeHead(status, { "content-type": "application/json" });
      res.end(JSON.stringify(body));
    };
    const isHost = () => {
      const s = store.get(String(req.headers["x-challenge-code"] ?? ""));
      return !!s && req.headers["x-challenge-token"] === s.hostToken;
    };
    try {
      // Club logo search (host only): GET /challenge-media/logos?q=Arsenal
      if (req.method === "GET" && url.startsWith(`${MEDIA_PATH}/logos?`)) {
        if (!isHost()) return send(403, { error: "الجلسة غير موجودة." }), true;
        const q = new URL(url, "http://x").searchParams.get("q") ?? "";
        try {
          return send(200, { hits: await searchLogos(q) }), true;
        } catch {
          return send(502, { error: "تعذر البحث عن الشعار. جرّب بعد شوي." }), true;
        }
      }
      // Copy the chosen badge into our own store: POST /challenge-media/logo {"url": "..."}
      if (req.method === "POST" && url === `${MEDIA_PATH}/logo`) {
        if (!isHost()) return send(403, { error: "الجلسة غير موجودة." }), true;
        let raw = "";
        for await (const chunk of req) {
          raw += chunk;
          if (raw.length > 2000) return send(413, { error: "طلب كبير." }), true;
        }
        let target = "";
        try {
          target = String((JSON.parse(raw) as { url?: unknown }).url ?? "");
        } catch {
          return send(400, { error: "طلب غير صالح." }), true;
        }
        let logo: { mime: string; data: Buffer };
        try {
          logo = await fetchLogo(target);
        } catch {
          return send(502, { error: "تعذر جلب الشعار." }), true;
        }
        const id = randomBytes(12).toString("hex");
        await persistence.writeMedia(id, logo.mime, logo.data);
        remember(id, logo);
        return send(200, { id }), true;
      }
      if (req.method === "POST" && url === MEDIA_PATH) {
        if (!isHost()) return send(403, { error: "الجلسة غير موجودة." }), true;
        const mime = String(req.headers["content-type"] ?? "").split(";")[0].trim().toLowerCase();
        if (!ALLOWED.test(mime)) return send(415, { error: "نوع الملف غير مدعوم. صورة (PNG/JPG) أو صوت (MP3/M4A/WAV)." }), true;
        const chunks: Buffer[] = [];
        let size = 0;
        for await (const chunk of req) {
          size += (chunk as Buffer).length;
          if (size > MAX_BYTES) return send(413, { error: "الملف أكبر من 8 ميغا." }), true;
          chunks.push(chunk as Buffer);
        }
        if (!size) return send(400, { error: "الملف فاضي." }), true;
        const id = randomBytes(12).toString("hex");
        const data = Buffer.concat(chunks);
        await persistence.writeMedia(id, mime, data);
        remember(id, { mime, data });
        return send(200, { id }), true;
      }
      if (req.method === "GET") {
        const id = url.slice(MEDIA_PATH.length + 1).split("?")[0];
        if (!ID.test(id)) return send(404, { error: "غير موجود" }), true;
        const m = cache.get(id) ?? (await persistence.readMedia(id));
        if (!m) return send(404, { error: "غير موجود" }), true;
        remember(id, m);
        res.writeHead(200, { "content-type": m.mime, "content-length": m.data.length, "cache-control": "private, max-age=86400" });
        res.end(m.data);
        return true;
      }
      send(405, { error: "غير مسموح" });
      return true;
    } catch (err) {
      console.error("challenge media:", (err as Error).message);
      send(500, { error: "تعذر حفظ الملف." });
      return true;
    }
  };
}
