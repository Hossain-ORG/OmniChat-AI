import type { ReactNode } from "react";
import { requireSuperAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getLang } from "@/lib/i18n-server";
import { AppShell } from "@/components/app-shell/app-shell";

export const dynamic = "force-dynamic";
export const metadata = { title: { default: "Super Admin", template: "%s · Super Admin" } };

/** Every /admin page is gated here; admin server actions re-check the role independently. */
export default async function AdminLayout({ children }: { children: ReactNode }) {
  const admin = await requireSuperAdmin();
  const [memberships, lang] = await Promise.all([prisma.membership.count({ where: { userId: admin.id } }), getLang()]);

  return (
    <AppShell
      variant="admin"
      lang={lang}
      user={{ name: admin.name, email: admin.email, image: admin.image, isSuperAdmin: true, hasWorkspace: memberships > 0 }}
    >
      {children}
    </AppShell>
  );
}
