"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition, type ReactNode } from "react";
import { CheckCircle2, Clock, ExternalLink, FileText, Loader2, Lock, Music, RefreshCw, Trash2, TriangleAlert } from "lucide-react";
import { toast } from "@/lib/toast";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { withTopLoader } from "@/components/shared/top-loader";
import { localDigits, type Lang } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { deleteMediaAction, refreshMediaAction } from "@/server/actions/media";

type ResourceType = "image" | "video" | "raw";

export interface MediaGalleryItem {
  publicId: string;
  resourceType: ResourceType;
  format: string | null;
  sizeText: string;
  dimensions: string | null;
  createdAt: string;
  url: string;
  thumbUrl: string | null;
  workspaceId: string | null;
  workspaceName: string | null;
  isNew: boolean;
  deletable: boolean;
  usages: Array<{ label: string; detail: string | null; workspaceId: string | null; workspaceName: string | null }>;
}

type AssetRef = { publicId: string; resourceType: ResourceType };
const keyOf = (a: AssetRef) => `${a.resourceType}:${a.publicId}`;
const fileName = (publicId: string) => publicId.split("/").pop() ?? publicId;

export function MediaRefreshButton({ lang }: { lang: Lang }) {
  const bn = lang === "bn";
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <Button
      type="button"
      variant="outline"
      disabled={pending}
      onClick={() =>
        start(async () => {
          const res = await withTopLoader(() => refreshMediaAction());
          if (!res.ok) toast.error(res.message);
          router.refresh();
        })
      }
    >
      <RefreshCw className={cn("h-4 w-4", pending && "animate-spin")} />
      {bn ? "রিফ্রেশ" : "Refresh"}
    </Button>
  );
}

function Preview({ item, large = false }: { item: MediaGalleryItem; large?: boolean }) {
  if (item.resourceType === "image") {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={large ? item.url : item.thumbUrl ?? item.url}
        alt={fileName(item.publicId)}
        loading="lazy"
        className={cn("h-full w-full", large ? "max-h-[50vh] object-contain" : "object-cover")}
      />
    );
  }
  const Icon = item.resourceType === "video" ? Music : FileText;
  return (
    <div className="flex h-full w-full flex-col items-center justify-center gap-2 text-muted-foreground">
      <Icon className={large ? "h-12 w-12" : "h-8 w-8"} />
      <span className="text-[11px] uppercase">{item.format ?? item.resourceType}</span>
    </div>
  );
}

function StatusBadge({ item, bn }: { item: MediaGalleryItem; bn: boolean }) {
  if (item.usages.length > 0) {
    return (
      <Badge variant="success" className="gap-1">
        <Lock className="h-3 w-3" /> {bn ? `ব্যবহৃত (${localDigits(item.usages.length, "bn")})` : `In use (${item.usages.length})`}
      </Badge>
    );
  }
  if (item.isNew) {
    return (
      <Badge variant="info" className="gap-1">
        <Clock className="h-3 w-3" /> {bn ? "নতুন" : "New"}
      </Badge>
    );
  }
  return <Badge variant="warning">{bn ? "অব্যবহৃত" : "Unused"}</Badge>;
}

export function MediaGallery({
  items,
  filteredDeletable,
  lang,
  footer,
}: {
  items: MediaGalleryItem[];
  /** Every deletable file matching the current filters (all pages), for "select all unused". */
  filteredDeletable: AssetRef[];
  lang: Lang;
  footer?: ReactNode;
}) {
  const bn = lang === "bn";
  const n = (v: number) => localDigits(v, lang);
  const router = useRouter();
  const [selected, setSelected] = useState<Map<string, AssetRef>>(new Map());
  const [viewing, setViewing] = useState<MediaGalleryItem | null>(null);
  const [confirm, setConfirm] = useState<AssetRef[] | null>(null);
  const [pending, start] = useTransition();

  const pageDeletable = useMemo(() => items.filter((i) => i.deletable), [items]);
  const allPageSelected = pageDeletable.length > 0 && pageDeletable.every((i) => selected.has(keyOf(i)));

  const toggle = (a: AssetRef) =>
    setSelected((prev) => {
      const next = new Map(prev);
      if (next.has(keyOf(a))) next.delete(keyOf(a));
      else next.set(keyOf(a), { publicId: a.publicId, resourceType: a.resourceType });
      return next;
    });

  const selectMany = (list: AssetRef[], on: boolean) =>
    setSelected((prev) => {
      const next = new Map(prev);
      for (const a of list) {
        if (on) next.set(keyOf(a), { publicId: a.publicId, resourceType: a.resourceType });
        else next.delete(keyOf(a));
      }
      return next;
    });

  const runDelete = () => {
    if (!confirm) return;
    const list = confirm;
    start(async () => {
      const res = await withTopLoader(() => deleteMediaAction({ items: list }));
      if (res.ok) toast.success(res.message ?? "");
      else toast.error(res.message);
      setConfirm(null);
      setViewing(null);
      selectMany(list, false);
      router.refresh();
    });
  };

  return (
    <>
      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] px-4 py-3">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <label className="inline-flex cursor-pointer items-center gap-2 text-slate-300">
              <input
                type="checkbox"
                className="h-4 w-4 accent-primary"
                checked={allPageSelected}
                disabled={pageDeletable.length === 0}
                onChange={(e) => selectMany(pageDeletable, e.target.checked)}
              />
              {bn ? "এই পেজের অব্যবহৃত সব" : "All unused on this page"}
            </label>
            {filteredDeletable.length > pageDeletable.length && (
              <Button type="button" variant="ghost" size="sm" className="h-7 text-xs" onClick={() => selectMany(filteredDeletable, true)}>
                {bn ? `ফিল্টারের সব অব্যবহৃত (${n(filteredDeletable.length)})` : `All unused in filter (${filteredDeletable.length})`}
              </Button>
            )}
            {selected.size > 0 && (
              <Button type="button" variant="ghost" size="sm" className="h-7 text-xs" onClick={() => setSelected(new Map())}>
                {bn ? "সিলেকশন মুছুন" : "Clear selection"}
              </Button>
            )}
          </div>
          <Button type="button" variant="destructive" size="sm" disabled={selected.size === 0 || pending} onClick={() => setConfirm([...selected.values()])}>
            <Trash2 className="h-4 w-4" />
            {bn ? `সিলেক্টেড ডিলিট (${n(selected.size)})` : `Delete selected (${selected.size})`}
          </Button>
        </div>

        <div className="grid grid-cols-2 gap-3 p-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
          {items.map((item) => {
            const isSel = selected.has(keyOf(item));
            return (
              <div
                key={keyOf(item)}
                className={cn(
                  "group relative overflow-hidden rounded-xl border bg-white/[0.02] transition",
                  isSel ? "border-red-400/60 ring-2 ring-red-400/30" : "border-white/[0.08] hover:border-white/20",
                )}
              >
                <button type="button" onClick={() => setViewing(item)} className="block aspect-square w-full bg-black/30" title={item.publicId}>
                  <Preview item={item} />
                </button>
                {item.deletable && (
                  <input
                    type="checkbox"
                    aria-label={bn ? "সিলেক্ট করুন" : "Select"}
                    className="absolute left-2 top-2 h-4 w-4 cursor-pointer accent-red-500"
                    checked={isSel}
                    onChange={() => toggle(item)}
                  />
                )}
                <div className="space-y-1.5 p-2.5">
                  <p className="truncate text-xs font-medium text-slate-200" title={item.publicId}>
                    {fileName(item.publicId)}
                  </p>
                  <p className="truncate text-[11px] text-muted-foreground">
                    {item.workspaceName ?? (bn ? "প্ল্যাটফর্ম / অন্যান্য" : "Platform / other")} · {item.sizeText}
                  </p>
                  <div className="flex items-center justify-between gap-1">
                    <StatusBadge item={item} bn={bn} />
                    {item.deletable && (
                      <button
                        type="button"
                        onClick={() => setConfirm([item])}
                        className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-muted-foreground transition hover:bg-red-500/10 hover:text-red-400"
                        title={bn ? "ডিলিট করুন" : "Delete"}
                        aria-label={bn ? "ডিলিট করুন" : "Delete"}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
        {footer}
      </Card>

      {/* Details */}
      <Dialog open={viewing !== null} onOpenChange={(o) => !o && setViewing(null)}>
        <DialogContent className="flex max-h-[90vh] max-w-2xl flex-col gap-0 overflow-hidden p-0">
          {viewing && (
            <>
              <DialogHeader className="shrink-0 border-b border-white/[0.08] px-6 py-4 pr-12">
                <DialogTitle className="truncate">{fileName(viewing.publicId)}</DialogTitle>
                <DialogDescription className="break-all text-xs">{viewing.publicId}</DialogDescription>
              </DialogHeader>
              <div className="scrollbar-thin flex-1 space-y-4 overflow-y-auto px-6 py-5 text-sm">
                <div className="flex items-center justify-center overflow-hidden rounded-xl bg-black/30">
                  {viewing.resourceType === "video" ? (
                    <div className="w-full space-y-3 p-6 text-center">
                      <Preview item={viewing} large />
                      <audio controls src={viewing.url} className="w-full" />
                    </div>
                  ) : (
                    <div className={cn("w-full", viewing.resourceType === "raw" && "h-40")}>
                      <Preview item={viewing} large />
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
                  <Info label={bn ? "মার্চেন্ট" : "Merchant"} value={viewing.workspaceName ?? (bn ? "প্ল্যাটফর্ম" : "Platform")} />
                  <Info label={bn ? "সাইজ" : "Size"} value={viewing.sizeText} />
                  <Info label={bn ? "মাপ / ধরন" : "Dimensions / type"} value={viewing.dimensions ?? (viewing.format ?? viewing.resourceType)} />
                  <Info label={bn ? "আপলোড" : "Uploaded"} value={localDigits(new Date(viewing.createdAt).toLocaleString(bn ? "bn-BD" : "en-GB"), lang)} />
                </div>

                <div className="space-y-2 rounded-xl border border-white/[0.08] bg-white/[0.02] p-3.5">
                  <p className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-muted-foreground">
                    {bn ? "কোথায় ব্যবহার হচ্ছে" : "Where it is used"}
                    <StatusBadge item={viewing} bn={bn} />
                  </p>
                  {viewing.usages.length === 0 ? (
                    <p className="text-xs text-slate-300">
                      {viewing.isNew
                        ? bn
                          ? "এখনো কোথাও ব্যবহার হয়নি, তবে ২৪ ঘণ্টার কম পুরোনো। মার্চেন্ট হয়তো এখনো সেভ করেননি, তাই এখন ডিলিট করা যাবে না।"
                          : "Not used yet, but under 24 hours old. The merchant may not have saved yet, so it cannot be deleted now."
                        : bn
                          ? "ডাটাবেসের কোথাও এই ফাইলের লিংক নেই। নিরাপদে ডিলিট করা যাবে।"
                          : "No link to this file anywhere in the database. Safe to delete."}
                    </p>
                  ) : (
                    <ul className="divide-y divide-white/[0.06]">
                      {viewing.usages.map((u, i) => (
                        <li key={i} className="flex items-start justify-between gap-3 py-2 text-xs first:pt-0 last:pb-0">
                          <div className="min-w-0">
                            <p className="font-medium text-slate-200">{u.label}</p>
                            {u.detail && <p className="truncate text-muted-foreground">{u.detail}</p>}
                          </div>
                          {u.workspaceId && (
                            <Link href={`/admin/workspaces/${u.workspaceId}`} className="shrink-0 text-primary hover:underline">
                              {u.workspaceName ?? (bn ? "ওয়ার্কস্পেস" : "Workspace")}
                            </Link>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
              <DialogFooter className="shrink-0 flex-row flex-wrap justify-end gap-2 border-t border-white/[0.08] px-6 py-4">
                <Button asChild variant="outline">
                  <a href={viewing.url} target="_blank" rel="noopener noreferrer">
                    <ExternalLink className="h-4 w-4" /> {bn ? "খুলুন" : "Open"}
                  </a>
                </Button>
                {viewing.deletable ? (
                  <Button type="button" variant="destructive" onClick={() => setConfirm([viewing])}>
                    <Trash2 className="h-4 w-4" /> {bn ? "ডিলিট করুন" : "Delete"}
                  </Button>
                ) : (
                  <Button type="button" variant="outline" disabled>
                    <Lock className="h-4 w-4" /> {bn ? "ডিলিট করা যাবে না" : "Cannot delete"}
                  </Button>
                )}
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Confirm delete */}
      <Dialog open={confirm !== null} onOpenChange={(o) => !o && !pending && setConfirm(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <TriangleAlert className="h-5 w-5 text-red-400" />
              {bn ? `${n(confirm?.length ?? 0)}টি ফাইল ডিলিট করবেন?` : `Delete ${confirm?.length ?? 0} file(s)?`}
            </DialogTitle>
            <DialogDescription>
              {bn
                ? "Cloudinary থেকে চিরতরে মুছে যাবে, ফেরত আনা যাবে না। ডিলিটের ঠিক আগে পুরো ডাটাবেস আবার চেক করা হবে; কোনোটা ব্যবহৃত হলে সেটা বাদ যাবে।"
                : "They are removed from Cloudinary permanently. The whole database is re-checked right before deleting; any file in use is skipped."}
            </DialogDescription>
          </DialogHeader>
          {confirm && confirm.length <= 5 && (
            <ul className="space-y-1 rounded-xl border border-white/[0.08] bg-white/[0.02] p-3 text-xs text-slate-300">
              {confirm.map((a) => (
                <li key={keyOf(a)} className="flex items-center gap-1.5 truncate">
                  <CheckCircle2 className="h-3 w-3 shrink-0 text-muted-foreground" /> {fileName(a.publicId)}
                </li>
              ))}
            </ul>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setConfirm(null)} disabled={pending}>
              {bn ? "না, ফিরে যান" : "No, go back"}
            </Button>
            <Button type="button" variant="destructive" onClick={runDelete} disabled={pending}>
              {pending && <Loader2 className="h-4 w-4 animate-spin" />}
              {bn ? "হ্যাঁ, ডিলিট করুন" : "Yes, delete"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-white/[0.08] bg-white/[0.02] p-2.5">
      <p className="text-[11px] text-muted-foreground">{label}</p>
      <p className="mt-0.5 truncate font-medium text-slate-200" title={value}>
        {value}
      </p>
    </div>
  );
}
