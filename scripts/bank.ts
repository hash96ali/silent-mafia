/**
 * The question bank from the terminal, for the research agent
 * (.claude/agents/question-researcher.md).
 *
 *   npx tsx scripts/bank.ts list  [--game football] [--sub habd] [--online]
 *   npx tsx scripts/bank.ts check <proposal.json> [--online]
 *   npx tsx scripts/bank.ts add   <proposal.json> [--online]
 *
 * Local by default (http://localhost:3000, the dev server must be running).
 * --online targets https://silent-mafia.onrender.com and reads the host password
 * from CHALLENGE_HOST_PASSWORD in the environment; --url picks another server.
 *
 * `add` saves only entries with "approved": true that pass every check and are
 * not already in the bank. It goes through `content:save` like the host's form,
 * so the running server keeps them (editing data/*.json by hand gets overwritten).
 */
import { readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { io, type Socket } from "socket.io-client";
import { checkAll, toDraft, type Proposal } from "../src/challenge/shared/bankImport";
import { GATE_COOKIE, gateToken } from "../src/server/siteGate";
import type { HostView, Question } from "../src/challenge/shared/types";

const ONLINE = "https://silent-mafia.onrender.com";
const args = process.argv.slice(2);
const flag = (name: string) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? (args[i + 1] ?? "") : null;
};
const cmd = args[0];
const url = flag("url") ?? (args.includes("--online") ? ONLINE : "http://localhost:3000");

type Ack<T> = { ok: true; data: T } | { ok: false; error: string };

function call<T>(s: Socket, ev: string, p?: unknown): Promise<Ack<T>> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(`لا رد على ${ev}`)), 20_000);
    s.emit(ev, p, (r: Ack<T>) => {
      clearTimeout(t);
      resolve(r);
    });
  });
}

/** A host connection with the bank loaded. Reuses one session per server (kept in the temp folder). */
async function connect(): Promise<{ s: Socket; bank: Question[]; creds: { code: string; token: string } }> {
  const s = io(`${url}/challenge`, { transports: ["websocket"], timeout: 20_000 });
  let view: HostView | null = null;
  s.on("host:state", (v: HostView) => (view = v));
  await new Promise<void>((resolve, reject) => {
    s.once("connect", () => resolve());
    s.once("connect_error", (e) => reject(new Error(`ما قدرت أتصل بـ ${url}: ${e.message}`)));
  });
  const file = join(tmpdir(), `challenge-bank-${new URL(url).host.replace(/[^\w.-]/g, "_")}.json`);
  let creds: { code: string; token: string } | null = null;
  try {
    creds = JSON.parse(readFileSync(file, "utf8"));
  } catch {}
  if (!creds || !(await call(s, "host:join", creds)).ok) {
    const password = process.env.CHALLENGE_HOST_PASSWORD;
    const made = await call<{ code: string; token: string }>(s, "host:create", password ? { password } : {});
    if (!made.ok) {
      s.close();
      throw new Error(`${made.error}${password ? "" : " (حط CHALLENGE_HOST_PASSWORD في البيئة)"}`);
    }
    creds = made.data;
    writeFileSync(file, JSON.stringify(creds));
    const joined = await call(s, "host:join", creds);
    if (!joined.ok) throw new Error(joined.error);
  }
  for (let i = 0; i < 100 && !view; i++) await new Promise((r) => setTimeout(r, 50));
  if (!view) throw new Error("ما وصلت حالة المقدّم.");
  return { s, bank: (view as HostView).content, creds: creds! };
}

function readProposals(path: string | undefined): Proposal[] {
  if (!path) throw new Error("حدد ملف الاقتراحات.");
  const raw = JSON.parse(readFileSync(path, "utf8"));
  const list = Array.isArray(raw) ? raw : raw?.questions;
  if (!Array.isArray(list)) throw new Error("الملف لازم يكون قائمة أسئلة، أو { questions: [...] }.");
  return list;
}

const label = (p: Proposal) => `${p.game}${p.sub ? `/${p.sub}` : ""}${p.level ? ` (${p.level})` : ""}: ${p.text || p.answer || ""}`;

async function main() {
  if (cmd === "list") {
    const { s, bank } = await connect();
    s.close();
    const game = flag("game");
    const sub = flag("sub");
    const rows = bank
      .filter((q) => (!game || q.game === game) && (!sub || q.sub === sub))
      .map((q) => ({ game: q.game, sub: q.sub, level: q.level ?? null, text: q.text, answer: q.answer, items: q.items?.length ? q.items : undefined }));
    console.log(JSON.stringify(rows, null, 1));
    console.error(`${rows.length} سؤال (${url})`);
    return;
  }
  if (cmd === "clips") return clips();
  if (cmd !== "check" && cmd !== "add") {
    console.log("الاستخدام: npx tsx scripts/bank.ts list|check|add|clips [ملف] [--online] [--url …] [--game …] [--sub …]");
    process.exitCode = 1;
    return;
  }
  const list = readProposals(args[1]);
  const { s, bank } = await connect();
  const checked = checkAll(list, bank);
  let added = 0;
  let failed = 0;
  for (const c of checked) {
    const tag = `#${c.index + 1} ${label(c.proposal)}`;
    if (c.problems.length) {
      failed++;
      console.log(`✗ ${tag}\n    ${c.problems.join("\n    ")}`);
    } else if (c.duplicate) console.log(`= ${tag} — مكرر (${c.duplicate === "bank" ? "موجود في البنك" : "مكرر في الملف"})`);
    else if (cmd === "check") console.log(`✓ ${tag}${c.proposal.approved ? " [موافق عليه]" : ""}`);
    else if (!c.proposal.approved) console.log(`· ${tag} — ما انوافق عليه، ما انضاف`);
    else {
      const r = await call<{ id: string }>(s, "content:save", toDraft(c.proposal));
      if (r.ok) {
        added++;
        console.log(`+ ${tag}`);
      } else {
        failed++;
        console.log(`✗ ${tag}\n    ${r.error}`);
      }
    }
  }
  s.close();
  console.log(cmd === "add" ? `\nانضاف ${added} من ${list.length} (${url})` : `\n${list.length} سؤال، منها ${failed} فيها مشاكل`);
  if (failed) process.exitCode = 1;
}

main().catch((e: Error) => {
  console.error(e.message);
  process.exit(1);
});

/**
 * Uploads the trimmed صوت المعلق clips (scripts/trim-clips.ts writes them to
 * data/commentator/cut/ with clips.json) and saves one question per clip.
 * "Name - note" becomes the answer and a note for the host. A clip whose
 * player and note are already in the bank is skipped.
 */
async function clips() {
  const dir = join(process.cwd(), "data", "commentator", "cut");
  const meta = JSON.parse(readFileSync(join(dir, "clips.json"), "utf8")) as Record<string, { cut: string; name: string; level: string }>;
  const { s, bank, creds } = await connect();
  const gatePass = (process.env.SITE_PASSWORD ?? process.env.CHALLENGE_HOST_PASSWORD ?? "").trim();
  const have = new Set(bank.filter((q) => q.game === "football" && q.sub === "commentator").map((q) => `${q.answer}|${q.notes}`));
  let added = 0, skipped = 0, failed = 0;
  for (const c of Object.values(meta)) {
    const [name, ...rest] = c.name.split(/\s+-\s+/);
    const answer = name.trim();
    const notes = rest.join(" - ").trim();
    if (!answer) { console.log(`✗ ${c.cut}: بدون اسم لاعب`); failed++; continue; }
    if (have.has(`${answer}|${notes}`)) { console.log(`· موجود: ${answer}`); skipped++; continue; }
    const body = readFileSync(join(dir, c.cut));
    const res = await fetch(`${url}/challenge-media`, {
      method: "POST",
      headers: {
        "content-type": "audio/wav",
        "x-challenge-code": creds.code,
        "x-challenge-token": creds.token,
        // The site password guards uploads too; the browser has this cookie after logging in.
        ...(gatePass ? { cookie: `${GATE_COOKIE}=${gateToken(gatePass)}` } : {}),
      },
      body,
    });
    const up = (await res.json().catch(() => ({ error: `HTTP ${res.status}` }))) as { id?: string; error?: string };
    if (!res.ok || !up.id) { console.log(`✗ ${answer}: ${up.error ?? res.status}`); failed++; continue; }
    const level = ["easy", "medium", "hard", "insane"].includes(c.level) ? c.level : null;
    const saved = await call<{ id: string }>(s, "content:save", { game: "football", sub: "commentator", text: answer, answer, hint: "", notes, items: [], media: up.id, itemMedia: [], level });
    if (!saved.ok) { console.log(`✗ ${answer}: ${saved.error}`); failed++; continue; }
    console.log(`✓ ${answer}${notes ? ` (${notes})` : ""} · ${(body.length / 1024 / 1024).toFixed(1)} MB`);
    have.add(`${answer}|${notes}`);
    added++;
  }
  s.close();
  console.log(`انضاف ${added}، موجود من قبل ${skipped}، فشل ${failed} (${url})`);
  if (failed) process.exitCode = 1;
}
