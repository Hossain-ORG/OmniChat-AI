"use client";

import { useEffect, useRef } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { toast } from "@/lib/toast";
import type { Lang } from "@/lib/i18n";

const MESSAGES: Record<string, { bn: string; en: string }> = {
  google_not_configured: {
    bn: "এই সার্ভারে Google সাইন-ইন কনফিগার করা নেই।",
    en: "Google sign-in is not configured on this server.",
  },
  google_cancelled: {
    bn: "Google সাইন-ইন বাতিল করা হয়েছে।",
    en: "Google sign-in was cancelled.",
  },
  google_failed: {
    bn: "Google সাইন-ইন ব্যর্থ হয়েছে। আবার চেষ্টা করুন।",
    en: "Google sign-in failed. Please try again.",
  },
  google_invalid_response: {
    bn: "Google থেকে সঠিক উত্তর পাওয়া যায়নি। আবার চেষ্টা করুন।",
    en: "Google returned an invalid response. Please try again.",
  },
  google_state_mismatch: {
    bn: "সাইন-ইন সেশন মেয়াদোত্তীর্ণ হয়েছে। আবার চেষ্টা করুন।",
    en: "Your sign-in session expired. Please try again.",
  },
  google_email_unverified: {
    bn: "আপনার Google ইমেইল ঠিকানা ভেরিফাই করা নয়।",
    en: "Your Google email address is not verified.",
  },
  no_workspace: {
    bn: "আপনি এখনো কোনো টিমে নেই। ব্যবসার মালিকের পাঠানো ইনভাইট লিংক খুলে যোগ দিন।",
    en: "You\'re not on any team yet. Open the invite link the business owner sent you.",
  },
};

/** Shows a toast for ?error=... set by the OAuth callback, then cleans the URL. */
export function AuthErrorToast({ lang = "bn" }: { lang?: Lang }) {
  const bn = lang === "bn";
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const shown = useRef(false);

  useEffect(() => {
    const code = params.get("error");
    if (!code || shown.current) return;
    shown.current = true;
    const entry = MESSAGES[code];
    toast.error(entry ? (bn ? entry.bn : entry.en) : bn ? "সাইন-ইন ব্যর্থ হয়েছে। আবার চেষ্টা করুন।" : "Sign-in failed. Please try again.");
    router.replace(pathname);
  }, [bn, params, router, pathname]);

  return null;
}
