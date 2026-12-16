import { requireModule } from "@/lib/auth";
import { getI18n, pageTitle } from "@/lib/i18n-server";
import { prisma } from "@/lib/prisma";
import { PageHeader } from "@/components/shared/page-header";
import { ServiceForm } from "@/components/merchant/service-form";

export const dynamic = "force-dynamic";
export const generateMetadata = pageTitle("Add service", "সার্ভিস যোগ করুন");

export default async function NewServicePage() {
  const [{ workspace }, { lang }] = await Promise.all([requireModule("services", { edit: true }), getI18n()]);
  const bn = lang === "bn";

  const categoryRows = await prisma.service.findMany({
    where: { workspaceId: workspace.id, category: { not: null } },
    select: { category: true },
    distinct: ["category"],
    orderBy: { category: "asc" },
  });
  const existingCategories = categoryRows.map((r) => r.category?.trim()).filter((c): c is string => Boolean(c));

  return (
    <div className="animate-fade-up space-y-5">
      <PageHeader
        backHref="/dashboard/services"
        backLabel={bn ? "সব সার্ভিস" : "All services"}
        eyebrow={bn ? "সার্ভিস ক্যাটালগ" : "Service Catalog"}
        title={bn ? "নতুন সার্ভিস যোগ করুন" : "Add a service"}
        description={
          bn
            ? "সার্ভিসের নাম, ফি, সময়কাল, প্যাকেজ ও ছবি যোগ করুন — AI এগুলো দেখে উত্তর দেয়।"
            : "Add service details, fee, duration, packages, and photos — the AI uses these to answer customers."
        }
      />

      <ServiceForm existingCategories={existingCategories} lang={lang} />
    </div>
  );
}
