"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, CircleSlash, Clock, ExternalLink, Eye, EyeOff, Loader2, MessageSquare, Send, TriangleAlert, XCircle } from "lucide-react";
import { toast } from "@/lib/toast";
import type { ChannelType, CommentReplyStatus } from "@prisma/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ChannelBadge } from "@/components/shared/status-badges";
import { withTopLoader } from "@/components/shared/top-loader";
import type { Lang } from "@/lib/i18n";
import { replyCommentAction, setCommentHiddenAction } from "@/server/actions/comments";
import { hiddenReasonLabel } from "@/lib/comment-moderation";

export interface CommentViewData {
  id: string;
  authorName: string | null;
  postId: string | null;
  text: string;
  publicReply: string | null;
  inboxMessage: string | null;
  status: CommentReplyStatus;
  note: string | null;
  channelType: ChannelType;
  conversationId: string | null;
  createdAtText: string;
  hidden?: boolean;
  hiddenReason?: string | null;
}


function StatusBadge({ status, lang }: { status: CommentReplyStatus; lang: Lang }) {
  const bn = lang === "bn";
  switch (status) {
    case "REPLIED":
      return (
        <Badge variant="success">
          <CheckCircle2 /> {bn ? "রিপ্লাই হয়েছে" : "Replied"}
        </Badge>
      );
    case "PARTIAL":
      return (
        <Badge variant="warning">
          <TriangleAlert /> {bn ? "আংশিক পাঠানো" : "Partly sent"}
        </Badge>
      );
    case "FAILED":
      return (
        <Badge variant="destructive">
          <XCircle /> {bn ? "ব্যর্থ" : "Failed"}
        </Badge>
      );
    case "SKIPPED":
      return (
        <Badge variant="muted">
          <CircleSlash /> {bn ? "বাদ দেওয়া" : "Skipped"}
        </Badge>
      );
    default:
      return (
        <Badge variant="info">
          <Clock /> {bn ? "প্রসেসিং" : "Processing"}
        </Badge>
      );
  }
}

export function CommentViewButton({
  comment,
  lang = "en",
  readOnly = false,
}: {
  comment: CommentViewData;
  lang?: Lang;
  /** View-only comments access: no replies, no hide/unhide. */
  readOnly?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [publicReplyText, setPublicReplyText] = useState("");
  const [inboxMessageText, setInboxMessageText] = useState("");
  const [pending, startTransition] = useTransition();
  const router = useRouter();
  const bn = lang === "bn";
  const author = comment.authorName ?? (bn ? "অজানা" : "Unknown");

  const canReplyPublic = !comment.publicReply;
  const canReplyInbox = !comment.inboxMessage;
  const canReply = !readOnly && (canReplyPublic || canReplyInbox);
  const canModerate = !readOnly && (comment.channelType === "MESSENGER" || comment.channelType === "INSTAGRAM");

  function handleToggleHidden() {
    startTransition(async () => {
      const res = await withTopLoader(() => setCommentHiddenAction({ commentId: comment.id, hidden: !comment.hidden }));
      if (res.ok) {
        toast.success(res.message);
        setOpen(false);
        router.refresh();
      } else {
        toast.error(res.message);
      }
    });
  }

  function handleSendReply() {
    if (!publicReplyText.trim() && !inboxMessageText.trim()) {
      toast.error(bn ? "কমপক্ষে পাবলিক রিপ্লাই বা ইনবক্স মেসেজ লিখুন" : "Write a public reply or inbox message first");
      return;
    }

    startTransition(async () => {
      const res = await withTopLoader(() =>
        replyCommentAction({
          commentId: comment.id,
          publicReply: canReplyPublic ? publicReplyText.trim() : "",
          inboxMessage: canReplyInbox ? inboxMessageText.trim() : "",
        }),
      );
      if (res.ok) {
        toast.success(res.message);
        setPublicReplyText("");
        setInboxMessageText("");
        setOpen(false);
        router.refresh();
      } else {
        toast.error(res.message);
      }
    });
  }

  return (
    <>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        onClick={() => setOpen(true)}
        className="h-8 w-8 text-muted-foreground hover:bg-white/[0.06] hover:text-white"
        aria-label={bn ? "কমেন্টের বিস্তারিত দেখুন" : "View comment details"}
      >
        <Eye className="h-4 w-4" />
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="flex max-h-[90vh] max-w-xl flex-col gap-0 overflow-hidden p-0">
          <DialogHeader className="shrink-0 border-b border-white/[0.08] px-6 py-4 pr-12">
            <div className="flex flex-wrap items-center gap-2.5">
              <DialogTitle>{author}</DialogTitle>
              <StatusBadge status={comment.status} lang={lang} />
              <ChannelBadge type={comment.channelType} />
            </div>
            <DialogDescription>{comment.createdAtText}</DialogDescription>
          </DialogHeader>

          <div className="scrollbar-thin flex-1 space-y-4 overflow-y-auto px-6 py-5 text-sm">
            {comment.hidden && (
              <div className="flex items-start gap-2 rounded-xl border border-rose-400/30 bg-rose-400/10 p-3.5 text-xs text-rose-100">
                <EyeOff className="mt-0.5 h-4 w-4 shrink-0" />
                <span>
                  {bn
                    ? `এই কমেন্টটি হাইড করা আছে (${hiddenReasonLabel(comment.hiddenReason, bn)})। কমেন্টকারী ছাড়া আর কেউ দেখতে পাচ্ছে না।`
                    : `This comment is hidden (${hiddenReasonLabel(comment.hiddenReason, bn)}). Only the commenter can still see it.`}
                </span>
              </div>
            )}
            <div className="space-y-1.5 rounded-xl border border-white/[0.08] bg-white/[0.02] p-4">
              <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                {bn ? "কাস্টমারের কমেন্ট" : "Customer comment"}
              </p>
              <p className="whitespace-pre-wrap text-white">{comment.text}</p>
            </div>

            {comment.publicReply ? (
              <div className="space-y-1.5 rounded-xl border border-white/[0.08] bg-white/[0.02] p-4">
                <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                  {bn ? "পাবলিক রিপ্লাই" : "Public reply"}
                </p>
                <p className="whitespace-pre-wrap text-slate-200">{comment.publicReply}</p>
              </div>
            ) : readOnly ? null : (
              <div className="space-y-2 rounded-xl border border-white/[0.08] bg-white/[0.02] p-4">
                <Label htmlFor={`pub-${comment.id}`} className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                  {bn ? "পাবলিক রিপ্লাই পাঠান" : "Send public reply"}
                </Label>
                <Textarea
                  id={`pub-${comment.id}`}
                  value={publicReplyText}
                  onChange={(e) => setPublicReplyText(e.target.value)}
                  placeholder={bn ? "কমেন্টের নিচে পাবলিক রিপ্লাই লিখুন…" : "Write a public reply under this comment…"}
                />
              </div>
            )}

            {comment.inboxMessage ? (
              <div className="space-y-1.5 rounded-xl border border-white/[0.08] bg-white/[0.02] p-4">
                <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                  {bn ? "ইনবক্স মেসেজ" : "Inbox message"}
                </p>
                <p className="whitespace-pre-wrap text-slate-200">{comment.inboxMessage}</p>
              </div>
            ) : readOnly ? null : (
              <div className="space-y-2 rounded-xl border border-white/[0.08] bg-white/[0.02] p-4">
                <Label htmlFor={`dm-${comment.id}`} className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                  {bn ? "ইনবক্স মেসেজ পাঠান (ঐচ্ছিক)" : "Send inbox message (optional)"}
                </Label>
                <Textarea
                  id={`dm-${comment.id}`}
                  value={inboxMessageText}
                  onChange={(e) => setInboxMessageText(e.target.value)}
                  placeholder={bn ? "কাস্টমারের ইনবক্সে প্রাইভেট রিপ্লাই লিখুন…" : "Write a private reply to customer's inbox…"}
                />
              </div>
            )}

            {comment.note && (
              <div className="rounded-xl border border-white/[0.08] bg-white/[0.02] p-3.5 text-xs text-slate-300">
                <span className="font-medium text-muted-foreground">{bn ? "নোট: " : "Note: "}</span>
                {comment.note}
              </div>
            )}
          </div>

          <DialogFooter className="shrink-0 border-t border-white/[0.08] bg-background/95 px-6 py-4">
            <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={pending}>
              {bn ? "বন্ধ করুন" : "Close"}
            </Button>
            {canModerate && (
              <Button type="button" variant="outline" onClick={handleToggleHidden} disabled={pending}>
                {comment.hidden ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
                {comment.hidden ? (bn ? "আনহাইড করুন" : "Unhide") : bn ? "হাইড করুন" : "Hide"}
              </Button>
            )}
            {comment.postId && comment.channelType === "MESSENGER" && (
              <Button asChild variant="outline">
                <a href={`https://www.facebook.com/${comment.postId}`} target="_blank" rel="noreferrer">
                  <ExternalLink className="h-4 w-4" />
                  {bn ? "পোস্ট দেখুন" : "View post"}
                </a>
              </Button>
            )}
            {canReply && (
              <Button type="button" onClick={handleSendReply} disabled={pending || (!publicReplyText.trim() && !inboxMessageText.trim())}>
                {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                {bn ? "রিপ্লাই পাঠান" : "Send reply"}
              </Button>
            )}
            {comment.conversationId && (
              <Button asChild variant={canReply ? "outline" : "default"}>
                <Link href={`/dashboard/inbox?c=${comment.conversationId}`}>
                  <MessageSquare className="h-4 w-4" />
                  {bn ? "চ্যাট দেখুন" : "View chat"}
                </Link>
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
