"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Unplug } from "lucide-react";
import { toast } from "@/lib/toast";
import type { Lang } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { adminDisconnectChannelAction } from "@/server/actions/admin";

/** Support: free a Facebook Page / Instagram account stuck in someone else's business (one page = one business). */
export function AdminChannelRemove({ channelId, name, lang }: { channelId: string; name: string; lang: Lang }) {
  const bn = lang === "bn";
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);

  async function confirm() {
    setPending(true);
    const res = await adminDisconnectChannelAction({ channelId });
    setPending(false);
    if (!res.ok) {
      toast.error(res.message);
      return;
    }
    toast.success(res.message ?? "OK");
    setOpen(false);
    router.refresh();
  }

  return (
    <>
      <Button
        variant="ghost"
        size="icon"
        className="h-7 w-7 text-rose-300 hover:bg-rose-500/15 hover:text-rose-200"
        title={bn ? "ডিসকানেক্ট করুন" : "Disconnect"}
        onClick={() => setOpen(true)}
      >
        <Unplug className="h-3.5 w-3.5" />
      </Button>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        destructive
        pending={pending}
        onConfirm={confirm}
        title={bn ? `${name} ডিসকানেক্ট করবেন?` : `Disconnect ${name}?`}
        description={
          bn
            ? "পেজটি এই ব্যবসা থেকে সরে যাবে, এখানকার এই পেজের চ্যাটগুলোও মুছে যাবে। এরপর পেজের আসল মালিক নিজের অ্যাকাউন্টে কানেক্ট করতে পারবেন। শুধু নিশ্চিত হলে করুন, যেমন পেজের মালিকানা যাচাই করার পর।"
            : "The page leaves this business and its chats here are deleted. The real page owner can then connect it to their own account. Only do this when sure, e.g. after checking who owns the page."
        }
        confirmLabel={bn ? "হ্যাঁ, ডিসকানেক্ট" : "Yes, disconnect"}
        cancelLabel={bn ? "বাতিল" : "Cancel"}
      />
    </>
  );
}
