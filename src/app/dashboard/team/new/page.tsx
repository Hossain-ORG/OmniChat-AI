import Link from "next/link";
import { requireOwner } from "@/lib/auth";
import { getI18n, pageTitle } from "@/lib/i18n-server";
import { localDigits } from "@/lib/i18n";
import { moderatorLimit, moderatorSeatsUsed } from "@/lib/team";
import { PageHeader } from "@/components/shared/page-header";
import { MemberEditorForm } from "@/components/team/member-editor-form";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

export const dynamic = "force-dynamic";
export const generateMetadata = pageTitle("Add moderator", "মডারেটর যোগ করুন");

export default async function NewModeratorPage() {
  const [{ workspace }, { lang }] = await Promise.all([requireOwner(), getI18n()]);
  const bn = lang === "bn";
  const [used, limit] = await Promise.all([moderatorSeatsUsed(workspace.id), moderatorLimit(workspace.id)]);
  const full = used >= limit;

  return (
    <div className="animate-fade-up mx-auto max-w-6xl space-y-5">
      <PageHeader
        backHref="/dashboard/team"
        backLabel={bn ? "টিম" : "Team"}
        eyebrow={bn ? "টিম" : "Team"}
        title={bn ? "মডারেটর যোগ করুন" : "Add a moderator"}
        description={
          bn
            ? `ইমেইলে একটি ইনভাইট লিংক যাবে। যেসব অংশ চালু করবেন, মডারেটর শুধু সেগুলোই দেখতে ও চালাতে পারবেন। (${localDigits(used, lang)}/${localDigits(limit, lang)} সিট ব্যবহৃত)`
            : `We'll create an invite link. The moderator can only see and use the sections you turn on. (${used}/${limit} seats used)`
        }
      />
      {full ? (
        <Card>
          <CardContent className="space-y-4 p-6 text-center">
            <p className="text-sm text-muted-foreground">
              {bn
                ? `সর্বোচ্চ ${localDigits(limit, lang)} জন মডারেটর রাখা যায় (পেন্ডিং ইনভাইটসহ)। নতুন কাউকে যোগ করতে আগে কাউকে সরান বা একটি ইনভাইট বাতিল করুন।`
                : `You can have at most ${limit} moderators, pending invites included. Remove someone or revoke an invite first.`}
            </p>
            <Button asChild>
              <Link href="/dashboard/team">{bn ? "টিম পেজে ফিরুন" : "Back to team"}</Link>
            </Button>
          </CardContent>
        </Card>
      ) : (
        <MemberEditorForm lang={lang} />
      )}
    </div>
  );
}
