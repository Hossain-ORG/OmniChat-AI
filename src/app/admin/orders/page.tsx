import { redirect } from "next/navigation";
import { requireSuperAdmin } from "@/lib/auth";

export const metadata = { title: "Orders" };

export default async function AdminOrdersPage() {
  await requireSuperAdmin();
  redirect("/admin");
}
