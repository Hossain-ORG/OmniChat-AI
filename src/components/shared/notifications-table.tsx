import { BellOff } from "lucide-react";
import { localDigits, type Lang } from "@/lib/i18n";
import { formatDateTime } from "@/lib/utils";
import { countUnread, listNotifications, type NotificationViewer } from "@/lib/notification-store";
import { TABLE_PAGE_SIZE as PAGE_SIZE, parsePage } from "@/lib/pagination";
import { EmptyState } from "@/components/shared/empty-state";
import { UrlFilters } from "@/components/shared/url-filters";
import { Pagination } from "@/components/shared/pagination";
import { notificationMeta } from "@/components/shared/notification-meta";
import { MarkAllReadButton, NotificationRowAction } from "@/components/shared/notification-actions";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";

/**
 * The Notifications page body for every panel: filters (read state, type), the table and paging.
 * `viewer` decides what shows: a moderator only sees their modules' notifications.
 */
export async function NotificationsTable({
  viewer,
  lang,
  sp,
  basePath,
  api,
  types,
}: {
  viewer: NotificationViewer;
  lang: Lang;
  sp: Record<string, string | undefined>;
  basePath: string;
  /** POST endpoint that marks read (the bell's API). */
  api: string;
  /** Types this viewer can get, for the filter. */
  types: readonly string[];
}) {
  const bn = lang === "bn";
  const page = parsePage(sp.page);
  const unreadOnly = sp.status === "UNREAD";
  const type = sp.type && types.includes(sp.type) ? sp.type : null;

  const [{ items, total }, unread] = await Promise.all([
    listNotifications(viewer, { offset: (page - 1) * PAGE_SIZE, limit: PAGE_SIZE, unreadOnly, type, bn }),
    countUnread(viewer),
  ]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <UrlFilters
          lang={lang}
          filters={[
            {
              key: "status",
              label: bn ? "অবস্থা" : "Status",
              options: [{ value: "UNREAD", label: bn ? "শুধু না-পড়া" : "Unread only" }],
            },
            {
              key: "type",
              label: bn ? "ধরন" : "Type",
              options: types.map((t) => ({ value: t, label: bn ? notificationMeta(t).bn : notificationMeta(t).en })),
            },
          ]}
        />
        <div className="flex items-center gap-2">
          <Badge variant={unread > 0 ? "default" : "secondary"}>
            {bn ? `${localDigits(unread, lang)}টি না-পড়া` : `${unread} unread`}
          </Badge>
          <MarkAllReadButton api={api} lang={lang} disabled={unread === 0} />
        </div>
      </div>

      {items.length === 0 ? (
        <EmptyState
          icon={<BellOff />}
          title={unreadOnly || type ? (bn ? "এই ফিল্টারে কোনো নোটিফিকেশন নেই" : "No notifications match") : bn ? "এখনো কোনো নোটিফিকেশন নেই" : "No notifications yet"}
          description={bn ? "নতুন কিছু হলে এখানে আর বেলে দেখাবে। ৯০ দিনের পুরনোগুলো মুছে যায়।" : "New events show here and in the bell. Older than 90 days are removed."}
        />
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-40">{bn ? "ধরন" : "Type"}</TableHead>
                  <TableHead>{bn ? "নোটিফিকেশন" : "Notification"}</TableHead>
                  <TableHead className="w-44">{bn ? "সময়" : "When"}</TableHead>
                  <TableHead className="w-28">{bn ? "অবস্থা" : "Status"}</TableHead>
                  <TableHead className="w-28 text-right">{bn ? "অ্যাকশন" : "Action"}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((item) => {
                  const meta = notificationMeta(item.type);
                  const Icon = meta.icon;
                  return (
                    <TableRow key={item.id} className={cn(item.unread && "bg-white/[0.025]")}>
                      <TableCell>
                        <span className="inline-flex items-center gap-2 whitespace-nowrap text-xs">
                          <Icon className={cn("h-4 w-4 shrink-0", meta.color)} />
                          {bn ? meta.bn : meta.en}
                        </span>
                      </TableCell>
                      <TableCell className="min-w-[16rem] max-w-xl">
                        <p className={cn("text-sm", item.unread ? "font-semibold text-white" : "text-slate-300")}>{item.title}</p>
                        {item.body && <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">{item.body}</p>}
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                        {localDigits(formatDateTime(new Date(item.createdAt)), lang)}
                      </TableCell>
                      <TableCell>
                        {item.unread ? (
                          <Badge variant="default" className="text-[10px]">
                            {bn ? "নতুন" : "New"}
                          </Badge>
                        ) : (
                          <span className="text-xs text-muted-foreground">{bn ? "পঠিত" : "Read"}</span>
                        )}
                      </TableCell>
                      <TableCell className="text-right">
                        <NotificationRowAction api={api} id={item.id} href={item.href} unread={item.unread} lang={lang} />
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
          <Pagination
            lang={lang}
            page={page}
            pageSize={PAGE_SIZE}
            total={total}
            basePath={basePath}
            params={{ status: unreadOnly ? "UNREAD" : undefined, type: type ?? undefined }}
          />
        </Card>
      )}
    </div>
  );
}
