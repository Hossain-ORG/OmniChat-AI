import { notFound } from "next/navigation";
import { requireOwner } from "@/lib/auth";
import { getI18n, pageTitle } from "@/lib/i18n-server";
import { prisma } from "@/lib/prisma";
import { normalizePermissions } from "@/lib/permissions";
import { idSchema } from "@/lib/validations/common";
import { PageHeader } from "@/components/shared/page-header";
import { MemberEditorForm } from "@/components/team/member-editor-form";

export const dynamic = "force-dynamic";
export const generateMetadata = pageTitle("Moderator access", "মডারেটরের অনুমতি");

export default async function EditModeratorPage({ params }: { params: Promise<{ id: string }> }) {
  const [{ workspace }, { lang }, { id }] = await Promise.all([requireOwner(), getI18n(), params]);
  const bn = lang === "bn";
  const parsed = idSchema.safeParse(id);
  if (!parsed.success) notFound();

  const m = await prisma.membership.findFirst({
    where: { id: parsed.data, workspaceId: workspace.id, role: { not: "OWNER" } },
    select: { id: true, permissions: true, user: { select: { name: true, email: true, image: true } } },
  });
  if (!m) notFound();

  return (
    <div className="animate-fade-up mx-auto max-w-6xl space-y-5">
      <PageHeader
        backHref="/dashboard/team"
        backLabel={bn ? "টিম" : "Team"}
        eyebrow={bn ? "টিম" : "Team"}
        title={bn ? `${m.user.name}-এর অনুমতি` : `Access for ${m.user.name}`}
        description={
          bn
            ? "পরিবর্তন সেভ করার সাথে সাথে কার্যকর হবে।"
            : "Changes take effect as soon as you save."
        }
      />
      <MemberEditorForm
        lang={lang}
        member={{ id: m.id, name: m.user.name, email: m.user.email, image: m.user.image, permissions: normalizePermissions(m.permissions) }}
      />
    </div>
  );
}
