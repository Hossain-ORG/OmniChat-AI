"use client";

import { useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "@/lib/toast";
import type { Lang } from "@/lib/i18n";

const ERROR_MESSAGES: Record<string, { en: string; bn: string }> = {
  meta_too_many_pages: {
    en: "Your Facebook account manages too many Pages to list at once. In the Facebook dialog, choose only the Pages you want to connect.",
    bn: "আপনার Facebook অ্যাকাউন্টে একসাথে দেখানোর জন্য অনেক বেশি পেজ আছে। Facebook-এর পেজ বাছাইয়ের ধাপে শুধু যেগুলো কানেক্ট করতে চান সেগুলো সিলেক্ট করুন।",
  },
  meta_not_configured: {
    en: "META_APP_ID and META_APP_SECRET are not configured on this server.",
    bn: "সার্ভারে META_APP_ID এবং META_APP_SECRET সেট করা নেই।",
  },
  meta_cancelled: {
    en: "Facebook connection was cancelled.",
    bn: "Facebook কানেকশন বাতিল করা হয়েছে।",
  },
  meta_state_mismatch: {
    en: "Security check expired. Please click Continue with Facebook again.",
    bn: "সিকিউরিটি সেশন শেষ হয়েছে। অনুগ্রহ করে আবার Continue with Facebook-এ ক্লিক করুন।",
  },
  meta_invalid_response: {
    en: "Invalid response received from Facebook.",
    bn: "Facebook থেকে সঠিক তথ্য পাওয়া যায়নি।",
  },
  meta_no_pages: {
    en: "No Facebook Pages were found on your account. Make sure you are an admin of at least one Page.",
    bn: "আপনার অ্যাকাউন্টে কোনো Facebook Page পাওয়া যায়নি। আপনি পেজের অ্যাডমিন কিনা নিশ্চিত করুন।",
  },
  meta_failed: {
    en: "Could not connect to Facebook. Please try again.",
    bn: "Facebook-এর সাথে কানেক্ট করা যায়নি। আবার চেষ্টা করুন।",
  },
  instagram_not_configured: {
    en: "INSTAGRAM_APP_ID and INSTAGRAM_APP_SECRET are not configured on this server.",
    bn: "সার্ভারে INSTAGRAM_APP_ID এবং INSTAGRAM_APP_SECRET সেট করা নেই।",
  },
  instagram_cancelled: {
    en: "Instagram connection was cancelled.",
    bn: "Instagram কানেকশন বাতিল করা হয়েছে।",
  },
  instagram_already_connected: {
    en: "This Instagram account is connected to another account. An account can be in one business at a time. Remove it there first, then connect it here.",
    bn: "এই Instagram অ্যাকাউন্টটি অন্য একটি অ্যাকাউন্টে কানেক্ট আছে। একটি অ্যাকাউন্ট একসাথে একটি ব্যবসাতেই থাকতে পারে। আগে ওখান থেকে রিমুভ করুন, তারপর এখানে কানেক্ট করুন।",
  },
  instagram_failed: {
    en: "Could not connect to Instagram. Make sure your account is Business/Creator and Instagram OAuth redirect URI is configured.",
    bn: "Instagram-এর সাথে কানেক্ট করা যায়নি। অ্যাকাউন্টটি Business/Creator কিনা এবং Meta App-এ Redirect URI সেট করা আছে কিনা দেখুন।",
  },
  no_workspace: {
    en: "No active workspace found.",
    bn: "কোনো অ্যাক্টিভ ওয়ার্কস্পেস পাওয়া যায়নি।",
  },
};

export function ChannelsToast({ lang = "en" }: { lang?: Lang }) {
  const bn = lang === "bn";
  const searchParams = useSearchParams();
  const router = useRouter();

  useEffect(() => {
    const connected = searchParams.get("connected");
    const error = searchParams.get("error");
    if (!connected && !error) return;

    if (connected) {
      const count = Number(connected);
      toast.success(
        count > 0
          ? bn
            ? `${count}টি চ্যানেল কানেক্ট ও ওয়েবহুক চালু হয়েছে!`
            : `${count} channel(s) connected & webhook activated automatically!`
          : bn
            ? "Facebook কানেক্ট সম্পন্ন হয়েছে।"
            : "Facebook connected. Your existing channels are up to date.",
      );
    } else if (error) {
      const msg = ERROR_MESSAGES[error];
      toast.error(msg ? (bn ? msg.bn : msg.en) : bn ? "চ্যানেল কানেক্ট করা যায়নি।" : "Could not connect channel.");
    }
    router.replace("/dashboard/channels");
  }, [searchParams, router, bn]);

  return null;
}
