"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { LogOut } from "lucide-react";
import { toast } from "@/lib/toast";
import type { Lang } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { leaveWorkspaceAction } from "@/server/actions/team";

/** For moderators: leave this business's team. Owners never see it. */
export function LeaveTeamButton({ workspaceId, workspaceName, lang }: { workspaceId: string; workspaceName: string; lang: Lang }) {
  const bn = lang === "bn";
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);

  async function leave() {
    setPending(true);
    const result = await leaveWorkspaceAction({ workspaceId });
    setPending(false);
    if (!result.ok) {
      toast.error(result.message);
      return;
    }
    toast.success(result.message ?? (bn ? "টিম ছেড়েছেন" : "You left the team"));
    setOpen(false);
    router.push(result.data?.redirectTo ?? "/dashboard");
    router.refresh();
  }

  return (
    <>
      <Button variant="outline" className="w-full text-rose-300 hover:text-rose-200 sm:w-auto" onClick={() => setOpen(true)}>
        <LogOut /> {bn ? "এই টিম ছাড়ুন" : "Leave this team"}
      </Button>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        destructive
        pending={pending}
        onConfirm={leave}
        title={bn ? "টিম ছাড়বেন?" : "Leave the team?"}
        description={
          bn
            ? `${workspaceName}-এর ড্যাশবোর্ডে আর ঢুকতে পারবেন না। আবার যোগ দিতে মালিকের কাছ থেকে নতুন ইনভাইট লাগবে।`
            : `You will lose access to ${workspaceName}. To come back you'll need a new invite from the owner.`
        }
        confirmLabel={bn ? "হ্যাঁ, ছাড়ুন" : "Yes, leave"}
        cancelLabel={bn ? "ফিরে যান" : "Cancel"}
      />
    </>
  );
}
