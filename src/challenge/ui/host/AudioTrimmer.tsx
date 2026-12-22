"use client";

import { Loader2, Pause, Play, Scissors, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Btn } from "../kit";

/**
 * Trims an audio clip (صوت المعلق) before it is uploaded: the waveform with a
 * start and an end handle, a preview of the kept part, then the kept part is
 * cut in the browser and handed back as a small mono WAV file.
 */

const OUT_RATE = 32000; // Plenty for a commentator's voice, and a 30 s clip stays under 2 MB.
const BARS = 600;

export function AudioTrimmer({
  source,
  name,
  onDone,
  onCancel,
}: {
  /** The picked file, or the url of a clip already saved. */
  source: Blob | string;
  name: string;
  onDone: (file: File) => void;
  onCancel: () => void;
}) {
  const [buf, setBuf] = useState<AudioBuffer | null>(null);
  const [error, setError] = useState("");
  const [range, setRange] = useState<[number, number]>([0, 0]);
  const [playing, setPlaying] = useState(false);
  const [head, setHead] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const ctxRef = useRef<AudioContext | null>(null);
  const nodeRef = useRef<AudioBufferSourceNode | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const drag = useRef<0 | 1 | null>(null);

  // Decode the clip.
  useEffect(() => {
    let live = true;
    (async () => {
      try {
        const bytes = typeof source === "string" ? await (await fetch(source)).arrayBuffer() : await source.arrayBuffer();
        const ctx = (ctxRef.current ??= new AudioContext());
        const b = await ctx.decodeAudioData(bytes);
        if (!live) return;
        setBuf(b);
        setRange([0, b.duration]);
      } catch {
        if (live) setError("ما قدرت أقرأ الملف الصوتي.");
      }
    })();
    return () => {
      live = false;
    };
  }, [source]);

  useEffect(
    () => () => {
      nodeRef.current?.stop();
      void ctxRef.current?.close();
    },
    [],
  );

  // Draw the waveform, dimming what will be cut.
  useEffect(() => {
    const c = canvasRef.current;
    if (!c || !buf) return;
    const w = (c.width = c.clientWidth * devicePixelRatio);
    const h = (c.height = c.clientHeight * devicePixelRatio);
    const g = c.getContext("2d")!;
    g.clearRect(0, 0, w, h);
    const data = buf.getChannelData(0);
    const step = Math.max(1, Math.floor(data.length / BARS));
    const bw = w / BARS;
    for (let i = 0; i < BARS; i++) {
      let peak = 0;
      for (let j = i * step; j < Math.min(data.length, (i + 1) * step); j += 8) peak = Math.max(peak, Math.abs(data[j]));
      const t = (i / BARS) * buf.duration;
      g.fillStyle = t >= range[0] && t <= range[1] ? "#4f8cff" : "#3a3f4b";
      const bh = Math.max(2, peak * h * 0.95);
      g.fillRect(i * bw, (h - bh) / 2, Math.max(1, bw - 1), bh);
    }
  }, [buf, range]);

  // Playhead while previewing.
  useEffect(() => {
    if (!playing || !ctxRef.current) return;
    const ctx = ctxRef.current;
    const t0 = ctx.currentTime;
    const from = range[0];
    let raf = 0;
    const tick = () => {
      setHead(from + (ctx.currentTime - t0));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, range]);

  const dur = buf?.duration ?? 0;
  const pct = (t: number) => (dur ? (t / dur) * 100 : 0);

  function stop() {
    nodeRef.current?.stop();
    nodeRef.current = null;
    setPlaying(false);
    setHead(null);
  }

  function play() {
    if (!buf || !ctxRef.current) return;
    stop();
    const ctx = ctxRef.current;
    void ctx.resume();
    const n = ctx.createBufferSource();
    n.buffer = buf;
    n.connect(ctx.destination);
    n.onended = () => {
      if (nodeRef.current === n) stop();
    };
    n.start(0, range[0], range[1] - range[0]);
    nodeRef.current = n;
    setPlaying(true);
  }

  // Dragging a handle (or clicking the wave moves the closer one).
  const timeAt = (clientX: number) => {
    const r = wrapRef.current!.getBoundingClientRect();
    return Math.min(dur, Math.max(0, ((clientX - r.left) / r.width) * dur));
  };
  const move = (i: 0 | 1, t: number) => {
    stop();
    setRange(([a, b]) => (i === 0 ? [Math.min(t, b - 0.5), b] : [a, Math.max(t, a + 0.5)]));
  };
  useEffect(() => {
    const onMove = (e: PointerEvent) => drag.current !== null && move(drag.current, timeAt(e.clientX));
    const onUp = () => (drag.current = null);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
  });

  async function cut() {
    if (!buf) return;
    stop();
    setBusy(true);
    try {
      const len = range[1] - range[0];
      const off = new OfflineAudioContext(1, Math.ceil(len * OUT_RATE), OUT_RATE);
      const n = off.createBufferSource();
      n.buffer = buf;
      // Short fades so the cut doesn't click.
      const gain = off.createGain();
      gain.gain.setValueAtTime(0, 0);
      gain.gain.linearRampToValueAtTime(1, Math.min(0.05, len / 4));
      gain.gain.setValueAtTime(1, Math.max(0, len - 0.15));
      gain.gain.linearRampToValueAtTime(0, len);
      n.connect(gain).connect(off.destination);
      n.start(0, range[0], len);
      const out = await off.startRendering();
      const base = name.replace(/\.[^.]+$/, "") || "clip";
      onDone(new File([wav(out)], `${base}.wav`, { type: "audio/wav" }));
    } finally {
      setBusy(false);
    }
  }

  const fmt = (t: number) => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, "0")}`;
  const nudge = (i: 0 | 1, d: number) => move(i, range[i] + d);

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-[#2a4590] bg-[#0b1636] p-3" dir="rtl">
      <div className="flex items-center justify-between gap-2">
        <span className="truncate text-sm font-bold text-white">✂️ قص المقطع: {name}</span>
        <Btn title="إلغاء" onClick={onCancel}>
          <X className="size-4" />
        </Btn>
      </div>
      {error ? (
        <p className="text-sm text-red-400">{error}</p>
      ) : !buf ? (
        <p className="flex items-center gap-2 text-sm text-neutral-400">
          <Loader2 className="size-4 animate-spin" /> جارٍ تحميل الصوت…
        </p>
      ) : (
        <>
          {/* The wave runs left to right like time, whatever the page direction. */}
          <div
            ref={wrapRef}
            dir="ltr"
            className="relative h-28 cursor-pointer touch-none select-none rounded-lg bg-black/40"
            onPointerDown={(e) => {
              const t = timeAt(e.clientX);
              const i = Math.abs(t - range[0]) < Math.abs(t - range[1]) ? 0 : 1;
              drag.current = i;
              move(i, t);
            }}
          >
            <canvas ref={canvasRef} className="absolute inset-0 size-full" />
            {([0, 1] as const).map((i) => (
              <div
                key={i}
                className="absolute inset-y-0 w-1 -translate-x-1/2 bg-amber-400"
                style={{ left: `${pct(range[i])}%` }}
              >
                <span className="absolute -top-1 left-1/2 size-4 -translate-x-1/2 rounded-full border-2 border-black bg-amber-400" />
              </div>
            ))}
            {head !== null && (
              <div className="absolute inset-y-0 w-0.5 bg-white" style={{ left: `${pct(head)}%` }} />
            )}
          </div>
          <div dir="ltr" className="flex flex-wrap items-center justify-between gap-2 text-sm text-neutral-300">
            <div className="flex items-center gap-1">
              <span className="text-neutral-500">البداية</span>
              <Btn className="px-2 py-1" onClick={() => nudge(0, -0.5)}>−</Btn>
              <span className="w-14 text-center font-mono text-white">{fmt(range[0])}</span>
              <Btn className="px-2 py-1" onClick={() => nudge(0, 0.5)}>+</Btn>
            </div>
            <div className="flex items-center gap-1">
              <Btn className="px-2 py-1" onClick={() => nudge(1, -0.5)}>−</Btn>
              <span className="w-14 text-center font-mono text-white">{fmt(range[1])}</span>
              <Btn className="px-2 py-1" onClick={() => nudge(1, 0.5)}>+</Btn>
              <span className="text-neutral-500">النهاية</span>
            </div>
          </div>
          <p className="text-sm text-neutral-300">
            المدة بعد القص: <span className="font-mono font-bold text-emerald-300">{(range[1] - range[0]).toFixed(1)} ثانية</span>
            <span className="text-neutral-500"> (الأصل {dur.toFixed(0)} ثانية)</span>
          </p>
          <div className="flex flex-wrap gap-2">
            <Btn onClick={playing ? stop : play}>
              {playing ? <Pause className="size-4" /> : <Play className="size-4" />}
              {playing ? "إيقاف" : "اسمع الجزء المختار"}
            </Btn>
            <Btn onClick={() => void cut()} disabled={busy}>
              {busy ? <Loader2 className="size-4 animate-spin" /> : <Scissors className="size-4" />}
              قص واستخدم هذا الجزء
            </Btn>
          </div>
          <p className="text-xs text-neutral-500">اسحب الخطين الأصفرين أو اضغط على الموجة، وعدّل بنص ثانية بالأزرار.</p>
        </>
      )}
    </div>
  );
}

/** 16-bit PCM WAV of a mono buffer. */
function wav(b: AudioBuffer): Blob {
  const data = b.getChannelData(0);
  const out = new DataView(new ArrayBuffer(44 + data.length * 2));
  const str = (o: number, s: string) => [...s].forEach((c, i) => out.setUint8(o + i, c.charCodeAt(0)));
  str(0, "RIFF");
  out.setUint32(4, 36 + data.length * 2, true);
  str(8, "WAVE");
  str(12, "fmt ");
  out.setUint32(16, 16, true);
  out.setUint16(20, 1, true);
  out.setUint16(22, 1, true);
  out.setUint32(24, b.sampleRate, true);
  out.setUint32(28, b.sampleRate * 2, true);
  out.setUint16(32, 2, true);
  out.setUint16(34, 16, true);
  str(36, "data");
  out.setUint32(40, data.length * 2, true);
  for (let i = 0; i < data.length; i++) out.setInt16(44 + i * 2, Math.max(-1, Math.min(1, data[i])) * 0x7fff, true);
  return new Blob([out.buffer], { type: "audio/wav" });
}
