"use client";

import { useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import type { Lang } from "@/lib/i18n";
import { Button } from "@/components/ui/button";

/*
 * The active business lives in a cookie shared by every tab. When one tab switches business, the others
 * still show the old one, and a save there would go to the new business. Tabs announce the business they
 * show; a tab that hears a different one is covered until it reloads.
 */

const CHANNEL = "oc-active-workspace";
const STORAGE_KEY = "oc-active-workspace";

export function announceWorkspace(workspaceId: string): void {
  try {
    const bc = new BroadcastChannel(CHANNEL);
    bc.postMessage(workspaceId);
    bc.close();
  } catch {
    // BroadcastChannel missing (very old browsers): the storage event below still works.
  }
  try {
    localStorage.setItem(STORAGE_KEY, `${workspaceId}:${Date.now()}`);
  } catch {
    // Storage blocked: nothing else to do.
  }
}

export function WorkspaceTabGuard({ workspaceId, lang }: { workspaceId: string; lang: Lang }) {
  const bn = lang === "bn";
  const [stale, setStale] = useState(false);

  useEffect(() => {
    setStale(false);
    announceWorkspace(workspaceId);

    const onOther = (id: string | null | undefined) => {
      if (id && id !== workspaceId) setStale(true);
    };
    let bc: BroadcastChannel | null = null;
    try {
      bc = new BroadcastChannel(CHANNEL);
      bc.onmessage = (e: MessageEvent) => onOther(typeof e.data === "string" ? e.data : null);
    } catch {
      bc = null;
    }
    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY && e.newValue) onOther(e.newValue.split(":")[0]);
    };
    window.addEventListener("storage", onStorage);
    return () => {
      bc?.close();
      window.removeEventListener("storage", onStorage);
    };
  }, [workspaceId]);

  if (!stale) return null;
  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm" role="alertdialog" aria-modal="true">
      <div className="w-full max-w-sm rounded-2xl border border-white/10 bg-[#0b0d14] p-5 text-center shadow-2xl">
        <p className="font-semibold text-white">{bn ? "অন্য ট্যাবে ব্যবসা বদলানো হয়েছে" : "You switched business in another tab"}</p>
        <p className="mt-2 text-sm text-slate-400">
          {bn
            ? "ভুল ব্যবসায় কিছু সেভ হওয়া এড়াতে এই পেজটি রিলোড করুন।"
            : "Reload this page so nothing is saved to the wrong business."}
        </p>
        <Button className="mt-4 w-full" onClick={() => window.location.assign("/dashboard")}>
          <RefreshCw /> {bn ? "রিলোড করুন" : "Reload"}
        </Button>
      </div>
    </div>
  );
}
