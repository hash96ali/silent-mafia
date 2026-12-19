"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

/** TV: enter the session code shown on the host's screen. */
export default function DisplayEntry() {
  const router = useRouter();
  const [code, setCode] = useState("");
  return (
    <main className="tv-bg flex min-h-dvh flex-col items-center justify-center gap-8 p-8 text-center">
      <h1 className="text-[5vw] font-black text-white">فعاليات استراحة التحدي</h1>
      <form
        className="flex flex-col items-center gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (code.trim().length === 4) router.push(`/display/${code.trim().toUpperCase()}`);
        }}
      >
        <label className="text-xl text-neutral-300">رمز الجلسة من لوحة المقدّم</label>
        <input
          autoFocus
          dir="ltr"
          maxLength={4}
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase())}
          className="w-72 rounded-2xl border border-white/15 bg-black/50 py-4 text-center font-mono text-5xl font-black tracking-[0.4em] text-amber-300 focus:border-amber-400 focus:outline-none"
        />
        <button type="submit" disabled={code.trim().length !== 4} className="rounded-xl bg-amber-400 px-10 py-3 text-xl font-bold text-black disabled:opacity-30">
          اتصل
        </button>
      </form>
    </main>
  );
}
