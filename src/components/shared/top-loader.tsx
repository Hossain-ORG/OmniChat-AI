"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";

/**
 * Thin gradient progress bar at the very top of the window.
 * Runs once on first load, and again whenever an internal link starts a navigation;
 * it completes as soon as the new route has rendered.
 */
function Bar() {
  const pathname = usePathname();
  const search = useSearchParams();
  const [progress, setProgress] = useState(0);
  const [visible, setVisible] = useState(true);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const first = useRef(true);

  const stopTimer = () => {
    if (timer.current) clearInterval(timer.current);
    timer.current = null;
  };

  const start = () => {
    stopTimer();
    setVisible(true);
    setProgress(8);
    // Ease towards 90% while waiting; the last 10% happens on completion.
    timer.current = setInterval(() => setProgress((p) => (p < 90 ? p + (90 - p) * 0.08 : p)), 120);
  };

  const done = () => {
    stopTimer();
    setProgress(100);
    setTimeout(() => setVisible(false), 350);
    setTimeout(() => setProgress(0), 650);
  };

  // First page load
  useEffect(() => {
    start();
    const finish = () => setTimeout(done, 150);
    if (document.readyState === "complete") finish();
    else window.addEventListener("load", finish, { once: true });
    return () => {
      window.removeEventListener("load", finish);
      stopTimer();
    };
  }, []);

  // Route changed → finish the bar
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    done();
  }, [pathname, search]);

  // Internal link clicked → start the bar
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as HTMLElement | null)?.closest("a");
      if (!a || a.target === "_blank" || a.hasAttribute("download")) return;
      const url = new URL(a.href, window.location.href);
      if (url.origin !== window.location.origin) return;
      if (url.pathname === window.location.pathname && url.search === window.location.search) return; // same page / hash link
      start();
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);

  return (
    <div
      aria-hidden
      className="pointer-events-none fixed inset-x-0 top-0 z-[100] h-[3px]"
      style={{ opacity: visible ? 1 : 0, transition: "opacity 300ms ease" }}
    >
      <div
        className="h-full rounded-r-full bg-[linear-gradient(90deg,#0a7cff,#8b5cff,#ff4f8b)] shadow-[0_0_12px_rgb(139_92_255/0.8),0_0_4px_rgb(10_124_255/0.8)]"
        style={{ width: `${progress}%`, transition: "width 260ms ease-out" }}
      />
    </div>
  );
}

export function TopLoader() {
  return (
    <Suspense fallback={null}>
      <Bar />
    </Suspense>
  );
}
