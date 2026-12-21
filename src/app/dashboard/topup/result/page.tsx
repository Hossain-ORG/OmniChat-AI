import { localizePackages } from "@/lib/i18n";
import Link from "next/link";
import { Wallet } from "lucide-react";
import { BuyCreditsModal } from "@/components/merchant/buy-credits-card";
import { PaymentResult } from "@/components/merchant/payment-result";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { requireModule } from "@/lib/auth";
import { env } from "@/lib/env";
import { localDigits } from "@/lib/i18n";
import { getLang, pageTitle } from "@/lib/i18n-server";
import { canEditModule } from "@/lib/permissions";
import { prisma } from "@/lib/prisma";
import { needsReview } from "@/lib/credit-orders";
import { formatMoney, formatNumber } from "@/lib/utils";

/** "Try again" can wait up to a minute for the payment gateway to wake up. */
export const maxDuration = 90;
export const generateMetadata = pageTitle("Payment result", "পেমেন্টের ফলাফল");

/** RFC Pay sends the customer back here with ?paymentId&orderId&status. Those are hints, never proof of payment. */
export default async function PaymentResultPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ workspace, access }, sp, lang] = await Promise.all([requireModule("billing"), searchParams, getLang()]);
  const bn = lang === "bn";
  const orderId = typeof sp.orderId === "string" ? sp.orderId : "";
  const urlStatus = typeof sp.status === "string" ? sp.status : null;

  const [order, activePackages] = await Promise.all([
    prisma.creditOrder.findFirst({ where: { id: orderId, workspaceId: workspace.id } }),
    prisma.creditPackage.findMany({
      where: { isActive: true },
      orderBy: [{ sortOrder: "asc" }, { amountBdt: "asc" }],
      select: { id: true, name: true, nameEn: true, amountBdt: true, credits: true },
    }),
  ]);

  // Same package at the same price: pay this order again. Otherwise "try again" starts a new purchase.
  const samePkg = order && activePackages.find((p) => p.id === order.packageId && p.amountBdt === order.amountBdt && p.credits === order.credits);

  return (
    <div className="animate-fade-up space-y-5">
      <PageHeader eyebrow={bn ? "বিলিং" : "Billing"} title={bn ? "পেমেন্টের ফলাফল" : "Payment result"} />
      {order ? (
        <PaymentResult
          key={order.id}
          orderId={order.id}
          initialState={order.status === "PAID" ? "paid" : needsReview(order) ? "review" : "pending"}
          urlStatus={urlStatus}
          summary={localDigits(
            `${order.packageName} · ${formatMoney(order.amountBdt)} · ${formatNumber(order.credits)} ${bn ? "ক্রেডিট" : "credits"}`,
            lang,
          )}
          retry={
            canEditModule(access, "billing") ? (
              <BuyCreditsModal
                enabled={env.rfcpayEnabled}
                packages={localizePackages(samePkg ? [samePkg] : activePackages, lang)}
                orderId={samePkg ? order.id : undefined}
                triggerLabel={bn ? "আবার চেষ্টা করুন" : "Try again"}
                lang={lang}
              />
            ) : undefined
          }
          lang={lang}
        />
      ) : (
        <EmptyState
          icon={<Wallet />}
          title={bn ? "অর্ডারটি পাওয়া যায়নি" : "Order not found"}
          action={
            <Button asChild variant="outline">
              <Link href="/dashboard/topup">{bn ? "টপ-আপ পেজে যান" : "Go to top-up page"}</Link>
            </Button>
          }
        />
      )}
    </div>
  );
}
