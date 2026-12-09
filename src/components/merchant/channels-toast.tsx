"use client";

import { useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";

const ERROR_MESSAGES: Record<string, string> = {
  meta_not_configured: "META_APP_ID and META_APP_SECRET are not configured on this server.",
  meta_cancelled: "Facebook connection was cancelled.",
  meta_state_mismatch: "Security check expired. Please click Continue with Facebook again.",
  meta_invalid_response: "Invalid response received from Facebook.",
  meta_no_pages: "No Facebook Pages were found on your account. Make sure you are an admin of at least one Page.",
  meta_failed: "Could not connect to Facebook. Please try again.",
  no_workspace: "No active workspace found.",
};

export function ChannelsToast() {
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
          ? `${count} channel(s) connected & webhook activated automatically!`
          : "Facebook connected. Your existing channels are up to date.",
      );
    } else if (error) {
      toast.error(ERROR_MESSAGES[error] ?? "Could not connect channel.");
    }
    router.replace("/dashboard/channels");
  }, [searchParams, router]);

  return null;
}
