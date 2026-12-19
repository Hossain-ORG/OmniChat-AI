"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Ban, Mail, Phone } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { WhatsappIcon } from "@/components/shared/brand-icons";
import { waLink } from "@/lib/utils";
import { pick, type Lang } from "@/lib/i18n";

export interface SuspendedInfo {
  workspaceName: string;
  reason: string | null;
  whatsapp: string | null;
  email: string | null;
  phone: string | null;
}

/** wa.me wants digits only, with the country code (01XXXXXXXXX → 8801XXXXXXXXX). */

/** Shown on the login page when a suspended workspace's user is signed out or tries to sign in. */
export function SuspendedDialog({ info, lang }: { info: SuspendedInfo; lang: Lang }) {
  const t = (en: string, bn: string) => pick(lang, en, bn);
  const router = useRouter();
  const [open, setOpen] = useState(true);
  const hasContact = Boolean(info.whatsapp || info.email || info.phone);

  const onOpenChange = (next: boolean) => {
    setOpen(next);
    if (!next) router.replace("/login", { scroll: false });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader className="items-center text-center sm:text-center">
          <span className="mb-2 flex h-14 w-14 items-center justify-center rounded-full bg-rose-500/15 text-rose-300 ring-8 ring-rose-500/[0.06]">
            <Ban className="h-7 w-7" />
          </span>
          <DialogTitle className="text-xl">{t("Workspace suspended", "ওয়ার্কস্পেস সাসপেন্ড করা হয়েছে")}</DialogTitle>
          <DialogDescription className="text-[14.5px] leading-relaxed">
            {lang === "en" ? (
              <>
                An admin suspended the <span className="font-medium text-white">{info.workspaceName}</span> workspace, so you were logged out. You can’t log
                in while it is suspended.
              </>
            ) : (
              <>
                <span className="font-medium text-white">{info.workspaceName}</span> ওয়ার্কস্পেসটি অ্যাডমিন সাসপেন্ড করেছেন, তাই আপনাকে লগআউট করা হয়েছে। সাসপেন্ড
                থাকা অবস্থায় লগইন করা যাবে না।
              </>
            )}
          </DialogDescription>
        </DialogHeader>

        <div className="rounded-xl border border-rose-400/25 bg-rose-400/[0.07] p-4">
          <p className="text-xs font-semibold uppercase tracking-wider text-rose-200/80">{t("Reason for suspension", "সাসপেন্ডের কারণ")}</p>
          <p className="mt-1.5 whitespace-pre-line break-words text-[14.5px] leading-relaxed text-white">
            {info.reason?.trim() || t("No reason was given.", "কোনো কারণ উল্লেখ করা হয়নি।")}
          </p>
        </div>

        <div className="space-y-3">
          <p className="text-center text-sm leading-relaxed text-slate-300">
            {hasContact
              ? t("Contact the admin to restore the account:", "অ্যাকাউন্ট আবার চালু করতে অ্যাডমিনের সাথে যোগাযোগ করুন:")
              : t("Contact the admin to restore the account.", "অ্যাকাউন্ট আবার চালু করতে অ্যাডমিনের সাথে যোগাযোগ করুন।")}
          </p>
          {info.whatsapp && (
            <a
              href={waLink(info.whatsapp)}
              target="_blank"
              rel="noopener noreferrer"
              className="flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#25D366] text-[15px] font-semibold text-white transition-opacity hover:opacity-90"
            >
              <WhatsappIcon className="h-5 w-5" /> {t("Message on WhatsApp", "WhatsApp-এ মেসেজ দিন")}
            </a>
          )}
          {info.email && (
            <a
              href={`mailto:${info.email}?subject=${encodeURIComponent(`Workspace suspended: ${info.workspaceName}`)}`}
              className="flex h-11 w-full items-center justify-center gap-2 rounded-lg border border-white/15 bg-white/[0.04] text-[15px] font-medium text-white transition-colors hover:bg-white/[0.08]"
            >
              <Mail className="h-5 w-5 text-violet-300" /> {t("Send an email", "ইমেইল করুন")}
              <span className="truncate text-sm font-normal text-slate-400">({info.email})</span>
            </a>
          )}
          {!info.whatsapp && !info.email && info.phone && (
            <a
              href={`tel:${info.phone}`}
              className="flex h-11 w-full items-center justify-center gap-2 rounded-lg border border-white/15 bg-white/[0.04] text-[15px] font-medium text-white hover:bg-white/[0.08]"
            >
              <Phone className="h-5 w-5 text-sky-300" /> {t("Call", "কল করুন")}: {info.phone}
            </a>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
