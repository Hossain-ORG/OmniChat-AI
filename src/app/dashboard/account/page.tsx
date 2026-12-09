import { KeyRound, Languages, UserRound } from "lucide-react";
import { requireWorkspace } from "@/lib/auth";
import { getI18n } from "@/lib/i18n-server";
import { PageHeader } from "@/components/shared/page-header";
import { LanguagePicker, PasswordForm, ProfileForm } from "@/components/merchant/account-forms";
import { ProfileAvatarEditor } from "@/components/merchant/profile-avatar-editor";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export const metadata = { title: "Account" };

export default async function AccountPage() {
  const { user, workspace } = await requireWorkspace();
  const { lang, t } = await getI18n();
  const a = t.account;

  return (
    <div className="animate-fade-up">
      <PageHeader eyebrow={a.eyebrow} title={a.title} description={a.sub} />

      <div className="mb-6 flex items-center gap-4 rounded-2xl border border-white/[0.07] bg-gradient-to-r from-[#1a7bff]/15 via-[#8b5cff]/10 to-[#ff4f8b]/10 p-5">
        <ProfileAvatarEditor name={user.name} image={user.image} orgName={workspace.name} lang={lang} />
        <div className="min-w-0">
          <p className="truncate text-xl font-semibold text-white">{user.name}</p>
          <p className="truncate text-sm text-slate-400">{user.email}</p>
          <p className="mt-1 text-xs text-slate-500">{workspace.name} · Click photo to change</p>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <UserRound className="h-4 w-4 text-[#7db4ff]" /> {a.profile}
            </CardTitle>
            <CardDescription>{a.profileSub}</CardDescription>
          </CardHeader>
          <CardContent>
            <ProfileForm lang={lang} name={user.name} email={user.email} />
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
            <PasswordForm lang={lang} hasPassword={!!user.passwordHash} />
          </CardContent>
        </Card>
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Languages className="h-4 w-4 text-[#a78bff]" /> {a.language}
            </CardTitle>
            <CardDescription>{a.languageSub}</CardDescription>
          </CardHeader>
          <CardContent>
            <LanguagePicker lang={lang} />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
