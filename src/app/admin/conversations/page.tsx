import { redirect } from "next/navigation";
import { requireSuperAdmin } from "@/lib/auth";

export const metadata = { title: "Conversations" };

export default async function AdminConversationsPage() {
  await requireSuperAdmin();
  redirect("/admin");
}
