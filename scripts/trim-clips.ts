/**
 * A local screen for trimming صوت المعلق clips before they go in the bank.
 *
 *   npx tsx scripts/trim-clips.ts            → http://localhost:4321
 *
 * Reads the clips in data/commentator/raw/, shows each one's waveform with a
 * start and an end line, and saves the kept part to data/commentator/cut/ as a
 * small mono WAV, with the player's name and level in cut/clips.json (for the
 * upload step later). The cutting happens in the browser; this server only
 * lists, serves and saves files. data/ is not committed.
 */
import { createServer } from "node:http";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, extname, join } from "node:path";

const PORT = Number(process.env.PORT ?? 4321);
const ROOT = join(process.cwd(), "data", "commentator");
const RAW = join(ROOT, "raw");
const CUT = join(ROOT, "cut");
const META = join(CUT, "clips.json");
mkdirSync(RAW, { recursive: true });
mkdirSync(CUT, { recursive: true });

type Clip = { file: string; cut: string; name: string; level: string; start: number; end: number; seconds: number; savedAt: number };
const readMeta = (): Record<string, Clip> => (existsSync(META) ? JSON.parse(readFileSync(META, "utf8")) : {});

/** First guess at the player from the file name; the user can change it. */
const GUESSES: [RegExp, string][] = [
  [/أجويرو|اجويرو|اغويرو/, "سيرجيو أغويرو"],
  [/بيل/, "غاريث بيل"],
  [/زيدان/, "زين الدين زيدان"],
  [/رونالدو/, "كريستيانو رونالدو"],
  [/انيستا|إنييستا|انييستا/, "أندريس إنييستا"],
  [/مورا/, "لوكاس مورا"],
  [/دروجبا|دروغبا/, "ديدييه دروغبا"],
  [/ميسي/, "ليونيل ميسي"],
  [/بيرسي/, "روبن فان بيرسي"],
  [/ديماريا|دي ماريا/, "أنخيل دي ماريا"],
  [/ايدير|إيدير/, "إيدير"],
  [/الدوسري/, "سالم الدوسري"],
  [/مارتنيز|مارتينيز/, "إيميليانو مارتينيز"],
];
const guess = (f: string) => GUESSES.find(([re]) => re.test(f))?.[1] ?? "";

const AUDIO = /\.(mp3|m4a|wav|ogg|aac|webm)$/i;
const MIME: Record<string, string> = { ".mp3": "audio/mpeg", ".m4a": "audio/mp4", ".wav": "audio/wav", ".ogg": "audio/ogg", ".aac": "audio/aac", ".webm": "audio/webm" };
const safe = (name: string, dir: string) => {
  const b = basename(decodeURIComponent(name));
  const p = join(dir, b);
  return existsSync(p) ? p : null;
};

createServer(async (req, res) => {
  const url = new URL(req.url ?? "/", "http://x");
  const send = (code: number, type: string, body: string | Buffer) => {
    res.writeHead(code, { "content-type": type, "cache-control": "no-store" });
    res.end(body);
  };
  try {
    if (url.pathname === "/") return send(200, "text/html; charset=utf-8", PAGE);
    if (url.pathname === "/list") {
      const meta = readMeta();
      const files = readdirSync(RAW).filter((f) => AUDIO.test(f)).sort((a, b) => a.localeCompare(b, "ar"));
      return send(200, "application/json", JSON.stringify(files.map((f) => ({ file: f, guess: guess(f), cut: meta[f] ?? null }))));
    }
    for (const [prefix, dir] of [["/raw/", RAW], ["/cut/", CUT]] as const) {
      if (url.pathname.startsWith(prefix)) {
        const p = safe(url.pathname.slice(prefix.length), dir);
        if (!p) return send(404, "text/plain", "not found");
        return send(200, MIME[extname(p).toLowerCase()] ?? "application/octet-stream", readFileSync(p));
      }
    }
    if (url.pathname === "/save" && req.method === "POST") {
      const q = url.searchParams;
      const file = basename(q.get("file") ?? "");
      if (!safe(file, RAW)) return send(400, "application/json", JSON.stringify({ error: "الملف غير موجود." }));
      const chunks: Buffer[] = [];
      for await (const c of req) chunks.push(c as Buffer);
      const body = Buffer.concat(chunks);
      if (body.length < 44 || body.length > 8 * 1024 * 1024) return send(400, "application/json", JSON.stringify({ error: "المقطع فاضي أو أكبر من 8 ميغا." }));
      const cut = `${file.replace(/\.[^.]+$/, "")}.wav`;
      writeFileSync(join(CUT, cut), body);
      const meta = readMeta();
      meta[file] = {
        file,
        cut,
        name: (q.get("name") ?? "").trim(),
        level: q.get("level") ?? "",
        start: Number(q.get("start")),
        end: Number(q.get("end")),
        seconds: Number(q.get("end")) - Number(q.get("start")),
        savedAt: Date.now(),
      };
      writeFileSync(META, JSON.stringify(meta, null, 2));
      return send(200, "application/json", JSON.stringify({ ok: true, clip: meta[file] }));
    }
    if (url.pathname === "/meta" && req.method === "POST") {
      // Name or level changed after the cut was saved.
      const q = url.searchParams;
      const meta = readMeta();
      const m = meta[basename(q.get("file") ?? "")];
      if (!m) return send(404, "application/json", JSON.stringify({ error: "قص المقطع أول." }));
      if (q.has("name")) m.name = (q.get("name") ?? "").trim();
      if (q.has("level")) m.level = q.get("level") ?? "";
      writeFileSync(META, JSON.stringify(meta, null, 2));
      return send(200, "application/json", JSON.stringify({ ok: true }));
    }
    send(404, "text/plain", "not found");
  } catch (e) {
    send(500, "application/json", JSON.stringify({ error: (e as Error).message }));
  }
}).listen(PORT, () => console.log(`قص مقاطع المعلق: http://localhost:${PORT}`));

const PAGE = /* html */ `<!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>قص مقاطع صوت المعلق</title>
<style>
  :root { color-scheme: dark; font-family: system-ui, -apple-system, "Segoe UI", Tahoma, sans-serif; }
  body { margin: 0; background: #070d1f; color: #e6e9f2; }
  header { position: sticky; top: 0; z-index: 2; background: #070d1fee; backdrop-filter: blur(6px); padding: 16px 24px; border-bottom: 1px solid #1c2a52; display: flex; justify-content: space-between; align-items: center; gap: 12px; }
  h1 { margin: 0; font-size: 20px; }
  .count { color: #8fa0c8; font-size: 14px; }
  .count b { color: #4ade80; }
  main { max-width: 980px; margin: 0 auto; padding: 20px 24px 60px; display: flex; flex-direction: column; gap: 12px; }
  .clip { border: 1px solid #1c2a52; background: #0b1636; border-radius: 14px; overflow: hidden; }
  .clip.done { border-color: #1f6b44; }
  .head { display: flex; align-items: center; gap: 12px; padding: 12px 16px; cursor: pointer; }
  .num { width: 28px; height: 28px; border-radius: 50%; background: #13296b; display: grid; place-items: center; font-size: 13px; flex: none; }
  .done .num { background: #16a34a; }
  .title { flex: 1; min-width: 0; }
  .title .file { font-size: 14px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .title .sub { font-size: 12px; color: #8fa0c8; margin-top: 2px; }
  .done .title .sub { color: #4ade80; }
  .body { display: none; padding: 0 16px 16px; flex-direction: column; gap: 12px; }
  .open .body { display: flex; }
  .wave { position: relative; height: 120px; background: #00000066; border-radius: 10px; cursor: pointer; touch-action: none; user-select: none; direction: ltr; }
  .wave canvas { position: absolute; inset: 0; width: 100%; height: 100%; }
  .line { position: absolute; top: 0; bottom: 0; width: 4px; margin-left: -2px; background: #fbbf24; }
  .line::before { content: ""; position: absolute; top: -4px; left: 50%; width: 14px; height: 14px; margin-left: -7px; border-radius: 50%; background: #fbbf24; border: 2px solid #000; }
  .head-line { position: absolute; top: 0; bottom: 0; width: 2px; background: #fff; display: none; }
  .row { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; }
  .times { direction: ltr; }
  .ctl { display: flex; align-items: center; gap: 6px; font-size: 14px; }
  .ctl .t { font-family: ui-monospace, Menlo, monospace; width: 64px; text-align: center; }
  .muted { color: #8fa0c8; }
  .len b { color: #4ade80; font-family: ui-monospace, Menlo, monospace; }
  button { background: #13296b; color: #fff; border: 1px solid #2a4590; border-radius: 10px; padding: 8px 14px; font: inherit; font-size: 14px; cursor: pointer; }
  button:hover { background: #1a3487; }
  button.small { padding: 4px 10px; }
  button.go { background: #16a34a; border-color: #22c55e; }
  button:disabled { opacity: .4; pointer-events: none; }
  input, select { background: #070d1f; color: #fff; border: 1px solid #2a4590; border-radius: 10px; padding: 8px 10px; font: inherit; font-size: 14px; }
  label { display: flex; align-items: center; gap: 8px; font-size: 14px; }
  .saved { display: flex; align-items: center; gap: 10px; font-size: 13px; color: #4ade80; }
  audio { height: 34px; }
  .err { color: #f87171; font-size: 14px; }
  .hint { font-size: 12px; color: #6b7aa3; }
</style>
</head>
<body>
<header>
  <h1>✂️ قص مقاطع صوت المعلق</h1>
  <span class="count" id="count"></span>
</header>
<main id="list"></main>
<script>
const OUT_RATE = 32000, BARS = 700;
const LEVELS = [["", "اختر المستوى"], ["easy", "سهل"], ["medium", "متوسط"], ["hard", "صعب"], ["insane", "فل حنكه"]];
let ctx = null, playing = null;
const audioCtx = () => (ctx ??= new AudioContext());
const fmt = (t) => Math.floor(t / 60) + ":" + (t % 60).toFixed(1).padStart(4, "0");
const enc = encodeURIComponent;

async function load() {
  const clips = await (await fetch("/list")).json();
  const list = document.getElementById("list");
  list.innerHTML = "";
  clips.forEach((c, i) => list.appendChild(card(c, i)));
  count();
}
function count() {
  const all = document.querySelectorAll(".clip").length, done = document.querySelectorAll(".clip.done").length;
  document.getElementById("count").innerHTML = "انقص <b>" + done + "</b> من " + all;
}

function card(c, i) {
  const el = document.createElement("section");
  el.className = "clip" + (c.cut ? " done" : "");
  el.innerHTML = \`
    <div class="head"><span class="num">\${i + 1}</span>
      <div class="title"><div class="file"></div><div class="sub"></div></div><span class="arrow">▾</span></div>
    <div class="body">
      <div class="row">
        <label>اسم اللاعب <input class="name" /></label>
        <label>المستوى <select class="level">\${LEVELS.map(([v, n]) => '<option value="' + v + '">' + n + "</option>").join("")}</select></label>
      </div>
      <div class="wave"><canvas></canvas><div class="line l0"></div><div class="line l1"></div><div class="head-line"></div></div>
      <div class="row times">
        <div class="ctl"><span class="muted">البداية</span><button class="small" data-n="0,-0.5">−</button><span class="t t0"></span><button class="small" data-n="0,0.5">+</button></div>
        <div class="len" dir="rtl">المدة بعد القص: <b class="lenv"></b> <span class="muted orig"></span></div>
        <div class="ctl"><button class="small" data-n="1,-0.5">−</button><span class="t t1"></span><button class="small" data-n="1,0.5">+</button><span class="muted">النهاية</span></div>
      </div>
      <div class="row">
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button class="play">▶ اسمع الجزء المختار</button>
          <button class="from0">▶ اسمع من البداية</button>
          <button class="go save">✂️ قص واحفظ</button>
        </div>
        <div class="saved"></div>
      </div>
      <div class="hint">اسحب الخطين الأصفرين أو اضغط على الموجة (يتحرك الخط الأقرب). الأزرار − و + تحرك نص ثانية.</div>
      <div class="err"></div>
    </div>\`;
  const $ = (s) => el.querySelector(s);
  $(".file").textContent = c.file;
  const nameIn = $(".name"), levelIn = $(".level");
  nameIn.value = c.cut?.name || c.guess || "";
  levelIn.value = c.cut?.level || "";
  const showSaved = (m) => {
    $(".sub").textContent = m ? "✓ انقص: " + m.seconds.toFixed(1) + " ثانية" + (m.name ? " · " + m.name : "") : "لسا ما انقص";
    $(".saved").innerHTML = m ? '✓ محفوظ (' + m.seconds.toFixed(1) + ' ث) <audio controls src="/cut/' + enc(m.cut) + "?" + m.savedAt + '"></audio>' : "";
  };
  showSaved(c.cut);

  let buf = null, range = [0, 0], drag = null, loading = false;
  const wave = $(".wave"), canvas = $("canvas");

  async function open() {
    el.classList.toggle("open");
    if (!el.classList.contains("open") || buf || loading) return;
    loading = true;
    $(".err").textContent = "جارٍ تحميل الصوت…";
    try {
      const bytes = await (await fetch("/raw/" + enc(c.file))).arrayBuffer();
      buf = await audioCtx().decodeAudioData(bytes);
      range = c.cut ? [c.cut.start, Math.min(c.cut.end, buf.duration)] : [0, buf.duration];
      $(".err").textContent = "";
      draw();
    } catch (e) {
      $(".err").textContent = "ما قدرت أقرأ الملف: " + e.message;
    }
    loading = false;
  }
  $(".head").onclick = open;

  function draw() {
    if (!buf) return;
    const w = (canvas.width = canvas.clientWidth * devicePixelRatio), h = (canvas.height = canvas.clientHeight * devicePixelRatio);
    const g = canvas.getContext("2d"), data = buf.getChannelData(0), step = Math.max(1, Math.floor(data.length / BARS)), bw = w / BARS;
    g.clearRect(0, 0, w, h);
    for (let i = 0; i < BARS; i++) {
      let peak = 0;
      for (let j = i * step; j < Math.min(data.length, (i + 1) * step); j += 8) peak = Math.max(peak, Math.abs(data[j]));
      const t = (i / BARS) * buf.duration;
      g.fillStyle = t >= range[0] && t <= range[1] ? "#4f8cff" : "#2e3446";
      const bh = Math.max(2, peak * h * 0.95);
      g.fillRect(i * bw, (h - bh) / 2, Math.max(1, bw - 1), bh);
    }
    const pct = (t) => (t / buf.duration) * 100 + "%";
    $(".l0").style.left = pct(range[0]);
    $(".l1").style.left = pct(range[1]);
    $(".t0").textContent = fmt(range[0]);
    $(".t1").textContent = fmt(range[1]);
    $(".lenv").textContent = (range[1] - range[0]).toFixed(1) + " ثانية";
    $(".orig").textContent = "(الأصل " + buf.duration.toFixed(0) + " ثانية)";
  }

  const timeAt = (x) => { const r = wave.getBoundingClientRect(); return Math.min(buf.duration, Math.max(0, ((x - r.left) / r.width) * buf.duration)); };
  function move(i, t) {
    stop();
    range = i === 0 ? [Math.max(0, Math.min(t, range[1] - 0.5)), range[1]] : [range[0], Math.min(buf.duration, Math.max(t, range[0] + 0.5))];
    draw();
  }
  wave.onpointerdown = (e) => {
    if (!buf) return;
    const t = timeAt(e.clientX);
    drag = Math.abs(t - range[0]) < Math.abs(t - range[1]) ? 0 : 1;
    move(drag, t);
    wave.setPointerCapture(e.pointerId);
  };
  wave.onpointermove = (e) => drag !== null && move(drag, timeAt(e.clientX));
  wave.onpointerup = () => (drag = null);
  el.querySelectorAll("[data-n]").forEach((b) => (b.onclick = () => { const [i, d] = b.dataset.n.split(",").map(Number); buf && move(i, range[i] + d); }));

  function stop() {
    if (playing) { playing.node.onended = null; try { playing.node.stop(); } catch {} playing.done(); playing = null; }
  }
  function play(from, to) {
    if (!buf) return;
    stop();
    const ac = audioCtx(); ac.resume();
    const node = ac.createBufferSource();
    node.buffer = buf; node.connect(ac.destination);
    const t0 = ac.currentTime, line = $(".head-line");
    let raf = 0;
    const tick = () => { line.style.display = "block"; line.style.left = ((from + ac.currentTime - t0) / buf.duration) * 100 + "%"; raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick);
    playing = { node, done: () => { cancelAnimationFrame(raf); line.style.display = "none"; } };
    node.onended = () => stop();
    node.start(0, from, to - from);
  }
  $(".play").onclick = () => play(range[0], range[1]);
  $(".from0").onclick = () => play(0, buf ? buf.duration : 0);

  $(".save").onclick = async () => {
    if (!buf) return;
    stop();
    $(".save").disabled = true;
    $(".err").textContent = "";
    try {
      const len = range[1] - range[0];
      const off = new OfflineAudioContext(1, Math.ceil(len * OUT_RATE), OUT_RATE);
      const n = off.createBufferSource(); n.buffer = buf;
      const gain = off.createGain();
      gain.gain.setValueAtTime(0, 0);
      gain.gain.linearRampToValueAtTime(1, Math.min(0.05, len / 4));
      gain.gain.setValueAtTime(1, Math.max(0, len - 0.15));
      gain.gain.linearRampToValueAtTime(0, len);
      n.connect(gain).connect(off.destination);
      n.start(0, range[0], len);
      const out = await off.startRendering();
      const q = "file=" + enc(c.file) + "&start=" + range[0].toFixed(2) + "&end=" + range[1].toFixed(2) + "&name=" + enc(nameIn.value) + "&level=" + enc(levelIn.value);
      const res = await fetch("/save?" + q, { method: "POST", body: wav(out) });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error);
      c.cut = body.clip;
      el.classList.add("done");
      showSaved(c.cut);
      count();
    } catch (e) {
      $(".err").textContent = "ما انحفظ: " + e.message;
    }
    $(".save").disabled = false;
  };
  const saveMeta = (k, v) => c.cut && fetch("/meta?file=" + enc(c.file) + "&" + k + "=" + enc(v), { method: "POST" }).then(() => { c.cut[k] = v; showSaved(c.cut); });
  nameIn.onchange = () => saveMeta("name", nameIn.value);
  levelIn.onchange = () => saveMeta("level", levelIn.value);
  addEventListener("resize", draw);
  return el;
}

function wav(b) {
  const data = b.getChannelData(0), out = new DataView(new ArrayBuffer(44 + data.length * 2));
  const str = (o, s) => [...s].forEach((ch, i) => out.setUint8(o + i, ch.charCodeAt(0)));
  str(0, "RIFF"); out.setUint32(4, 36 + data.length * 2, true); str(8, "WAVE"); str(12, "fmt ");
  out.setUint32(16, 16, true); out.setUint16(20, 1, true); out.setUint16(22, 1, true);
  out.setUint32(24, b.sampleRate, true); out.setUint32(28, b.sampleRate * 2, true);
  out.setUint16(32, 2, true); out.setUint16(34, 16, true); str(36, "data"); out.setUint32(40, data.length * 2, true);
  for (let i = 0; i < data.length; i++) out.setInt16(44 + i * 2, Math.max(-1, Math.min(1, data[i])) * 0x7fff, true);
  return new Blob([out.buffer], { type: "audio/wav" });
}
load();
</script>
</body>
</html>`;
