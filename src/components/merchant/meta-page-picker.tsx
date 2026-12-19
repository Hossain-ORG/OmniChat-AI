"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, Check, Coins, Link2Off, Loader2, X } from "lucide-react";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { localDigits } from "@/lib/i18n";
import { toast } from "@/lib/toast";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { FacebookIcon, InstagramIcon } from "@/components/shared/brand-icons";
import { cancelMetaPageSelectionAction, connectSelectedMetaPagesAction } from "@/server/actions/channels";
import type { Lang } from "@/lib/i18n";
import { cn } from "@/lib/utils";

export interface PickableMetaPage {
  id: string;
  name: string;
  pictureUrl: string | null;
  alreadyConnected: boolean;
  /** Connected to another account: it must be removed there first (one page = one account). */
  connectedElsewhere: boolean;
  /** Its linked Instagram is connected to another account (the Page itself can still be connected). */
  instagramElsewhere: boolean;
  /** Connecting it removes this business's remaining welcome free credits. */
  costsCredits: boolean;
  instagram: { id: string; username: string | null } | null;
}

export function MetaPagePicker({ pages, creditRisk = 0, lang = "en" }: { pages: PickableMetaPage[]; creditRisk?: number; lang?: Lang }) {
  const bn = lang === "bn";
  const router = useRouter();
  const [selected, setSelected] = useState<string[]>(() =>
    pages.filter((p) => p.alreadyConnected && !p.connectedElsewhere).map((p) => p.id),
  );
  const [pending, startTransition] = useTransition();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const risky = creditRisk > 0 && pages.some((p) => p.costsCredits && selected.includes(p.id));

  function toggle(page: PickableMetaPage) {
    if (page.connectedElsewhere) {
      toast.error(
        bn
          ? "এই পেজটি অন্য একটি অ্যাকাউন্টে কানেক্ট আছে। আগে ওখান থেকে রিমুভ করুন, তারপর এখানে কানেক্ট করুন।"
          : "This page is connected to another account. Remove it there first, then connect it here.",
      );
      return;
    }
    const id = page.id;
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  function handleConnect() {
    if (selected.length === 0) {
      toast.error(bn ? "কমপক্ষে ১টি Facebook Page সিলেক্ট করুন।" : "Select at least one Facebook Page.");
      return;
    }
    // Free credits would be cut: say so first and connect only after they agree.
    if (risky) {
      setConfirmOpen(true);
      return;
    }
    connect(false);
  }

  function connect(acceptCreditLoss: boolean) {
    startTransition(async () => {
      const res = await connectSelectedMetaPagesAction({ pageIds: selected, acceptCreditLoss });
      setConfirmOpen(false);
      if (res.ok) {
        toast.success(res.message ?? (bn ? "কানেক্ট হয়েছে!" : "Connected!"));
        router.replace("/dashboard/channels");
        router.refresh();
      } else {
        toast.error(res.message);
      }
    });
  }

  function handleCancel() {
    startTransition(async () => {
      await cancelMetaPageSelectionAction();
      router.replace("/dashboard/channels");
      router.refresh();
    });
  }

  return (
    <Card className="border-indigo-500/40 bg-gradient-to-br from-indigo-500/15 via-card to-card">
      <CardHeader>
        <div className="flex items-center justify-between gap-3">
          <div>
            <Badge variant="brand">{bn ? "ধাপ ২ / ২" : "Step 2 of 2"}</Badge>
            <CardTitle className="mt-2 text-lg text-white">
              {bn ? "কানেক্ট করার জন্য Facebook পেজ সিলেক্ট করুন" : "Select Facebook Page(s) to Connect"}
            </CardTitle>
            <CardDescription>
              {bn
                ? "আপনার যে পেজগুলোতে AI বট চালু করতে চান শুধু সেগুলো টিক দিন।"
                : "Tick only the Pages where you want the AI assistant to reply."}
            </CardDescription>
          </div>
          <Button type="button" variant="ghost" size="icon" onClick={handleCancel} disabled={pending} aria-label={bn ? "বাছাই বাতিল" : "Cancel selection"}>
            <X className="h-4 w-4" />
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-2.5 sm:grid-cols-2">
          {pages.map((page) => {
            const isChecked = selected.includes(page.id);
            return (
              <button
                key={page.id}
                type="button"
                disabled={pending}
                aria-disabled={page.connectedElsewhere}
                onClick={() => toggle(page)}
                className={cn(
                  "flex items-center justify-between gap-3 rounded-xl border p-3.5 text-left transition-colors",
                  page.connectedElsewhere
                    ? "cursor-not-allowed border-white/10 bg-black/25 opacity-60"
                    : isChecked
                      ? "border-indigo-500 bg-indigo-500/15"
                      : "border-white/10 bg-black/25 hover:border-white/25",
                )}
              >
                <div className="flex min-w-0 items-center gap-3">
                  {page.pictureUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={page.pictureUrl} alt="" className="h-9 w-9 shrink-0 rounded-full object-cover" />
                  ) : (
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-sky-500/20 text-sky-300">
                      <FacebookIcon className="h-4 w-4" />
                    </span>
                  )}
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-white">{page.name}</p>
                    <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
                      <span>ID {page.id}</span>
                      {page.instagram && (
                        <span className="inline-flex items-center gap-1 text-fuchsia-300">
                          <InstagramIcon className="h-3 w-3" />
                          {page.instagram.username ? `@${page.instagram.username}` : "Instagram"}
                        </span>
                      )}
                    </div>
                    {page.connectedElsewhere ? (
                      <p className="mt-1 flex items-start gap-1 text-[11px] text-rose-300">
                        <Link2Off className="mt-0.5 h-3 w-3 shrink-0" />
                        {bn ? "অন্য অ্যাকাউন্টে কানেক্ট আছে। আগে ওখান থেকে রিমুভ করুন।" : "Connected to another account. Remove it there first."}
                      </p>
                    ) : (
                      <>
                        {page.instagramElsewhere && (
                          <p className="mt-1 flex items-start gap-1 text-[11px] text-amber-300">
                            <Link2Off className="mt-0.5 h-3 w-3 shrink-0" />
                            {bn ? "Instagram অন্য অ্যাকাউন্টে আছে, শুধু Facebook পেজ কানেক্ট হবে।" : "Its Instagram is in another account; only the Facebook Page connects."}
                          </p>
                        )}
                        {page.costsCredits && (
                          <p className="mt-1 flex items-start gap-1 text-[11px] text-amber-300">
                            <Coins className="mt-0.5 h-3 w-3 shrink-0" />
                            {bn ? "আগে অন্য অ্যাকাউন্টে ফ্রি ক্রেডিট পেয়েছে" : "Already got free credits in another account"}
                          </p>
                        )}
                      </>
                    )}
                  </div>
                </div>
                <span
                  className={cn(
                    "flex h-5 w-5 shrink-0 items-center justify-center rounded border transition-colors",
                    isChecked ? "border-indigo-500 bg-indigo-600 text-white" : "border-white/25 bg-transparent",
                  )}
                >
                  {isChecked && <Check className="h-3.5 w-3.5" />}
                </span>
              </button>
            );
          })}
        </div>

        {risky && (
          <div className="flex items-start gap-2.5 rounded-xl border border-amber-400/30 bg-amber-400/10 p-3 text-sm">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
            <p>
              {bn
                ? `সিলেক্ট করা একটি পেজ আগে অন্য অ্যাকাউন্টে ফ্রি ক্রেডিট পেয়েছিল। কানেক্ট করলে এই ব্যবসার ${localDigits(creditRisk, lang)}টি ফ্রি ক্রেডিট কেটে নেওয়া হবে।`
                : `A selected page already got free credits in another account. Connecting it removes ${creditRisk} free credits from this business.`}
            </p>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
          <Button type="button" variant="outline" onClick={handleCancel} disabled={pending}>
            {bn ? "বাতিল" : "Cancel"}
          </Button>
          <Button type="button" onClick={handleConnect} disabled={pending || selected.length === 0}>
            {pending && <Loader2 className="h-4 w-4 animate-spin" />}
            {bn
              ? `সিলেক্ট করা (${selected.length}) পেজ কানেক্ট করুন`
              : `Connect ${selected.length > 0 ? `(${selected.length})` : ""} Selected Page${selected.length === 1 ? "" : "s"}`}
          </Button>
        </div>
      </CardContent>
      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        destructive
        pending={pending}
        onConfirm={() => connect(true)}
        title={bn ? "ফ্রি ক্রেডিট কেটে নেওয়া হবে" : "Free credits will be removed"}
        description={
          bn
            ? `এই পেজ আগে অন্য একটি অ্যাকাউন্টে ফ্রি ক্রেডিট পেয়েছিল। একটি পেজে ফ্রি ক্রেডিট একবারই দেওয়া হয়, তাই কানেক্ট করলে এই ব্যবসার ${localDigits(creditRisk, lang)}টি ফ্রি ক্রেডিট কেটে নেওয়া হবে। কেনা (পেইড) ক্রেডিট কাটা হবে না।`
            : `This page already got free credits in another account. Free credits are given once per page, so connecting it removes ${creditRisk} free credits from this business. Paid credits are not touched.`
        }
        confirmLabel={bn ? "বুঝেছি, কানেক্ট করুন" : "I understand, connect"}
        cancelLabel={bn ? "ফিরে যান" : "Cancel"}
      />
    </Card>
  );
}
