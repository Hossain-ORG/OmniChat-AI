"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Ban, CheckCircle2, Eye, Link2, Loader2, RefreshCw, Search } from "lucide-react";
import { toast } from "@/lib/toast";
import type { Lang } from "@/lib/i18n";
import { localDigits } from "@/lib/i18n";
import { formatDateTime, formatMoney, formatNumber } from "@/lib/utils";
import {
  adminApproveCreditOrderAction,
  adminCheckCreditOrderAction,
  adminMatchTransactionAction,
  adminRejectCreditOrderAction,
  inspectCreditOrderAction,
  lookupTransactionAction,
  type GatewaySession,
} from "@/server/actions/admin-payments";
import type { RfcpayTransaction } from "@/lib/rfcpay";
import { Checkbox } from "@/components/ui/checkbox";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

const SESSION_LABEL: Record<string, { bn: string; en: string; variant: "success" | "info" | "muted" | "destructive" }> = {
  paid: { bn: "পেইড", en: "Paid", variant: "success" },
  pending: { bn: "অপেক্ষমাণ", en: "Pending", variant: "info" },
  expired: { bn: "সময় শেষ", en: "Expired", variant: "muted" },
  cancelled: { bn: "বাতিল", en: "Cancelled", variant: "destructive" },
  failed: { bn: "ব্যর্থ", en: "Failed", variant: "destructive" },
};

export function CreditOrderAdminActions({
  order,
  lang = "en",
}: {
  order: {
    id: string;
    workspaceName: string;
    userName: string;
    userEmail: string;
    packageName: string;
    amountBdt: number;
    credits: number;
    createdAt: string;
    status: string;
    review: boolean;
    /** At least one RFC Pay checkout session was opened (something to match money to). */
    hasSession: boolean;
    trxId: string | null;
    resolvedNote: string | null;
    resolvedByName: string | null;
    resolvedAt: string | null;
  };
  lang?: Lang;
}) {
  const bn = lang === "bn";
  const n = (v: number) => localDigits(formatNumber(v), lang);
  const money = (v: number) => localDigits(formatMoney(v), lang);
  const router = useRouter();

  const [viewOpen, setViewOpen] = useState(false);
  const [sessions, setSessions] = useState<GatewaySession[] | null>(null);
  const [loadingSessions, setLoadingSessions] = useState(false);
  const [checking, setChecking] = useState(false);
  const [approveOpen, setApproveOpen] = useState(false);
  const [rejectOpen, setRejectOpen] = useState(false);
  const [trxId, setTrxId] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [matchOpen, setMatchOpen] = useState(false);
  const [lookup, setLookup] = useState<{ trx: RfcpayTransaction | null; sameOrder: boolean; trxId: string } | null>(null);
  const [looking, setLooking] = useState(false);
  const [force, setForce] = useState(false);

  const paid = order.status === "PAID";
  const canApprove = !paid;
  // Paid orders only have something to close when an extra payment is under review.
  const canReject = !paid ? !(order.status === "CANCELLED" && order.resolvedAt) : order.review;

  async function loadSessions(): Promise<GatewaySession[] | null> {
    setLoadingSessions(true);
    try {
      const res = await inspectCreditOrderAction(order.id);
      if (!res.ok) {
        toast.error(res.message);
        return null;
      }
      setSessions(res.data?.sessions ?? []);
      return res.data?.sessions ?? [];
    } finally {
      setLoadingSessions(false);
    }
  }

  async function check() {
    setChecking(true);
    try {
      const res = await adminCheckCreditOrderAction(order.id);
      if (res.ok) toast.success(res.message);
      else toast.error(res.message);
      router.refresh();
    } finally {
      setChecking(false);
    }
  }

  async function openApprove() {
    setTrxId("");
    setNote("");
    setError(null);
    setApproveOpen(true);
    // Prefill the TrxID of a payment that arrived but gave no credits.
    const s = sessions ?? (await loadSessions());
    const found = s?.find((x) => x.flagged && x.trxId) ?? s?.find((x) => x.status === "paid" && x.trxId);
    if (found?.trxId) setTrxId((cur) => cur || found.trxId!);
  }

  async function approve() {
    setPending(true);
    setError(null);
    try {
      const res = await adminApproveCreditOrderAction({ orderId: order.id, trxId, note });
      if (res.ok) {
        toast.success(res.message);
        setApproveOpen(false);
        router.refresh();
      } else setError(res.message);
    } finally {
      setPending(false);
    }
  }

  async function reject() {
    setPending(true);
    setError(null);
    try {
      const res = await adminRejectCreditOrderAction({ orderId: order.id, note });
      if (res.ok) {
        toast.success(res.message);
        setRejectOpen(false);
        router.refresh();
      } else setError(res.message);
    } finally {
      setPending(false);
    }
  }

  async function findTrx() {
    setLooking(true);
    setError(null);
    setLookup(null);
    setForce(false);
    try {
      const res = await lookupTransactionAction({ orderId: order.id, trxId });
      if (res.ok && res.data) setLookup({ ...res.data, trxId: trxId.trim() });
      else if (!res.ok) setError(res.message);
    } finally {
      setLooking(false);
    }
  }

  async function match() {
    setPending(true);
    setError(null);
    try {
      const res = await adminMatchTransactionAction({ orderId: order.id, trxId: lookup?.trxId ?? trxId, force, note });
      if (res.ok) {
        toast.success(res.message);
        setMatchOpen(false);
        router.refresh();
      } else setError(res.message);
    } finally {
      setPending(false);
    }
  }

  const trxAmountPaisa = lookup?.trx ? Math.round(Number(lookup.trx.amount) * 100) : null;
  const amountDiffers = trxAmountPaisa !== null && trxAmountPaisa !== order.amountBdt * 100;
  const canMatch =
    !!lookup?.trx && !lookup.trx.matched && lookup.trxId === trxId.trim() && (!amountDiffers || force);

  const summary = (
    <div className="rounded-lg border border-white/10 bg-white/[0.03] p-3 text-sm">
      <p className="font-medium text-white">{order.workspaceName}</p>
      <p className="text-xs text-muted-foreground">
        {order.userName} · {order.userEmail}
      </p>
      <p className="mt-2 text-slate-200">
        {order.packageName} · {money(order.amountBdt)} · {n(order.credits)} {bn ? "ক্রেডিট" : "credits"}
      </p>
    </div>
  );

  return (
    <div className="flex items-center justify-end gap-1">
      <Button
        type="button"
        size="sm"
        variant="ghost"
        className="h-7 px-2 text-xs"
        onClick={() => {
          setViewOpen(true);
          void loadSessions();
        }}
      >
        <Eye className="h-3.5 w-3.5" />
        {bn ? "বিস্তারিত" : "Details"}
      </Button>
      {!paid && (
        <Button type="button" size="sm" variant="ghost" className="h-7 px-2 text-xs" onClick={check} disabled={checking}>
          {checking ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
          {bn ? "চেক" : "Check"}
        </Button>
      )}
      {!paid && order.hasSession && (
        <Button
          type="button"
          size="sm"
          variant="ghost"
          className="h-7 px-2 text-xs text-sky-400 hover:bg-sky-500/10 hover:text-sky-300"
          onClick={() => {
            setTrxId("");
            setNote("");
            setLookup(null);
            setForce(false);
            setError(null);
            setMatchOpen(true);
          }}
        >
          <Link2 className="h-3.5 w-3.5" />
          {bn ? "TrxID মেলান" : "Match TrxID"}
        </Button>
      )}
      {canApprove && (
        <Button
          type="button"
          size="sm"
          variant="ghost"
          className="h-7 px-2 text-xs text-emerald-400 hover:bg-emerald-500/10 hover:text-emerald-300"
          onClick={openApprove}
        >
          <CheckCircle2 className="h-3.5 w-3.5" />
          {bn ? "অ্যাপ্রুভ" : "Approve"}
        </Button>
      )}
      {canReject && (
        <Button
          type="button"
          size="sm"
          variant="ghost"
          className="h-7 px-2 text-xs text-rose-400 hover:bg-rose-500/10 hover:text-rose-300"
          onClick={() => {
            setNote("");
            setError(null);
            setRejectOpen(true);
          }}
        >
          <Ban className="h-3.5 w-3.5" />
          {paid ? (bn ? "যাচাই বন্ধ" : "Close review") : bn ? "রিজেক্ট" : "Reject"}
        </Button>
      )}

      <Dialog open={viewOpen} onOpenChange={setViewOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{bn ? "অর্ডারের বিস্তারিত" : "Order details"}</DialogTitle>
            <DialogDescription className="font-mono text-xs">{order.id}</DialogDescription>
          </DialogHeader>
          {summary}
          <div className="space-y-1 text-xs text-muted-foreground">
            <p>
              {bn ? "শুরু হয়েছে" : "Started"}: {formatDateTime(new Date(order.createdAt))}
            </p>
            {order.trxId && <p>TrxID: <span className="font-mono text-pink-300">{order.trxId}</span></p>}
            {order.resolvedAt && (
              <p>
                {bn ? "সমাধান করেছেন" : "Settled by"}: {order.resolvedByName ?? "—"} · {formatDateTime(new Date(order.resolvedAt))}
                {order.resolvedNote ? ` · ${order.resolvedNote}` : ""}
              </p>
            )}
          </div>
          <div>
            <p className="mb-2 text-sm font-medium text-white">{bn ? "RFC Pay-এর সেশনগুলো" : "RFC Pay sessions"}</p>
            {loadingSessions && !sessions ? (
              <p className="flex items-center gap-2 text-xs text-muted-foreground">
                <Loader2 className="h-3.5 w-3.5 animate-spin" /> {bn ? "RFC Pay-কে জিজ্ঞেস করা হচ্ছে…" : "Asking RFC Pay…"}
              </p>
            ) : !sessions || sessions.length === 0 ? (
              <p className="text-xs text-muted-foreground">{bn ? "কোনো চেকআউট খোলা হয়নি" : "No checkout was opened"}</p>
            ) : (
              <ul className="space-y-2">
                {sessions.map((s) => {
                  const label = s.status ? SESSION_LABEL[s.status] : null;
                  return (
                    <li key={s.paymentId} className="rounded-md border border-white/10 p-2 text-xs">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono text-slate-300">{s.paymentId}</span>
                        {label ? (
                          <Badge variant={label.variant}>{bn ? label.bn : label.en}</Badge>
                        ) : (
                          <Badge variant="muted">{bn ? "জানা যায়নি" : "Unknown"}</Badge>
                        )}
                        {s.flagged && <Badge variant="warning">{bn ? "যাচাইয়ে" : "Flagged"}</Badge>}
                        {s.paidHere && <Badge variant="success">{bn ? "ক্রেডিট দেওয়া হয়েছে" : "Credited"}</Badge>}
                      </div>
                      {(s.amount || s.trxId || s.method) && (
                        <p className="mt-1 text-muted-foreground">
                          {s.amount ? `৳${s.amount}` : ""} {s.method ? `· ${s.method}` : ""}{" "}
                          {s.trxId ? (
                            <>
                              · TrxID <span className="font-mono text-pink-300">{s.trxId}</span>
                            </>
                          ) : null}
                        </p>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={approveOpen}
        onOpenChange={setApproveOpen}
        variant="success"
        pending={pending}
        title={bn ? "হাতে অ্যাপ্রুভ করবেন?" : "Approve by hand?"}
        description={
          bn
            ? "RFC Pay বা বিকাশ/নগদ/রকেটের স্টেটমেন্টে টাকা আসা নিশ্চিত হলে তবেই অ্যাপ্রুভ করুন। প্যাকেজের ক্রেডিট সঙ্গে সঙ্গে যোগ হবে।"
            : "Approve only after you confirmed the money in RFC Pay or the bKash/Nagad/Rocket statement. The package's credits are added at once."
        }
        confirmLabel={bn ? `${n(order.credits)} ক্রেডিট দিন` : `Give ${n(order.credits)} credits`}
        onConfirm={approve}
      >
        <div className="space-y-3">
          {summary}
          <div className="space-y-1.5">
            <Label htmlFor={`trx-${order.id}`}>TrxID</Label>
            <Input
              id={`trx-${order.id}`}
              value={trxId}
              onChange={(e) => setTrxId(e.target.value)}
              placeholder={loadingSessions ? (bn ? "খোঁজা হচ্ছে…" : "Looking up…") : "9KJ7HD2LQ1"}
              className="font-mono"
              autoComplete="off"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor={`note-a-${order.id}`}>{bn ? "নোট (ঐচ্ছিক)" : "Note (optional)"}</Label>
            <Textarea id={`note-a-${order.id}`} value={note} onChange={(e) => setNote(e.target.value)} rows={2} maxLength={300} />
          </div>
          {error && <p className="text-sm text-rose-400">{error}</p>}
        </div>
      </ConfirmDialog>

      <ConfirmDialog
        open={matchOpen}
        onOpenChange={setMatchOpen}
        variant="success"
        pending={pending}
        confirmDisabled={!canMatch}
        title={bn ? "TrxID দিয়ে টাকা মেলান" : "Match money by TrxID"}
        description={
          bn
            ? "ইউজার টাকা পাঠিয়েছেন কিন্তু RFC Pay মেলাতে পারেনি, এমন হলে ইউজারের দেওয়া TrxID খুঁজে এই অর্ডারের সাথে মেলান। RFC Pay-তে টাকাটা আসলেই এসেছে কি না সেটাও এখানে যাচাই হয়।"
            : "When the customer paid but RFC Pay never matched it, look up the TrxID they give you and attach it to this order. This also confirms in RFC Pay that the money really arrived."
        }
        confirmLabel={bn ? `মেলান ও ${n(order.credits)} ক্রেডিট দিন` : `Match and give ${n(order.credits)} credits`}
        onConfirm={match}
      >
        <div className="space-y-3">
          {summary}
          <div className="space-y-1.5">
            <Label htmlFor={`mtrx-${order.id}`}>TrxID</Label>
            <div className="flex gap-2">
              <Input
                id={`mtrx-${order.id}`}
                value={trxId}
                onChange={(e) => setTrxId(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    void findTrx();
                  }
                }}
                placeholder="9KJ7HD2LQ1"
                className="font-mono"
                autoComplete="off"
              />
              <Button type="button" variant="outline" onClick={findTrx} disabled={looking || trxId.trim().length < 6}>
                {looking ? <Loader2 className="animate-spin" /> : <Search />}
                {bn ? "খুঁজুন" : "Look up"}
              </Button>
            </div>
          </div>
          {lookup && !lookup.trx && (
            <p className="rounded-md border border-rose-500/30 bg-rose-500/10 p-2 text-sm text-rose-300">
              {bn
                ? "RFC Pay-তে এই TrxID-এর কোনো টাকা পাওয়া যায়নি (অথবা অন্য কোনো মার্চেন্টের)। ইউজারকে স্ক্রিনশট দিতে বলুন।"
                : "RFC Pay has no money with this TrxID (or it belongs to another merchant). Ask the customer for a screenshot."}
            </p>
          )}
          {lookup?.trx && (
            <div className="rounded-md border border-white/10 p-3 text-sm">
              <p className="text-slate-200">
                {bn ? "এসেছে" : "Received"}: <span className="font-semibold text-white">৳{String(lookup.trx.amount)}</span>
                {lookup.trx.method ? ` · ${lookup.trx.method}` : ""}
                {lookup.trx.senderNumber ? ` · ${lookup.trx.senderNumber}` : ""}
              </p>
              {lookup.trx.receivedAt && (
                <p className="text-xs text-muted-foreground">{formatDateTime(new Date(lookup.trx.receivedAt))}</p>
              )}
              {lookup.trx.matched ? (
                <p className="mt-2 text-sm text-amber-300">
                  {lookup.sameOrder
                    ? bn
                      ? "এই টাকা আগেই এই অর্ডারেই মেলানো আছে। \"চেক\" চাপলে ক্রেডিট চলে আসবে।"
                      : "This money is already matched to this order. Press \"Check\" to pick up the credits."
                    : bn
                      ? "এই টাকা আগেই আপনার অন্য একটি পেমেন্টে মেলানো হয়েছে।"
                      : "This money is already matched to another of your payments."}
                </p>
              ) : amountDiffers ? (
                <div className="mt-2 space-y-2 rounded-md border border-rose-500/30 bg-rose-500/10 p-2">
                  <p className="text-sm text-rose-300">
                    {bn
                      ? `টাকার পরিমাণ মেলেনি: অর্ডার ${money(order.amountBdt)}, এসেছে ৳${String(lookup.trx.amount)}।`
                      : `Amounts differ: order ${money(order.amountBdt)}, received ${String(lookup.trx.amount)} BDT.`}
                  </p>
                  <label className="flex items-start gap-2 text-sm text-slate-200">
                    <Checkbox checked={force} onCheckedChange={(v) => setForce(v === true)} className="mt-0.5" />
                    {bn
                      ? `তবুও মেলান: পুরো প্যাকেজের ${n(order.credits)} ক্রেডিট দেওয়া হবে`
                      : `Match anyway: the full ${n(order.credits)} credits of the package are given`}
                  </label>
                </div>
              ) : (
                <p className="mt-2 text-sm text-emerald-400">{bn ? "টাকার পরিমাণ মিলেছে।" : "The amount matches."}</p>
              )}
            </div>
          )}
          <div className="space-y-1.5">
            <Label htmlFor={`mnote-${order.id}`}>{bn ? "নোট (ঐচ্ছিক, যেমন সাপোর্ট টিকেট)" : "Note (optional, e.g. support ticket)"}</Label>
            <Textarea id={`mnote-${order.id}`} value={note} onChange={(e) => setNote(e.target.value)} rows={2} maxLength={300} />
          </div>
          {error && <p className="text-sm text-rose-400">{error}</p>}
        </div>
      </ConfirmDialog>

      <ConfirmDialog
        open={rejectOpen}
        onOpenChange={setRejectOpen}
        destructive
        pending={pending}
        title={paid ? (bn ? "যাচাই বন্ধ করবেন?" : "Close the review?") : bn ? "অর্ডার রিজেক্ট করবেন?" : "Reject the order?"}
        description={
          paid
            ? bn
              ? "অর্ডারের ক্রেডিট আগেই দেওয়া হয়েছে। বাড়তি পেমেন্টটি ফেরত দিয়ে বা হিসাব মিলিয়ে তারপর বন্ধ করুন।"
              : "This order's credits were already given. Refund or settle the extra payment first, then close it."
            : bn
              ? "কোনো ক্রেডিট যোগ হবে না। কারণটি ইউজার দেখতে পাবেন। টাকা এসে থাকলে অ্যাপের বাইরে ফেরত দিন।"
              : "No credits are added. The customer sees the reason. If money arrived, refund it outside the app."
        }
        confirmLabel={paid ? (bn ? "বন্ধ করুন" : "Close") : bn ? "রিজেক্ট করুন" : "Reject"}
        onConfirm={reject}
      >
        <div className="space-y-3">
          {summary}
          <div className="space-y-1.5">
            <Label htmlFor={`note-r-${order.id}`}>{bn ? "কারণ" : "Reason"}</Label>
            <Textarea id={`note-r-${order.id}`} value={note} onChange={(e) => setNote(e.target.value)} rows={2} maxLength={300} />
          </div>
          {error && <p className="text-sm text-rose-400">{error}</p>}
        </div>
      </ConfirmDialog>
    </div>
  );
}
