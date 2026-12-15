"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "@/lib/toast";
import type { Lang } from "@/lib/i18n";
import { acceptInviteAction } from "@/server/actions/team";

export function AcceptInviteButton({ token, lang, alreadyMember }: { token: string; lang: Lang; alreadyMember: boolean }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const bn = lang === "bn";

  async function accept() {
    setPending(true);
    const result = await acceptInviteAction({ token });
    if (result.ok) {
      toast.success(result.message ?? (bn ? "টিমে যোগ দিয়েছেন" : "You joined the team"));
      router.push(result.data?.redirectTo ?? "/dashboard");
      router.refresh();
      return;
    }
    toast.error(result.message);
    setPending(false);
  }

  return (
    <Button className="h-11 w-full" onClick={accept} disabled={pending}>
      {pending && <Loader2 className="animate-spin" />}
      {alreadyMember ? (bn ? "ড্যাশবোর্ডে যান" : "Open dashboard") : bn ? "ইনভাইট গ্রহণ করুন" : "Accept invite"}
    </Button>
  );
}
