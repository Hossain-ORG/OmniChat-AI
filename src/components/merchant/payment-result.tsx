"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertTriangle, CheckCircle2, Clock, Loader2, RotateCcw, XCircle } from "lucide-react";
import type { Lang } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

export type OrderState = "paid" | "pending" | "review";

const POLL_MS = 3_000;
const POLL_FOR_MS = 60_000;

/**
 * Where RFC Pay sends the customer back. `urlStatus` comes from the address bar, so it only picks the
 * wording and how long to wait; "paid" is shown only when our own backend says so.
 */
export function PaymentResult({
  orderId,
  initialState,
  urlStatus,
  summary,
  retry,
  lang = "en",
}: {
  orderId: string;
  initialState: OrderState;
  urlStatus: string | null;
  /** Package, amount and credits, already in the reader's language. */
  summary: string;
  /** "Try again" button; missing for view-only members. */
  retry?: ReactNode;
  lang?: Lang;
}) {
  const bn = lang === "bn";
  const router = useRouter();
  const [state, setState] = useState<OrderState>(initialState);
  const [checking, setChecking] = useState(initialState === "pending");
  const [round, setRound] = useState(0);

  useEffect(() => {
    if (initialState !== "pending") return;
    let stopped = false;
    let timer: number | undefined;
    // Back from an expired or cancelled session: one check is enough (a late SMS may still have paid it).
    const deadline = Date.now() + (urlStatus === "paid" ? POLL_FOR_MS : 0);

    async function check() {
      let next: OrderState = "pending";
      try {
        const res = await fetch(`/api/rfcpay/status?orderId=${encodeURIComponent(orderId)}`, { cache: "no-store" });
        if (res.ok) next = ((await res.json()) as { state: OrderState }).state;
      } catch {
        // Offline for a moment: the next round asks again.
      }
      if (stopped) return;
      if (next !== "pending") {
        setState(next);
        setChecking(false);
        router.refresh(); // new balance in the sidebar
      } else if (Date.now() + POLL_MS <= deadline) {
        timer = window.setTimeout(check, POLL_MS);
      } else {
        setChecking(false);
      }
    }
    void check();
    return () => {
      stopped = true;
      window.clearTimeout(timer);
    };
  }, [orderId, initialState, urlStatus, round, router]);

  const view =
    state === "paid"
      ? {
          icon: <CheckCircle2 />,
          tone: "bg-emerald-500/15 text-emerald-400",
          title: bn ? "পেমেন্ট সফল হয়েছে" : "Payment successful",
          body: bn ? "ক্রেডিট আপনার ব্যালেন্সে যোগ হয়েছে।" : "The credits were added to your balance.",
        }
      : state === "review"
        ? {
            icon: <AlertTriangle />,
            tone: "bg-amber-500/15 text-amber-400",
            title: bn ? "পেমেন্টটি হাতে যাচাই করা হচ্ছে" : "Your payment is being checked",
            body: bn
              ? "টাকা এসেছে, কিন্তু অর্ডারের সাথে মেলেনি। আবার টাকা পাঠাবেন না, সাপোর্টে যোগাযোগ করুন।"
              : "We received a payment, but it doesn't match the order. Please don't pay again; contact support.",
          }
        : checking
          ? {
              icon: <Loader2 className="animate-spin" />,
              tone: "bg-sky-500/15 text-sky-400",
              title: bn ? "পেমেন্ট যাচাই করা হচ্ছে…" : "Verifying your payment…",
              body: bn ? "সাধারণত কয়েক সেকেন্ড লাগে।" : "This usually takes a few seconds.",
            }
          : urlStatus === "paid"
            ? {
                icon: <Clock />,
                tone: "bg-amber-500/15 text-amber-400",
                title: bn ? "পেমেন্ট এখনো কনফার্ম হয়নি" : "Your payment isn't confirmed yet",
                body: bn
                  ? "কনফার্ম হলেই ক্রেডিট নিজে থেকে যোগ হবে এবং আপনি নোটিফিকেশন পাবেন। আবার টাকা পাঠাবেন না।"
                  : "Credits are added automatically once it is confirmed, and you'll get a notification. Please don't pay again.",
              }
            : urlStatus === "expired"
              ? {
                  icon: <Clock />,
                  tone: "bg-amber-500/15 text-amber-400",
                  title: bn ? "পেমেন্টের সময় শেষ হয়ে গেছে" : "The payment session expired",
                  body: bn
                    ? "টাকা পাঠিয়ে থাকলে আবার পাঠাবেন না, কনফার্ম হলেই ক্রেডিট যোগ হবে। না পাঠালে আবার চেষ্টা করুন।"
                    : "If you already sent the money, don't send it again; credits are added once it is confirmed. Otherwise, try again.",
                }
              : {
                  icon: <XCircle />,
                  tone: "bg-rose-500/15 text-rose-400",
                  title:
                    urlStatus === "cancelled"
                      ? bn
                        ? "পেমেন্ট বাতিল করা হয়েছে"
                        : "Payment cancelled"
                      : urlStatus === "failed"
                        ? bn
                          ? "পেমেন্ট যাচাই করা যায়নি"
                          : "The payment couldn't be verified"
                        : bn
                        ? "পেমেন্ট সম্পূর্ণ হয়নি"
                        : "Payment not completed",
                  body: bn
                    ? "কোনো ক্রেডিট যোগ হয়নি। টাকা পাঠিয়ে থাকলে আবার পাঠাবেন না, কনফার্ম হলেই ক্রেডিট যোগ হবে।"
                    : "No credits were added. If you already sent the money, don't send it again; credits are added once it is confirmed.",
                };

  const unpaid = state === "pending" && !checking;

  return (
    <Card className="mx-auto max-w-lg">
      <CardContent className="flex flex-col items-center px-6 py-10 text-center" aria-live="polite">
        <span className={`flex h-14 w-14 items-center justify-center rounded-full [&_svg]:h-7 [&_svg]:w-7 ${view.tone}`}>{view.icon}</span>
        <p className="mt-4 text-lg font-semibold text-white">{view.title}</p>
        <p className="mt-1 text-sm text-slate-300">{summary}</p>
        <p className="mt-3 max-w-sm text-sm text-muted-foreground">{view.body}</p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
          {unpaid && (
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setChecking(true);
                setRound((r) => r + 1);
              }}
            >
              <RotateCcw /> {bn ? "আবার যাচাই করুন" : "Check again"}
            </Button>
          )}
          {unpaid && urlStatus !== "paid" && retry}
          <Button asChild variant={state === "paid" ? "default" : "ghost"}>
            <Link href="/dashboard/topup">{bn ? "টপ-আপ পেজে যান" : "Go to top-up page"}</Link>
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
