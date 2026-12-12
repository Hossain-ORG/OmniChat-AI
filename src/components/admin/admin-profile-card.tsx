"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { KeyRound, Loader2, Pencil, Save } from "lucide-react";
import type { z } from "zod";
import { DICTS, type Lang } from "@/lib/i18n";
import { handleActionResult, handleInvalidForm } from "@/lib/form-feedback";
import { initials } from "@/lib/utils";
import { passwordChangeSchema, profileSchema } from "@/lib/validations/account";
import { changePasswordAction, updateAvatarAction, updateProfileAction } from "@/server/actions/account";
import { PasswordInput } from "@/components/auth/password-input";
import { ImageUploader } from "@/components/shared/image-uploader";
import { withTopLoader } from "@/components/shared/top-loader";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type ProfileValues = z.infer<typeof profileSchema>;
type PasswordValues = z.input<typeof passwordChangeSchema>;

export function AdminProfileCard({
  initial,
  lang = "en",
}: {
  initial: { name: string; email: string; image: string | null; hasPassword: boolean };
  lang?: Lang;
}) {
  const bn = lang === "bn";
  const t = DICTS[lang].account;
  const router = useRouter();

  const [editOpen, setEditOpen] = useState(false);
  const [passwordOpen, setPasswordOpen] = useState(false);

  const [image, setImage] = useState(initial.image ?? "");
  const [savedImage, setSavedImage] = useState(initial.image ?? "");

  const profileForm = useForm<ProfileValues>({
    resolver: zodResolver(profileSchema),
    mode: "onChange",
    defaultValues: { name: initial.name },
  });

  const passwordForm = useForm<PasswordValues>({
    resolver: zodResolver(passwordChangeSchema),
    mode: "onChange",
    defaultValues: { currentPassword: "", newPassword: "", confirmPassword: "" },
  });

  const openEditModal = () => {
    profileForm.reset({ name: initial.name });
    setImage(initial.image ?? "");
    setSavedImage(initial.image ?? "");
    setEditOpen(true);
  };

  const openPasswordModal = () => {
    passwordForm.reset({ currentPassword: "", newPassword: "", confirmPassword: "" });
    setPasswordOpen(true);
  };

  const onProfileSubmit = profileForm.handleSubmit(async (values) => {
    const trimmedName = values.name.trim();
    const nameChanged = trimmedName !== initial.name;
    const imageChanged = image !== savedImage;

    if (imageChanged) {
      const avatarRes = await withTopLoader(() => updateAvatarAction({ image }));
      if (!handleActionResult(avatarRes)) return;
      setSavedImage(image);
    }

    if (nameChanged || !imageChanged) {
      const profileRes = await withTopLoader(() => updateProfileAction({ name: trimmedName }));
      if (!handleActionResult(profileRes, profileForm)) return;
      profileForm.reset({ name: trimmedName });
    }

    setEditOpen(false);
    router.refresh();
  }, handleInvalidForm);

  const onPasswordSubmit = passwordForm.handleSubmit(async (values) => {
    const res = await withTopLoader(() => changePasswordAction(values));
    if (handleActionResult(res, passwordForm)) {
      passwordForm.reset({ currentPassword: "", newPassword: "", confirmPassword: "" });
      setPasswordOpen(false);
      router.refresh();
    }
  }, handleInvalidForm);

  return (
    <>
      <Card>
        <CardContent className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-center gap-4">
            <span className="shrink-0 rounded-full bg-gradient-to-br from-[#1a7bff] via-[#8b5cff] to-[#ff4f8b] p-[2px]">
              <Avatar className="h-14 w-14 border-2 border-[#0b0d14]">
                <AvatarImage src={initial.image ?? undefined} alt={initial.name} />
                <AvatarFallback className="bg-[#151826] text-base font-semibold text-white">
                  {initials(initial.name)}
                </AvatarFallback>
              </Avatar>
            </span>
            <div className="min-w-0">
              <p className="truncate text-base font-semibold text-white">{initial.name}</p>
              <p className="truncate text-sm text-muted-foreground">{initial.email}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" variant="outline" size="sm" onClick={openEditModal}>
              <Pencil className="h-3.5 w-3.5" />
              {bn ? "এডিট" : "Edit"}
            </Button>
            <Button type="button" variant="outline" size="sm" onClick={openPasswordModal}>
              <KeyRound className="h-3.5 w-3.5" />
              {bn ? "পাসওয়ার্ড পরিবর্তন" : "Change password"}
            </Button>
          </div>
        </CardContent>
      </Card>

      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent className="flex max-h-[90vh] max-w-md flex-col gap-0 overflow-hidden p-0">
          <DialogHeader className="shrink-0 border-b border-white/[0.08] px-6 py-4 pr-12">
            <DialogTitle>{bn ? "প্রোফাইল এডিট করুন" : "Edit profile"}</DialogTitle>
            <DialogDescription>
              {bn ? "আপনার নাম ও প্রোফাইল ছবি আপডেট করুন।" : "Update your display name and profile photo."}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={onProfileSubmit} className="flex min-h-0 flex-1 flex-col" noValidate>
            <div className="scrollbar-thin flex-1 space-y-4 overflow-y-auto px-6 py-4">
              <div className="space-y-2">
                <Label htmlFor="admin-name">{bn ? "নাম" : "Name"}</Label>
                <Input
                  id="admin-name"
                  placeholder={bn ? "যেমন: Platform Admin" : "e.g. Platform Admin"}
                  aria-invalid={!!profileForm.formState.errors.name}
                  {...profileForm.register("name")}
                />
                {profileForm.formState.errors.name && (
                  <p className="text-xs text-rose-400">{profileForm.formState.errors.name.message}</p>
                )}
              </div>

              <div className="space-y-2">
                <Label>{bn ? "প্রোফাইল ছবি" : "Profile photo"}</Label>
                <ImageUploader
                  kind="avatar"
                  lockSquare
                  value={image}
                  savedUrl={savedImage}
                  onChange={setImage}
                  nameHint={profileForm.watch("name") || initial.name}
                  label={bn ? "প্রোফাইল ছবি আপলোড করুন" : "Upload profile photo"}
                  lang={lang}
                />
              </div>
            </div>

            <DialogFooter className="shrink-0 border-t border-white/[0.08] bg-background/95 px-6 py-4">
              <Button type="button" variant="outline" onClick={() => setEditOpen(false)}>
                {bn ? "বাতিল" : "Cancel"}
              </Button>
              <Button type="submit" disabled={profileForm.formState.isSubmitting}>
                {profileForm.formState.isSubmitting ? <Loader2 className="animate-spin" /> : <Save />}
                {bn ? "সেভ করুন" : "Save"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={passwordOpen} onOpenChange={setPasswordOpen}>
        <DialogContent className="flex max-h-[90vh] max-w-md flex-col gap-0 overflow-hidden p-0">
          <DialogHeader className="shrink-0 border-b border-white/[0.08] px-6 py-4 pr-12">
            <DialogTitle>{bn ? "পাসওয়ার্ড পরিবর্তন করুন" : "Change password"}</DialogTitle>
            <DialogDescription>
              {bn ? "আপনার অ্যাকাউন্টের পাসওয়ার্ড আপডেট করুন।" : "Update your account password."}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={onPasswordSubmit} className="flex min-h-0 flex-1 flex-col" noValidate>
            <div className="scrollbar-thin flex-1 space-y-4 overflow-y-auto px-6 py-4">
              {!initial.hasPassword && (
                <p className="rounded-lg border border-sky-400/20 bg-sky-400/10 px-3 py-2 text-xs text-sky-200">
                  {t.googleOnly}
                </p>
              )}
              {initial.hasPassword && (
                <div className="space-y-2">
                  <Label htmlFor="admin-current-password">{t.current}</Label>
                  <PasswordInput
                    id="admin-current-password"
                    placeholder={bn ? "বর্তমান পাসওয়ার্ড লিখুন" : "Enter current password"}
                    autoComplete="current-password"
                    aria-invalid={!!passwordForm.formState.errors.currentPassword}
                    {...passwordForm.register("currentPassword")}
                  />
                  {passwordForm.formState.errors.currentPassword && (
                    <p className="text-xs text-rose-400">{passwordForm.formState.errors.currentPassword.message}</p>
                  )}
                </div>
              )}
              <div className="space-y-2">
                <Label htmlFor="admin-new-password">{t.next}</Label>
                <PasswordInput
                  id="admin-new-password"
                  placeholder={bn ? "কমপক্ষে ৮ অক্ষর" : "Minimum 8 characters"}
                  autoComplete="new-password"
                  aria-invalid={!!passwordForm.formState.errors.newPassword}
                  {...passwordForm.register("newPassword", {
                    onChange: () => {
                      if (passwordForm.getValues("confirmPassword")) {
                        void passwordForm.trigger("confirmPassword");
                      }
                    },
                  })}
                />
                {passwordForm.formState.errors.newPassword && (
                  <p className="text-xs text-rose-400">{passwordForm.formState.errors.newPassword.message}</p>
                )}
              </div>
              <div className="space-y-2">
                <Label htmlFor="admin-confirm-password">{t.confirm}</Label>
                <PasswordInput
                  id="admin-confirm-password"
                  placeholder={bn ? "নতুন পাসওয়ার্ড আবার লিখুন" : "Repeat new password"}
                  autoComplete="new-password"
                  aria-invalid={!!passwordForm.formState.errors.confirmPassword}
                  {...passwordForm.register("confirmPassword")}
                />
                {passwordForm.formState.errors.confirmPassword && (
                  <p className="text-xs text-rose-400">{passwordForm.formState.errors.confirmPassword.message}</p>
                )}
              </div>
            </div>

            <DialogFooter className="shrink-0 border-t border-white/[0.08] bg-background/95 px-6 py-4">
              <Button type="button" variant="outline" onClick={() => setPasswordOpen(false)}>
                {bn ? "বাতিল" : "Cancel"}
              </Button>
              <Button type="submit" disabled={passwordForm.formState.isSubmitting}>
                {passwordForm.formState.isSubmitting && <Loader2 className="animate-spin" />}
                {t.change}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
