"use client";

import { useEffect, useRef } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";

const MESSAGES: Record<string, string> = {
  google_not_configured: "Google sign-in is not configured on this server.",
  google_cancelled: "Google sign-in was cancelled.",
  google_failed: "Google sign-in failed. Please try again.",
  google_invalid_response: "Google returned an invalid response. Please try again.",
  google_state_mismatch: "Your sign-in session expired. Please try again.",
  google_email_unverified: "Your Google email address is not verified.",
  no_workspace: "Your account is not linked to a workspace yet.",
};

/** Shows a toast for ?error=... set by the OAuth callback, then cleans the URL. */
export function AuthErrorToast() {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const shown = useRef(false);

  useEffect(() => {
    const code = params.get("error");
    if (!code || shown.current) return;
    shown.current = true;
    toast.error(MESSAGES[code] ?? "Sign-in failed. Please try again.");
    router.replace(pathname);
  }, [params, router, pathname]);

  return null;
}
