import { canEditModule } from "@/lib/permissions";
import Link from "next/link";
import { after } from "next/server";
import { CheckCircle2, CircleSlash, Clock, EyeOff, MessageSquareText, TriangleAlert, XCircle } from "lucide-react";
import type { CommentReplyStatus, Prisma } from "@prisma/client";
import { requireModule } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { sendWorkspaceCommentNotification } from "@/lib/notifications";
import { getI18n, pageTitle } from "@/lib/i18n-server";
import { localDigits, type Lang } from "@/lib/i18n";
import { formatDateTime, formatNumber } from "@/lib/utils";
import { commentFilterSchema } from "@/lib/validations/admin";
import { PageHeader } from "@/components/shared/page-header";
import { StatCard, StatGrid } from "@/components/shared/stat-card";
import { EmptyState } from "@/components/shared/empty-state";
import { ChannelBadge } from "@/components/shared/status-badges";
import { UrlFilters } from "@/components/shared/url-filters";
import { LiveRefresh } from "@/components/shared/live-refresh";
import { Pagination } from "@/components/shared/pagination";
import { CommentViewButton } from "@/components/merchant/comment-view-button";
import { hiddenReasonLabel } from "@/lib/comment-moderation";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { TABLE_PAGE_SIZE as PAGE_SIZE } from "@/lib/pagination";

export const generateMetadata = pageTitle("Comments", "কমেন্ট");

function CommentStatusBadge({ status, lang }: { status: CommentReplyStatus; lang: Lang }) {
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

export default async function CommentsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const [{ workspace, access }, { lang }] = await Promise.all([requireModule("comments"), getI18n()]);
  const canEdit = canEditModule(access, "comments");
  const seen = await prisma.comment.updateMany({
    where: { workspaceId: workspace.id, seenByHuman: false },
    data: { seenByHuman: true },
  });
  if (seen.count > 0) after(() => sendWorkspaceCommentNotification(workspace.id));
  const bn = lang === "bn";
  const n = (v: number) => localDigits(formatNumber(v), lang);
  const filters = commentFilterSchema.parse(await searchParams);

  const where: Prisma.CommentWhereInput = {
    workspaceId: workspace.id,
    ...(filters.status ? { status: filters.status } : {}),
    ...(filters.channel ? { channel: { type: filters.channel } } : {}),
    ...(filters.hidden === "1" ? { hidden: true } : filters.hidden === "0" ? { hidden: false } : {}),
    ...(filters.q
      ? {
          OR: [
            { authorName: { contains: filters.q, mode: "insensitive" } },
            { text: { contains: filters.q, mode: "insensitive" } },
          ],
        }
      : {}),
  };

  const [comments, total, totalAll, repliedCount, hiddenCount, skippedOrFailedCount] = await Promise.all([
    prisma.comment.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: PAGE_SIZE,
      skip: (filters.page - 1) * PAGE_SIZE,
      include: { channel: { select: { type: true, name: true } } },
    }),
    prisma.comment.count({ where }),
    prisma.comment.count({ where: { workspaceId: workspace.id } }),
    prisma.comment.count({ where: { workspaceId: workspace.id, status: "REPLIED" } }),
    prisma.comment.count({ where: { workspaceId: workspace.id, hidden: true } }),
    prisma.comment.count({ where: { workspaceId: workspace.id, hidden: false, status: { in: ["SKIPPED", "FAILED", "PARTIAL"] } } }),
  ]);
  const off = !workspace.commentPublicReply && !workspace.commentInboxMessage;

  return (
    <div className="animate-fade-up space-y-5">
      <LiveRefresh events={["comments-changed"]} fallbackMs={15_000} />
      <PageHeader
        eyebrow={bn ? "সোশ্যাল" : "Social"}
        title={bn ? "কমেন্ট" : "Comments"}
        description={
          bn
            ? "আপনার Facebook ও Instagram পোস্টের কমেন্টগুলো। AI নাম ধরে কমেন্টে রিপ্লাই দেয় এবং ইনবক্সে বিস্তারিত পাঠায়।"
            : "Comments on your Facebook and Instagram posts. The AI replies under each one by name and sends the details to the person's inbox."
        }
      />

      <StatGrid cols={4}>
        <StatCard label={bn ? "মোট কমেন্ট" : "Total comments"} value={n(totalAll)} hint="Facebook & Instagram" icon={<MessageSquareText />} tone="violet" />
        <StatCard label={bn ? "সম্পূর্ণ রিপ্লাই" : "Fully replied"} value={n(repliedCount)} hint={bn ? "পাবলিক + ইনবক্স পাঠানো" : "Public + Inbox sent"} icon={<CheckCircle2 />} tone="emerald" />
        <StatCard label={bn ? "হাইড করা" : "Hidden"} value={n(hiddenCount)} hint={bn ? "খারাপ / স্প্যাম কমেন্ট" : "Abusive / spam comments"} icon={<EyeOff />} tone="rose" />
        <StatCard label={bn ? "বাদ / ব্যর্থ" : "Skipped / failed"} value={n(skippedOrFailedCount)} hint={bn ? "সাধারণ কমেন্ট, আংশিক বা এরর" : "Casual, partly sent or error"} icon={<CircleSlash />} tone={skippedOrFailedCount ? "amber" : "sky"} />
      </StatGrid>

      {off && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-400/30 bg-amber-400/10 px-4 py-3 text-sm text-amber-200">
          <span>{bn ? "কমেন্ট অটো-রিপ্লাই বন্ধ করা আছে।" : "Comment replies are turned off."}</span>
          <Button asChild size="sm" variant="outline">
            <Link href="/dashboard/settings">{bn ? "সেটিংস থেকে চালু করুন" : "Turn on in settings"}</Link>
          </Button>
        </div>
      )}
      <UrlFilters
        lang={lang}
        searchKey="q"
        searchPlaceholder={bn ? "কমেন্টকারী বা লেখা খুঁজুন…" : "Search commenter or text…"}
        filters={[
          {
            key: "status",
            label: bn ? "অবস্থা" : "Statuses",
            allLabel: bn ? "সব অবস্থা" : "All statuses",
            options: [
              { value: "REPLIED", label: bn ? "রিপ্লাই হয়েছে" : "Replied" },
              { value: "PARTIAL", label: bn ? "আংশিক পাঠানো" : "Partly sent" },
              { value: "FAILED", label: bn ? "ব্যর্থ" : "Failed" },
              { value: "SKIPPED", label: bn ? "বাদ দেওয়া" : "Skipped" },
            ],
          },
          {
            key: "hidden",
            label: bn ? "হাইড" : "Visibility",
            allLabel: bn ? "সব কমেন্ট" : "All comments",
            options: [
              { value: "1", label: bn ? "শুধু হাইড করা" : "Hidden only" },
              { value: "0", label: bn ? "শুধু দৃশ্যমান" : "Visible only" },
            ],
          },
          {
            key: "channel",
            label: bn ? "চ্যানেল" : "Channels",
            allLabel: bn ? "সব চ্যানেল" : "All channels",
            options: [
              { value: "MESSENGER", label: "Facebook" },
              { value: "INSTAGRAM", label: "Instagram" },
            ],
          },
        ]}
      />

      {comments.length === 0 ? (
        <EmptyState
          icon={<MessageSquareText />}
          title={bn ? "এখনো কোনো কমেন্ট নেই" : "No comments yet"}
          description={
            bn
              ? "চ্যানেল পেজ থেকে Facebook পেজ কানেক্ট করুন। পোস্টে নতুন কমেন্ট এলে এখানে অটোমেটিক দেখা যাবে।"
              : "Connect your Facebook Page in Channels. New comments on your posts will show up here automatically."
          }
        />
      ) : (
        <Card className="overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{bn ? "কমেন্টকারী" : "Commenter"}</TableHead>
                <TableHead>{bn ? "কমেন্ট" : "Comment"}</TableHead>
                <TableHead>{bn ? "চ্যানেল" : "Channel"}</TableHead>
                <TableHead>{bn ? "অবস্থা" : "Status"}</TableHead>
                <TableHead className="text-right">{bn ? "অ্যাকশন" : "Action"}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {comments.map((c) => (
                <TableRow key={c.id}>
                  <TableCell>
                    <p className="font-medium">{c.authorName ?? (bn ? "অজানা" : "Unknown")}</p>
                    <p className="text-xs text-muted-foreground">{formatDateTime(c.createdAt)}</p>
                  </TableCell>
                  <TableCell className="max-w-[340px]">
                    <p className="truncate text-sm text-slate-200" title={c.text}>{c.text}</p>
                  </TableCell>
                  <TableCell>
                    <ChannelBadge type={c.channel.type} />
                  </TableCell>
                  <TableCell>
                    {c.hidden ? (
                      <Badge variant="destructive" title={hiddenReasonLabel(c.hiddenReason, bn)}>
                        <EyeOff /> {bn ? "হাইড করা" : "Hidden"}
                      </Badge>
                    ) : (
                      <CommentStatusBadge status={c.status} lang={lang} />
                    )}
                  </TableCell>
                  <TableCell className="text-right">
                    <CommentViewButton
                      readOnly={!canEdit}
                      comment={{
                        id: c.id,
                        authorName: c.authorName,
                        postId: c.postId,
                        text: c.text,
                        publicReply: c.publicReply,
                        inboxMessage: c.inboxMessage,
                        status: c.status,
                        note: c.note,
                        channelType: c.channel.type,
                        conversationId: c.conversationId,
                        createdAtText: formatDateTime(c.createdAt),
                        hidden: c.hidden,
                        hiddenReason: c.hiddenReason,
                      }}
                      lang={lang}
                    />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <Pagination
            page={filters.page}
            pageSize={PAGE_SIZE}
            total={total}
            basePath="/dashboard/comments"
            params={{ q: filters.q || undefined, status: filters.status, channel: filters.channel, hidden: filters.hidden }}
            lang={lang}
          />
        </Card>
      )}
    </div>
  );
}
