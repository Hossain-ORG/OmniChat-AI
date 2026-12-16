import { notFound } from "next/navigation";
import { requireModule } from "@/lib/auth";
import { getI18n, pageTitle } from "@/lib/i18n-server";
import { prisma } from "@/lib/prisma";
import { idSchema } from "@/lib/validations/common";
import { PageHeader } from "@/components/shared/page-header";
import { ProductForm } from "@/components/merchant/product-dialog";

export const dynamic = "force-dynamic";
export const generateMetadata = pageTitle("Edit product", "পণ্য এডিট");

export default async function EditProductPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const [{ workspace }, { lang }] = await Promise.all([requireModule("products", { edit: true }), getI18n()]);
  const bn = lang === "bn";
  const parsed = idSchema.safeParse((await params).id);
  if (!parsed.success) notFound();

  const [product, categoryRows] = await Promise.all([
    prisma.product.findFirst({
      where: { id: parsed.data, workspaceId: workspace.id },
    }),
    prisma.product.findMany({
      where: { workspaceId: workspace.id, category: { not: null } },
      select: { category: true },
      distinct: ["category"],
      orderBy: { category: "asc" },
    }),
  ]);

  if (!product) notFound();

  const existingCategories = categoryRows
    .map((r) => r.category?.trim())
    .filter((c): c is string => Boolean(c));

  return (
    <div className="animate-fade-up space-y-5">
      <PageHeader
        backHref="/dashboard/products"
        backLabel={bn ? "সব পণ্য" : "All products"}
        eyebrow={bn ? "ক্যাটালগ" : "Catalog"}
        title={bn ? `পণ্য এডিট — ${product.title}` : `Edit — ${product.title}`}
        description={
          bn
            ? "পণ্যের তথ্য, ভ্যারিয়েন্ট অনুযায়ী স্টক ও ছবি আপডেট করুন — AI এগুলো দেখে উত্তর দেয়।"
            : "Update product details, variant-wise stock, and photos — the AI uses these to answer customers."
        }
      />

      <ProductForm product={product} existingCategories={existingCategories} lang={lang} />
    </div>
  );
}
