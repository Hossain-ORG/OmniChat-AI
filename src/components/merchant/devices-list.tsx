"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { LogOut, Monitor, MonitorSmartphone, Smartphone } from "lucide-react";
import { toast } from "@/lib/toast";
import { localDigits, type Lang } from "@/lib/i18n";
import { formatDateTime } from "@/lib/utils";
import { revokeOtherSessionsAction, revokeSessionAction } from "@/server/actions/account";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export interface DeviceRow {
  id: string;
  browser: string;
  os: string;
  mobile: boolean;
  ip: string | null;
  createdAt: string;
  lastSeenAt: string;
  current: boolean;
}

/** Account → Devices: where this account is signed in, with log out per device and for all others. */
export function DevicesList({ devices: loaded, lang = "en" }: { devices: DeviceRow[]; lang?: Lang }) {
  const bn = lang === "bn";
  const router = useRouter();
  const [target, setTarget] = useState<DeviceRow | "others" | null>(null);
  const [busy, setBusy] = useState(false);
  // Logged-out devices leave the list at once, without waiting for the page to reload its data.
  const [gone, setGone] = useState<ReadonlySet<string>>(() => new Set());
  const devices = loaded.filter((d) => !gone.has(d.id));
  const others = devices.filter((d) => !d.current).length;

  const name = (d: DeviceRow) =>
    [d.browser, d.os].filter(Boolean).join(" · ") || (bn ? "অজানা ব্রাউজার" : "Unknown browser");

  async function confirm() {
    if (!target) return;
    setBusy(true);
    try {
      const res = target === "others" ? await revokeOtherSessionsAction() : await revokeSessionAction(target.id);
      if (res.ok) {
        toast.success(res.message);
        const ids = target === "others" ? devices.filter((d) => !d.current).map((d) => d.id) : [target.id];
        setGone((prev) => new Set([...prev, ...ids]));
      } else toast.error(res.message);
      setTarget(null);
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-3">
      <ul className="space-y-2.5">
        {devices.map((d) => {
          const Icon = d.mobile ? Smartphone : Monitor;
          return (
            <li
              key={d.id}
              className="flex flex-wrap items-center gap-3 rounded-xl border border-white/[0.07] bg-white/[0.02] p-3 sm:flex-nowrap"
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-white/[0.05] text-slate-300">
                <Icon className="h-5 w-5" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2 text-sm font-medium text-white">
                  {name(d)}
                  {d.current && <Badge variant="success">{bn ? "এই ডিভাইস" : "This device"}</Badge>}
                </div>
                <p className="text-xs text-muted-foreground">
                  {bn ? "সর্বশেষ সক্রিয়" : "Last active"}: {formatDateTime(new Date(d.lastSeenAt))}
                  {" · "}
                  {bn ? "লগইন" : "Signed in"}: {formatDateTime(new Date(d.createdAt))}
                  {d.ip ? ` · IP ${d.ip}` : ""}
                </p>
              </div>
              {!d.current && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="h-8 gap-1.5 text-rose-400 hover:bg-rose-500/10 hover:text-rose-300"
                  onClick={() => setTarget(d)}
                >
                  <LogOut className="h-3.5 w-3.5" />
                  {bn ? "লগআউট" : "Log out"}
                </Button>
              )}
            </li>
          );
        })}
      </ul>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/[0.07] p-3">
        <p className="max-w-xl text-xs text-muted-foreground">
          {bn
            ? "অচেনা কোনো ডিভাইস দেখলে সেটা লগআউট করে পাসওয়ার্ড বদলে নিন। এই তালিকা চালুর আগের কিছু পুরনো লগইন এখানে নাও দেখা যেতে পারে, \"অন্য সব ডিভাইস লগআউট\" সেগুলোও বন্ধ করে দেয়।"
            : "If you see a device you don't know, log it out and change your password. Some logins from before this list may not show here; \"Log out all other devices\" ends those too."}
        </p>
        <Button type="button" variant="outline" className="gap-1.5 text-rose-300" onClick={() => setTarget("others")}>
          <LogOut className="h-4 w-4" />
          {bn ? "অন্য সব ডিভাইস লগআউট" : "Log out all other devices"}
        </Button>
      </div>

      <ConfirmDialog
        open={target !== null}
        onOpenChange={(o) => !o && setTarget(null)}
        destructive
        pending={busy}
        title={
          target === "others"
            ? bn
              ? "অন্য সব ডিভাইস লগআউট করবেন?"
              : "Log out all other devices?"
            : bn
              ? "এই ডিভাইস লগআউট করবেন?"
              : "Log out this device?"
        }
        description={
          target === "others"
            ? bn
              ? `এই ডিভাইস ছাড়া বাকি সব জায়গা${others > 0 ? ` (${localDigits(others, "bn")}টি দেখা যাচ্ছে)` : ""} থেকে সঙ্গে সঙ্গে লগআউট হবে। সেখানে আবার লগইন করতে হবে।`
              : `Every other place${others > 0 ? ` (${others} listed)` : ""} is signed out at once. They'll need to log in again.`
            : target
              ? bn
                ? `${name(target)}${target.ip ? ` (IP ${target.ip})` : ""} সঙ্গে সঙ্গে লগআউট হবে।`
                : `${name(target)}${target.ip ? ` (IP ${target.ip})` : ""} is signed out at once.`
              : undefined
        }
        confirmLabel={bn ? "লগআউট করুন" : "Log out"}
        onConfirm={confirm}
      />
    </div>
  );
}

/** The Devices tab: a card around DevicesList (Account page and Super Admin account page). */
export function DevicesCard({ devices, lang = "en" }: { devices: DeviceRow[]; lang?: Lang }) {
  const bn = lang === "bn";
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <MonitorSmartphone className="h-4 w-4 text-[#7db4ff]" /> {bn ? "যেসব ডিভাইসে লগইন আছে" : "Where you're signed in"}
        </CardTitle>
        <CardDescription>
          {bn
            ? "গত ৩০ দিনে যেসব ব্রাউজার বা ডিভাইস থেকে এই অ্যাকাউন্টে লগইন আছে। যেকোনোটা এখান থেকে লগআউট করে দিতে পারেন।"
            : "Browsers and devices signed in to this account in the last 30 days. You can log any of them out here."}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <DevicesList devices={devices} lang={lang} />
      </CardContent>
    </Card>
  );
}
