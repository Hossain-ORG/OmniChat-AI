import { requireModule } from "@/lib/auth";
import { getI18n, pageTitle } from "@/lib/i18n-server";
import { prisma } from "@/lib/prisma";
import { PageHeader } from "@/components/shared/page-header";
import { ProductForm } from "@/components/merchant/product-dialog";

export const dynamic = "force-dynamic";
export const generateMetadata = pageTitle("Add product", "পণ্য যোগ করুন");

export default async function NewProductPage() {
  const [{ workspace }, { lang }] = await Promise.all([requireModule("products", { edit: true }), getI18n()]);
  const bn = lang === "bn";

  const categoryRows = await prisma.product.findMany({
    where: { workspaceId: workspace.id, category: { not: null } },
    select: { category: true },
    distinct: ["category"],
    orderBy: { category: "asc" },
  });
  const existingCategories = categoryRows
    .map((r) => r.category?.trim())
    .filter((c): c is string => Boolean(c));

  return (
    <div className="animate-fade-up space-y-5">
      <PageHeader
        backHref="/dashboard/products"
        backLabel={bn ? "সব পণ্য" : "All products"}
        eyebrow={bn ? "ক্যাটালগ" : "Catalog"}
        title={bn ? "নতুন পণ্য যোগ করুন" : "Add a product"}
        description={
          bn
            ? "পণ্যের তথ্য, ভ্যারিয়েন্ট অনুযায়ী স্টক ও ছবি যোগ করুন — AI এগুলো দেখে উত্তর দেয়।"
            : "Add product details, variant-wise stock, and photos — the AI uses these to answer customers."
        }
      />

      <ProductForm existingCategories={existingCategories} lang={lang} />
    </div>
  );
}
