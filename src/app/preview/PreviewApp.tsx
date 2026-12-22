"use client";

import { useEffect, useRef, useState } from "react";

/** One screen shown at its real size, scaled down to the page width. */
function Frame({
  label,
  src,
  w,
  h,
}: {
  label: string;
  src: string;
  w: number;
  h: number;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.5);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const fit = () => setScale(el.clientWidth / w);
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, [w]);
  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-sm font-bold text-blue-200">
        {label}{" "}
        <span className="font-normal text-blue-200/50">
          ({w}×{h})
        </span>
      </h2>
      <div
        ref={box}
        className="relative w-full overflow-hidden rounded-lg ring-1 ring-white/15"
        style={{ height: h * scale }}
      >
        <iframe
          src={src}
          title={label}
          allow="fullscreen"
          className="absolute top-0 left-0 origin-top-left border-0"
          style={{ width: w, height: h, transform: `scale(${scale})` }}
        />
      </div>
    </section>
  );
}

export function PreviewApp({ code, game }: { code: string; game: string }) {
  if (!code)
    return (
      <p className="p-8 text-center">أضف رمز الجلسة: ‎/preview?code=ABCD</p>
    );
  return (
    <main
      dir="rtl"
      className="mx-auto flex max-w-[1400px] flex-col gap-6 bg-[#040a1f] p-6"
    >
      <Frame label="شاشة المقدّم" src={`/host?game=${game}`} w={1440} h={900} />
      <Frame label="شاشة العرض" src={`/display/${code}`} w={1920} h={1080} />
    </main>
  );
}
