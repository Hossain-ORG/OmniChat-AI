import { redirect } from "next/navigation";
import { requireSuperAdmin } from "@/lib/auth";
import { pageTitle } from "@/lib/i18n-server";

export const generateMetadata = pageTitle("Orders", "অর্ডার");

export default async function AdminOrdersPage() {
  await requireSuperAdmin();
  redirect("/admin");
}
