import type { ReactNode } from "react";
import { requireSuperAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getLang } from "@/lib/i18n-server";
import { AppShell } from "@/components/app-shell/app-shell";
import { countUnread } from "@/lib/notification-store";

export const dynamic = "force-dynamic";
export const metadata = { title: { default: "Super Admin", template: "%s · Super Admin" }, robots: { index: false, follow: false } };

/** Every /admin page is gated here; admin server actions re-check the role independently. */
export default async function AdminLayout({ children }: { children: ReactNode }) {
  const admin = await requireSuperAdmin();
  const [memberships, pendingTopups, pendingSupport, lang, bellCount] = await Promise.all([
    prisma.membership.count({ where: { userId: admin.id } }),
    prisma.creditTopupRequest.count({ where: { status: "PENDING" } }),
    prisma.supportThread.count({ where: { unreadByAdmin: { gt: 0 } } }),
    getLang(),
    countUnread({ kind: "admin", userId: admin.id }),
  ]);

  return (
    <AppShell
      variant="admin"
      lang={lang}
      pendingTopups={pendingTopups}
      pendingSupport={pendingSupport}
      bellCount={bellCount}
      user={{ name: admin.name, email: admin.email, image: admin.image, isSuperAdmin: true, hasWorkspace: memberships > 0 }}
    >
      {children}
    </AppShell>
  );
}
