import { KeyRound, UserRound } from "lucide-react";
import { requireSuperAdmin } from "@/lib/auth";
import { loadDevices } from "@/lib/devices";
import { getI18n, pageTitle } from "@/lib/i18n-server";
import { PageHeader } from "@/components/shared/page-header";
import { AccountTabs } from "@/components/merchant/account-tabs";
import { DevicesCard } from "@/components/merchant/devices-list";
import { PasswordForm, ProfileForm } from "@/components/merchant/account-forms";
import { ProfileAvatarEditor } from "@/components/merchant/profile-avatar-editor";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export const dynamic = "force-dynamic";
export const generateMetadata = pageTitle("Account", "অ্যাকাউন্ট");

/** The Super Admin's own account: profile, password and the devices signed in to it. */
export default async function AdminAccountPage() {
  const admin = await requireSuperAdmin();
  const { lang, t } = await getI18n();
  const a = t.account;
  const bn = lang === "bn";
  const devices = await loadDevices(admin.id);

  return (
    <div className="animate-fade-up">
      <PageHeader eyebrow={bn ? "সুপার অ্যাডমিন" : "Super Admin"} title={a.title} description={a.sub} />

      <div className="mb-6 flex items-center gap-4 rounded-2xl border border-white/[0.07] bg-gradient-to-r from-[#1f5bff]/15 via-[#9b1cff]/10 to-[#ff4f8b]/10 p-5">
        <ProfileAvatarEditor name={admin.name} image={admin.image} orgName="Aialap" lang={lang} />
        <div className="min-w-0">
          <p className="truncate text-xl font-semibold text-white">{admin.name}</p>
          <p className="truncate text-sm text-slate-400">{admin.email}</p>
          <p className="mt-1 text-xs text-slate-500">
            {bn ? "সুপার অ্যাডমিন · ছবি বদলাতে ছবিতে চাপুন" : "Super Admin · Click the photo to change it"}
          </p>
        </div>
      </div>

      <AccountTabs
        lang={lang}
        profile={
          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <UserRound className="h-4 w-4 text-[#7db4ff]" /> {a.profile}
                </CardTitle>
                <CardDescription>{a.profileSub}</CardDescription>
              </CardHeader>
              <CardContent>
                <ProfileForm lang={lang} name={admin.name} email={admin.email} />
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <KeyRound className="h-4 w-4 text-[#ff7aa8]" /> {a.password}
                </CardTitle>
                <CardDescription>{a.passwordSub}</CardDescription>
              </CardHeader>
              <CardContent>
                <PasswordForm lang={lang} hasPassword={!!admin.passwordHash} />
              </CardContent>
            </Card>
          </div>
        }
        devices={<DevicesCard devices={devices} lang={lang} />}
      />
    </div>
  );
}
