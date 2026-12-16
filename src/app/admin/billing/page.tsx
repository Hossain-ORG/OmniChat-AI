import { requireSuperAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getLang, pageTitle } from "@/lib/i18n-server";
import { PageHeader } from "@/components/shared/page-header";
import { BillingSettingsCard, CreditPackagesCard } from "@/components/admin/billing-manager";

export const dynamic = "force-dynamic";
export const generateMetadata = pageTitle("bKash & Packages", "বিকাশ ও প্যাকেজ");

export default async function AdminBillingPage() {
  await requireSuperAdmin();
  const [setting, packages, lang] = await Promise.all([
    prisma.platformBillingSetting.findUnique({ where: { id: "default" } }),
    prisma.creditPackage.findMany({ orderBy: [{ sortOrder: "asc" }, { amountBdt: "asc" }] }),
    getLang(),
  ]);
  const bn = lang === "bn";

  return (
    <div className="animate-fade-up space-y-6">
      <PageHeader
        eyebrow={bn ? "সুপার অ্যাডমিন" : "Super Admin"}
        title={bn ? "বিকাশ ও ক্রেডিট প্যাকেজ" : "bKash & Credit packages"}
        description={
          bn
            ? "বিকাশ Send Money নম্বর সেট করুন এবং কত টাকায় কত ক্রেডিট দেওয়া হবে তা নির্ধারণ করুন।"
            : "Configure your bKash Send Money number and decide how many credits each package gives."
        }
      />

      <BillingSettingsCard
        bkashNumber={setting?.bkashNumber ?? ""}
        bkashNote={setting?.bkashNote ?? ""}
        lang={lang}
      />

      <CreditPackagesCard packages={packages} lang={lang} />
    </div>
  );
}
