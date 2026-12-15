"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, UserRoundCheck } from "lucide-react";
import { toast } from "@/lib/toast";
import type { Lang } from "@/lib/i18n";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { assignConversationAction } from "@/server/actions/inbox";

const NONE = "__none__";

/** Thread header: who on the team is handling this chat. */
export function AssignChatSelect({
  conversationId,
  assigneeId,
  members,
  currentUserId,
  lang,
}: {
  conversationId: string;
  assigneeId: string | null;
  members: { id: string; name: string }[];
  currentUserId: string;
  lang: Lang;
}) {
  const bn = lang === "bn";
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  function change(value: string) {
    const next = value === NONE ? null : value;
    if (next === assigneeId) return;
    startTransition(async () => {
      const result = await assignConversationAction({ conversationId, assigneeId: next });
      if (result.ok) {
        toast.success(result.message ?? (bn ? "সেভ হয়েছে" : "Saved"));
        router.refresh();
      } else {
        toast.error(result.message);
      }
    });
  }

  return (
    <Select value={assigneeId ?? NONE} onValueChange={change} disabled={pending}>
      <SelectTrigger className="h-8 w-auto min-w-[8.5rem] max-w-[12rem] gap-1.5 text-xs" aria-label={bn ? "চ্যাট অ্যাসাইন" : "Assign chat"}>
        {pending ? <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" /> : <UserRoundCheck className="h-3.5 w-3.5 shrink-0" />}
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={NONE}>{bn ? "অ্যাসাইন করা নেই" : "Unassigned"}</SelectItem>
        {members.map((m) => (
          <SelectItem key={m.id} value={m.id}>
            {m.id === currentUserId ? (bn ? `আমি (${m.name})` : `Me (${m.name})`) : m.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
