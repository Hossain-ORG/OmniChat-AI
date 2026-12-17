import { requireSuperAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getLang, pageTitle } from "@/lib/i18n-server";
import { PageHeader } from "@/components/shared/page-header";
import { CreditPackagesCard } from "@/components/admin/billing-manager";

export const dynamic = "force-dynamic";
export const generateMetadata = pageTitle("Credit packages", "ক্রেডিট প্যাকেজ");

export default async function AdminBillingPage() {
  await requireSuperAdmin();
  const [packages, lang] = await Promise.all([
    prisma.creditPackage.findMany({ orderBy: [{ sortOrder: "asc" }, { amountBdt: "asc" }] }),
    getLang(),
  ]);
  const bn = lang === "bn";

  return (
    <div className="animate-fade-up space-y-6">
      <PageHeader
        eyebrow={bn ? "সুপার অ্যাডমিন" : "Super Admin"}
        title={bn ? "ক্রেডিট প্যাকেজ" : "Credit packages"}
        description={
          bn
            ? "কত টাকায় কত ক্রেডিট দেওয়া হবে তা ঠিক করুন। পেমেন্ট RFC Pay (বিকাশ, নগদ, রকেট) দিয়ে নেওয়া হয়।"
            : "Decide how many credits each package gives. Payments are taken through RFC Pay (bKash, Nagad, Rocket)."
        }
      />

      <CreditPackagesCard packages={packages} lang={lang} />
    </div>
  );
}
