import { redirect } from "next/navigation";

/** The history now lives in one list on the top-up page; old links still land there. */
export default function TopupHistoryPage() {
  redirect("/dashboard/topup?show=topups");
}
