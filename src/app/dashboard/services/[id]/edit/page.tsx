import { notFound } from "next/navigation";
import { requireModule } from "@/lib/auth";
import { getI18n, pageTitle } from "@/lib/i18n-server";
import { prisma } from "@/lib/prisma";
import { idSchema } from "@/lib/validations/common";
import { PageHeader } from "@/components/shared/page-header";
import { ServiceForm } from "@/components/merchant/service-form";

export const dynamic = "force-dynamic";
export const generateMetadata = pageTitle("Edit service", "সার্ভিস এডিট");

export default async function EditServicePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const [{ workspace }, { lang }] = await Promise.all([requireModule("services", { edit: true }), getI18n()]);
  const bn = lang === "bn";
  const parsed = idSchema.safeParse((await params).id);
  if (!parsed.success) notFound();

  const [service, categoryRows] = await Promise.all([
    prisma.service.findFirst({ where: { id: parsed.data, workspaceId: workspace.id } }),
    prisma.service.findMany({
      where: { workspaceId: workspace.id, category: { not: null } },
      select: { category: true },
      distinct: ["category"],
      orderBy: { category: "asc" },
    }),
  ]);

  if (!service) notFound();
  const existingCategories = categoryRows.map((r) => r.category?.trim()).filter((c): c is string => Boolean(c));

  return (
    <div className="animate-fade-up space-y-5">
      <PageHeader
        backHref="/dashboard/services"
        backLabel={bn ? "সব সার্ভিস" : "All services"}
        eyebrow={bn ? "সার্ভিস ক্যাটালগ" : "Service Catalog"}
        title={bn ? `সার্ভিস এডিট — ${service.title}` : `Edit — ${service.title}`}
        description={
          bn
            ? "সার্ভিসের তথ্য, প্যাকেজ ও ছবি আপডেট করুন — AI এগুলো দেখে উত্তর দেয়।"
            : "Update service details, packages, and photos — the AI uses these to answer customers."
        }
      />

      <ServiceForm service={service} existingCategories={existingCategories} lang={lang} />
    </div>
  );
}
