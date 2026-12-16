import Link from "next/link";
import { Lock } from "lucide-react";
import { requireWorkspace } from "@/lib/auth";
import { getI18n, pageTitle } from "@/lib/i18n-server";
import { MODULE_LABELS, isModuleKey } from "@/lib/permissions";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

export const dynamic = "force-dynamic";
export const generateMetadata = pageTitle("No access", "অ্যাক্সেস নেই");

/** Where requireModule() / requireOwner() send a member who opens a page they can't use. */
export default async function NoAccessPage({ searchParams }: { searchParams: Promise<{ m?: string; v?: string }> }) {
  const [{ workspace }, { lang }, { m, v }] = await Promise.all([requireWorkspace(), getI18n(), searchParams]);
  const bn = lang === "bn";
  const label = isModuleKey(m) ? (bn ? MODULE_LABELS[m].bn : MODULE_LABELS[m].en) : m === "owner" ? (bn ? "টিম ও মালিকের সেটিংস" : "Team & owner settings") : null;

  return (
    <div className="animate-fade-up mx-auto max-w-lg pt-6 sm:pt-12">
      <Card>
        <CardContent className="flex flex-col items-center gap-4 p-6 text-center sm:p-8">
          <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-400/10 text-amber-300">
            <Lock className="h-6 w-6" />
          </span>
          <div className="space-y-2">
            <h1 className="text-xl font-semibold text-white">{bn ? "এই পেজের অনুমতি নেই" : "You don't have access to this page"}</h1>
            <p className="text-sm leading-relaxed text-muted-foreground">
              {v === "1" && label
                ? bn
                  ? `“${label}” অংশে ${workspace.name}-এ আপনার শুধু দেখার অনুমতি আছে, তাই এখানে কিছু যোগ বা বদল করা যাবে না।`
                  : `You have view-only access to “${label}” in ${workspace.name}, so you can't add or change anything here.`
                : label
                ? bn
                  ? `“${label}” অংশটি ${workspace.name}-এ আপনার জন্য চালু করা নেই।`
                  : `“${label}” is not turned on for you in ${workspace.name}.`
                : bn
                  ? `এই অংশটি ${workspace.name}-এ আপনার জন্য চালু করা নেই।`
                  : `This section is not turned on for you in ${workspace.name}.`}{" "}
              {bn ? "দরকার হলে ব্যবসার মালিককে অনুমতি দিতে বলুন।" : "Ask the business owner if you need it."}
            </p>
          </div>
          <Button asChild className="w-full sm:w-auto">
            <Link href="/dashboard">{bn ? "হোমে ফিরে যান" : "Back to home"}</Link>
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
