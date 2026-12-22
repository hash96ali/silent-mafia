"use client";

import { Maximize, Minimize } from "lucide-react";
import { useEffect, useRef, useState } from "react";

type FsDoc = Document & {
  webkitFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => Promise<void>;
  webkitFullscreenEnabled?: boolean;
};
type FsEl = HTMLElement & { webkitRequestFullscreen?: () => Promise<void> };

const fsElement = () =>
  document.fullscreenElement ??
  (document as FsDoc).webkitFullscreenElement ??
  null;

/**
 * Full-screen toggle for the TV. It shows while the mouse moves and fades out
 * after a few seconds, so it never sits on top of the game. Double-click anywhere also toggles.
 */
export function FullscreenButton() {
  const [supported, setSupported] = useState(false);
  const [full, setFull] = useState(false);
  const [shown, setShown] = useState(true);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const d = document as FsDoc;
    setSupported(
      Boolean(document.fullscreenEnabled ?? d.webkitFullscreenEnabled),
    );
    const sync = () => setFull(Boolean(fsElement()));
    const wake = () => {
      setShown(true);
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => setShown(false), 3000);
    };
    const dbl = () => toggle();
    wake();
    document.addEventListener("fullscreenchange", sync);
    document.addEventListener("webkitfullscreenchange", sync);
    window.addEventListener("mousemove", wake);
    window.addEventListener("touchstart", wake);
    window.addEventListener("dblclick", dbl);
    return () => {
      if (timer.current) clearTimeout(timer.current);
      document.removeEventListener("fullscreenchange", sync);
      document.removeEventListener("webkitfullscreenchange", sync);
      window.removeEventListener("mousemove", wake);
      window.removeEventListener("touchstart", wake);
      window.removeEventListener("dblclick", dbl);
    };
  }, []);

  if (!supported) return null;
  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={full ? "خروج من ملء الشاشة" : "ملء الشاشة"}
      className={`absolute right-4 bottom-4 z-50 flex items-center gap-2 rounded-full border border-white/15 bg-black/60 px-4 py-2 text-lg font-bold text-white backdrop-blur transition-opacity duration-500 hover:bg-black/80 ${shown ? "opacity-100" : "pointer-events-none opacity-0"}`}
    >
      {full ? <Minimize className="size-5" /> : <Maximize className="size-5" />}
      {full ? "خروج من ملء الشاشة" : "ملء الشاشة"}
    </button>
  );
}

function toggle() {
  const d = document as FsDoc;
  if (fsElement()) {
    (document.exitFullscreen ?? d.webkitExitFullscreen)
      ?.call(document)
      ?.catch?.(() => {});
  } else {
    const el = document.documentElement as FsEl;
    (el.requestFullscreen ?? el.webkitRequestFullscreen)
      ?.call(el)
      ?.catch?.(() => {});
  }
}
