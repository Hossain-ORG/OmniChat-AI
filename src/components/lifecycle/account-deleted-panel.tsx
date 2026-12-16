"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Clock, LifeBuoy, Loader2, RotateCcw, Sparkles } from "lucide-react";
import { toast } from "@/lib/toast";
import type { Lang } from "@/lib/i18n";
import type { DeletionPhase } from "@/lib/account-lifecycle";
import { formatDateTime } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { keepDeletedAction, restoreMyAccountAction, startFreshAction } from "@/server/actions/lifecycle";

export function AccountDeletedPanel({
  lang,
  email,
  phase,
  restoreUntil,
  purgeAt,
  supportEmail,
}: {
  lang: Lang;
  email: string;
  phase: DeletionPhase;
  restoreUntil: string;
  purgeAt: string;
  supportEmail: string | null;
}) {
  const bn = lang === "bn";
  const router = useRouter();
  const [pending, setPending] = useState<"restore" | "fresh" | null>(null);
  const [freshOpen, setFreshOpen] = useState(false);

  async function run(kind: "restore" | "fresh") {
    setPending(kind);
    const result = kind === "restore" ? await restoreMyAccountAction() : await startFreshAction();
    if (!result.ok) {
      setPending(null);
      setFreshOpen(false);
      toast.error(result.message);
      return;
    }
    toast.success(result.message ?? "OK");
    router.push(result.data?.redirectTo ?? "/dashboard");
    router.refresh();
  }

  return (
    <div className="space-y-4">
      <p className="break-all rounded-xl border bg-muted/40 px-4 py-3 text-sm text-muted-foreground">
        {bn ? "অ্যাকাউন্ট: " : "Account: "}
        <span className="font-medium text-foreground">{email}</span>
      </p>

      {phase === "self_restore" ? (
        <div className="rounded-2xl border border-emerald-400/30 bg-emerald-400/10 p-4">
          <p className="flex items-start gap-2 text-sm">
            <Clock className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
            {bn
              ? `${formatDateTime(new Date(restoreUntil))} পর্যন্ত এখান থেকে ফিরিয়ে আনতে পারবেন। আগের সব ডেটা আগের মতোই থাকবে, শুধু Facebook / Instagram পেজ আবার কানেক্ট করতে হবে।`
              : `You can restore it here until ${formatDateTime(new Date(restoreUntil))}. Your data is all still there; only Facebook / Instagram pages need connecting again.`}
          </p>
          <Button className="mt-4 h-11 w-full" onClick={() => run("restore")} disabled={pending !== null}>
            {pending === "restore" ? <Loader2 className="animate-spin" /> : <RotateCcw />}
            {bn ? "অ্যাকাউন্ট ফিরিয়ে আনুন" : "Restore my account"}
          </Button>
        </div>
      ) : (
        <>
          <div className="rounded-2xl border border-amber-400/30 bg-amber-400/10 p-4 text-sm">
            <p className="flex items-start gap-2">
              <LifeBuoy className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
              <span>
                {phase === "support_restore"
                  ? bn
                    ? `আগের ডেটা ফেরত চাইলে ${formatDateTime(new Date(purgeAt))}-এর আগে সাপোর্টে যোগাযোগ করুন${supportEmail ? ` (${supportEmail})` : ""}। এরপর সব স্থায়ীভাবে মুছে যাবে।`
                    : `To get the old data back, contact support${supportEmail ? ` (${supportEmail})` : ""} before ${formatDateTime(new Date(purgeAt))}. After that it is deleted for good.`
                  : bn
                    ? "আগের অ্যাকাউন্টের ডেটা মুছে ফেলার সময় হয়ে গেছে, তাই আর ফেরত আনা যাবে না।"
                    : "The old account's data is due to be deleted and can no longer be restored."}
              </span>
            </p>
          </div>
          <div className="rounded-2xl border p-4 text-sm">
            <p className="flex items-start gap-2">
              <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
              {bn
                ? "অথবা এই ইমেইল দিয়েই নতুন করে শুরু করুন। আগের অ্যাকাউন্টের সব ডেটা এখনই স্থায়ীভাবে মুছে যাবে। নতুন ব্যবসা খুলতে বা কোনো টিমে যোগ দিতে পারবেন, তবে ফ্রি ক্রেডিট আর পাবেন না।"
                : "Or start fresh with this email. The old account's data is deleted for good right now. You can open a new business or join a team, but free credits aren't given again."}
            </p>
            <Button variant="outline" className="mt-4 h-11 w-full" onClick={() => setFreshOpen(true)} disabled={pending !== null}>
              {bn ? "নতুন করে শুরু করুন" : "Start fresh"}
            </Button>
          </div>
        </>
      )}

      <form action={keepDeletedAction}>
        <Button type="submit" variant="ghost" className="w-full" disabled={pending !== null}>
          {bn ? "ডিলিটই থাক, বের হয়ে যান" : "Keep it deleted and leave"}
        </Button>
      </form>

      <ConfirmDialog
        open={freshOpen}
        onOpenChange={setFreshOpen}
        destructive
        pending={pending === "fresh"}
        onConfirm={() => run("fresh")}
        title={bn ? "আগের সব ডেটা মুছে নতুন করে শুরু করবেন?" : "Delete the old data and start fresh?"}
        description={
          bn
            ? "কাস্টমার, চ্যাট, অর্ডার, প্রোডাক্টসহ আগের অ্যাকাউন্টের সব কিছু স্থায়ীভাবে মুছে যাবে। এটা আর ফেরানো যাবে না।"
            : "Customers, chats, orders, products and everything else from the old account are deleted for good. This can't be undone."
        }
        confirmLabel={bn ? "হ্যাঁ, মুছে শুরু করুন" : "Yes, start fresh"}
        cancelLabel={bn ? "ফিরে যান" : "Cancel"}
      />
    </div>
  );
}
