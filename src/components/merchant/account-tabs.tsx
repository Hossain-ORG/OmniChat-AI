"use client";

import { useState, type ReactNode } from "react";
import { useSearchParams } from "next/navigation";
import { BellRing, MonitorSmartphone, UserRound } from "lucide-react";
import type { Lang } from "@/lib/i18n";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

const TABS = ["profile", "notifications", "devices"] as const;
type Tab = (typeof TABS)[number];

/** Account page: Profile, Notifications and Devices. ?tab= opens one (links from other pages). */
export function AccountTabs({
  profile,
  notifications,
  devices,
  lang,
}: {
  profile: ReactNode;
  /** Left out on the Super Admin account page. */
  notifications?: ReactNode;
  devices: ReactNode;
  lang: Lang;
}) {
  const bn = lang === "bn";
  const searchParams = useSearchParams();
  const [tab, setTab] = useState<Tab>(() => {
    const t = searchParams.get("tab");
    if (t === "notifications" && !notifications) return "profile";
    return (TABS as readonly string[]).includes(t ?? "") ? (t as Tab) : "profile";
  });

  return (
    <Tabs
      value={tab}
      onValueChange={(v) => {
        setTab(v as Tab);
        // Keep the tab in the address so a reload or a shared link opens it.
        const url = new URL(window.location.href);
        url.searchParams.set("tab", v);
        window.history.replaceState(null, "", url);
      }}
      className="space-y-5"
    >
      <TabsList className={`grid h-auto w-full gap-1 ${notifications ? "grid-cols-3 sm:max-w-xl" : "grid-cols-2 sm:max-w-sm"}`}>
        <TabsTrigger value="profile" className="gap-1.5 py-2">
          <UserRound className="h-3.5 w-3.5" />
          {bn ? "প্রোফাইল" : "Profile"}
        </TabsTrigger>
        {notifications && (
          <TabsTrigger value="notifications" className="gap-1.5 py-2">
            <BellRing className="h-3.5 w-3.5" />
            {bn ? "নোটিফিকেশন" : "Notifications"}
          </TabsTrigger>
        )}
        <TabsTrigger value="devices" className="gap-1.5 py-2">
          <MonitorSmartphone className="h-3.5 w-3.5" />
          {bn ? "ডিভাইস" : "Devices"}
        </TabsTrigger>
      </TabsList>
      <TabsContent value="profile" className="mt-0">
        {profile}
      </TabsContent>
      {notifications && (
        <TabsContent value="notifications" className="mt-0">
          {notifications}
        </TabsContent>
      )}
      <TabsContent value="devices" className="mt-0">
        {devices}
      </TabsContent>
    </Tabs>
  );
}
