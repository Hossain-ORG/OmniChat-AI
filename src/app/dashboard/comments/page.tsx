import Link from "next/link";
import { CheckCircle2, CircleSlash, Clock, MessageSquareText, Send, TriangleAlert, XCircle } from "lucide-react";
import type { CommentReplyStatus, Prisma } from "@prisma/client";
import { requireWorkspace } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { formatDateTime } from "@/lib/utils";
import { commentFilterSchema } from "@/lib/validations/admin";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { ChannelBadge } from "@/components/shared/status-badges";
import { UrlFilters } from "@/components/shared/url-filters";
import { Pagination } from "@/components/shared/pagination";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

export const metadata = { title: "Comments" };
const PAGE_SIZE = 25;

function CommentStatusBadge({ status }: { status: CommentReplyStatus }) {
  switch (status) {
    case "REPLIED":
      return (
        <Badge variant="success">
          <CheckCircle2 /> Replied
        </Badge>
      );
    case "PARTIAL":
      return (
        <Badge variant="warning">
          <TriangleAlert /> Partly sent
        </Badge>
      );
    case "FAILED":
      return (
        <Badge variant="destructive">
          <XCircle /> Failed
        </Badge>
      );
    case "SKIPPED":
      return (
        <Badge variant="muted">
          <CircleSlash /> Skipped
        </Badge>
      );
    default:
      return (
        <Badge variant="info">
          <Clock /> Processing
        </Badge>
      );
  }
}

export default async function CommentsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const { workspace } = await requireWorkspace();
  const filters = commentFilterSchema.parse(await searchParams);

  const where: Prisma.CommentWhereInput = {
    workspaceId: workspace.id,
    ...(filters.status ? { status: filters.status } : {}),
    ...(filters.channel ? { channel: { type: filters.channel } } : {}),
  };
  const [comments, total] = await Promise.all([
    prisma.comment.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: PAGE_SIZE,
      skip: (filters.page - 1) * PAGE_SIZE,
      include: { channel: { select: { type: true, name: true } } },
    }),
    prisma.comment.count({ where }),
  ]);
  const off = !workspace.commentPublicReply && !workspace.commentInboxMessage;

  return (
    <div className="animate-fade-up">
      <PageHeader
        eyebrow="Social"
        title="Comments"
        description="Comments on your Facebook and Instagram posts. The AI replies under each one by name and sends the details to the person's inbox."
      />
      {off && (
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-400/30 bg-amber-400/10 px-4 py-3 text-sm text-amber-200">
          <span>Comment replies are turned off.</span>
          <Button asChild size="sm" variant="outline">
            <Link href="/dashboard/settings">Turn on in settings</Link>
          </Button>
        </div>
      )}
      <UrlFilters
        filters={[
          {
            key: "status",
            label: "Statuses",
            options: [
              { value: "REPLIED", label: "Replied" },
              { value: "PARTIAL", label: "Partly sent" },
              { value: "FAILED", label: "Failed" },
              { value: "SKIPPED", label: "Skipped" },
            ],
          },
          { key: "channel", label: "Channels", options: [{ value: "MESSENGER", label: "Facebook" }, { value: "INSTAGRAM", label: "Instagram" }] },
        ]}
      />

      {comments.length === 0 ? (
        <EmptyState
          icon={<MessageSquareText />}
          title="No comments yet"
          description="Subscribe your Page to the feed webhook (Instagram: comments) (see Channels → Setup guide). New comments on your posts will show up here."
        />
      ) : (
        <Card className="overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Comment</TableHead>
                <TableHead>Public reply</TableHead>
                <TableHead>Inbox message</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className="align-top">
              {comments.map((c) => (
                <TableRow key={c.id}>
                  <TableCell className="max-w-[260px]">
                    <p className="font-medium">{c.authorName ?? "Unknown"}</p>
                    <p className="mt-0.5 whitespace-pre-wrap text-sm text-slate-200">{c.text}</p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-2">
                      <ChannelBadge type={c.channel.type} />
                      <span className="text-xs text-muted-foreground">{formatDateTime(c.createdAt)}</span>
                    </div>
                  </TableCell>
                  <TableCell className="max-w-[260px] text-sm text-slate-200">
                    {c.publicReply ? <p className="whitespace-pre-wrap">{c.publicReply}</p> : <span className="text-muted-foreground">—</span>}
                  </TableCell>
                  <TableCell className="max-w-[320px] text-sm text-slate-200">
                    {c.inboxMessage ? <p className="line-clamp-5 whitespace-pre-wrap">{c.inboxMessage}</p> : <span className="text-muted-foreground">—</span>}
                    {c.conversationId && (
                      <Link href={`/dashboard/inbox?c=${c.conversationId}`} className="mt-1.5 inline-flex items-center gap-1 text-xs text-primary hover:underline">
                        <Send className="h-3 w-3" /> Open chat →
                      </Link>
                    )}
                  </TableCell>
                  <TableCell className="max-w-[220px]">
                    <CommentStatusBadge status={c.status} />
                    {c.note && <p className="mt-1.5 text-xs text-muted-foreground">{c.note}</p>}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <Pagination page={filters.page} pageSize={PAGE_SIZE} total={total} basePath="/dashboard/comments" params={{ status: filters.status, channel: filters.channel }} />
        </Card>
      )}
    </div>
  );
}
