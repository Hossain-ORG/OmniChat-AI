import { redirect } from "next/navigation";
import { requireSuperAdmin } from "@/lib/auth";
import { pageTitle } from "@/lib/i18n-server";

export const generateMetadata = pageTitle("Conversations", "কনভারসেশন");

export default async function AdminConversationsPage() {
  await requireSuperAdmin();
  redirect("/admin");
}
