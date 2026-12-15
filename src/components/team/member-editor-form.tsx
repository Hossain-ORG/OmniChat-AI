"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCircle2, Eye, EyeOff, Loader2, Pencil, Send } from "lucide-react";
import { toast } from "@/lib/toast";
import { localDigits, type Lang } from "@/lib/i18n";
import {
  MODULES,
  MODULE_LABELS,
  PERMISSION_PRESETS,
  TOGGLE_MODULES,
  viewKey,
  type AccessLevel,
  type ModuleKey,
  type PermissionValue,
} from "@/lib/permissions";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CopyButton } from "@/components/shared/copy-button";
import { WhatsappIcon } from "@/components/shared/brand-icons";
import { inviteModeratorAction, updateModeratorAction } from "@/server/actions/team";

export interface EditableMember {
  id: string;
  name: string;
  email: string;
  image: string | null;
  permissions: PermissionValue[];
}

/** What each section lets a moderator do, shown under its name. */
const MODULE_HINTS: Record<ModuleKey, { bn: string; en: string }> = {
  dashboard: { bn: "ওভারভিউ পেজের হিসাব ও চার্ট", en: "Overview page numbers and charts" },
  announcements: { bn: "প্ল্যাটফর্মের ঘোষণা পড়া", en: "Read platform announcements" },
  inbox: { bn: "কাস্টমারের চ্যাট পড়া ও রিপ্লাই দেওয়া", en: "Read and reply to customer chats" },
  comments: { bn: "পেজের কমেন্টে রিপ্লাই ও হাইড করা", en: "Reply to and hide page comments" },
  orders: { bn: "অর্ডার দেখা, তৈরি ও স্ট্যাটাস বদলানো", en: "View, create and update orders" },
  bookings: { bn: "বুকিং দেখা, তৈরি ও স্ট্যাটাস বদলানো", en: "View, create and update bookings" },
  products: { bn: "প্রোডাক্ট যোগ, এডিট ও ডিলিট", en: "Add, edit and delete products" },
  services: { bn: "সার্ভিস যোগ, এডিট ও ডিলিট", en: "Add, edit and delete services" },
  creator: { bn: "পোস্টের লিংক, ছবি ও PDF রিসোর্স", en: "Post links, images and PDF resources" },
  channels: { bn: "Facebook পেজ ও Instagram কানেক্ট", en: "Connect Facebook Pages and Instagram" },
  settings: { bn: "ব্যবসার তথ্য ও AI-এর নিয়ম", en: "Business profile and AI rules" },
  billing: { bn: "ক্রেডিট হিসাব ও টপ-আপ", en: "Credit history and top-ups" },
  developer: { bn: "API key ও ওয়েবসাইট সিঙ্ক", en: "API keys and website sync" },
};

/** Display order: customer-facing first, money last. */
const MODULE_ORDER: ModuleKey[] = [
  "dashboard",
  "announcements",
  "inbox",
  "comments",
  "orders",
  "bookings",
  "products",
  "services",
  "creator",
  "channels",
  "settings",
  "developer",
  "billing",
];

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("");
}

/** Invite link + copy / WhatsApp. The link is shown once: only its hash is stored. */
export function InviteLinkShare({ link, email, emailed, lang }: { link: string; email: string; emailed: boolean; lang: Lang }) {
  const bn = lang === "bn";
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">
        {bn
          ? `লিংকটি ${email}-কে পাঠিয়ে দিন (WhatsApp, Messenger ইত্যাদি)। এখনই কপি করে রাখুন, পরে আর দেখা যাবে না।`
          : `Send this link to ${email} (WhatsApp, Messenger…). Copy it now: it can't be shown again.`}
      </p>
      <Input readOnly value={link} onFocus={(e) => e.currentTarget.select()} className="font-mono text-xs" />
      <div className="flex flex-col gap-2 sm:flex-row">
        <CopyButton value={link} label={bn ? "লিংক কপি" : "Copy link"} variant="default" size="default" />
        <Button asChild variant="ghost" className="bg-[#25D366] text-white shadow-[0_8px_24px_-10px_rgb(37_211_102/0.8)] hover:bg-[#1ebe5a] hover:text-white">
          <a href={`https://wa.me/?text=${encodeURIComponent(link)}`} target="_blank" rel="noreferrer">
            <WhatsappIcon className="h-4 w-4" /> WhatsApp
          </a>
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">
        {emailed
          ? bn
            ? "ইমেইলেও পাঠানোর চেষ্টা করা হয়েছে, তবে স্প্যাম ফোল্ডারে যেতে পারে।"
            : "We also tried to email it; it may land in spam."
          : bn
            ? "ইমেইল পাঠানো যায়নি, তাই লিংকটি নিজে পাঠিয়ে দিন।"
            : "The email could not be sent, so share the link yourself."}
      </p>
    </div>
  );
}

function LevelPicker({
  value,
  onChange,
  label,
  bn,
  toggle = false,
}: {
  value: AccessLevel;
  onChange: (level: AccessLevel) => void;
  label: string;
  bn: boolean;
  /** On/off module: only "Off" and "On". */
  toggle?: boolean;
}) {
  const options = toggle
    ? [
        { level: "none" as const, text: bn ? "বন্ধ" : "Off", Icon: EyeOff, on: "bg-slate-600 text-white" },
        { level: "full" as const, text: bn ? "চালু" : "On", Icon: Eye, on: "bg-emerald-600 text-white" },
      ]
    : [
        { level: "none" as const, text: bn ? "বন্ধ" : "Off", Icon: EyeOff, on: "bg-slate-600 text-white" },
        { level: "view" as const, text: bn ? "শুধু দেখা" : "View", Icon: Eye, on: "bg-sky-600 text-white" },
        { level: "full" as const, text: bn ? "পূর্ণ" : "Full", Icon: Pencil, on: "bg-emerald-600 text-white" },
      ];
  return (
    <div role="radiogroup" aria-label={label} className={`grid w-full shrink-0 ${toggle ? "grid-cols-2" : "grid-cols-3"} gap-1 rounded-lg bg-white/[0.04] p-1 sm:w-[280px] lg:w-full xl:w-[260px]`}>
      {options.map(({ level, text, Icon, on }) => (
        <button
          key={level}
          type="button"
          role="radio"
          aria-checked={value === level}
          onClick={() => onChange(level)}
          className={
            "flex items-center justify-center gap-1.5 rounded-md px-2 py-2 text-xs font-medium transition-colors " +
            (value === level ? on : "text-slate-400 hover:bg-white/[0.06] hover:text-white")
          }
        >
          <Icon className="h-3.5 w-3.5" />
          {text}
        </button>
      ))}
    </div>
  );
}

/** Add a moderator (invite) or change an existing moderator's access. Used by /dashboard/team/new and /[id]/edit. */
export function MemberEditorForm({ lang, member }: { lang: Lang; member?: EditableMember }) {
  const bn = lang === "bn";
  const router = useRouter();
  const n = (v: number) => localDigits(v, lang);

  const [email, setEmail] = useState("");
  const [emailError, setEmailError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [invited, setInvited] = useState<{ link: string; email: string; emailed: boolean } | null>(null);
  const [levels, setLevels] = useState<Record<ModuleKey, AccessLevel>>(() => {
    const start = Object.fromEntries(MODULES.map((m) => [m, "none"])) as Record<ModuleKey, AccessLevel>;
    if (member) {
      for (const p of member.permissions) {
        if (p.endsWith(":view")) start[p.slice(0, -5) as ModuleKey] = "view";
        else start[p as ModuleKey] = "full";
      }
    } else {
      for (const m of PERMISSION_PRESETS[0].modules) start[m] = "full";
    }
    return start;
  });

  const activePreset = useMemo(
    () => PERMISSION_PRESETS.find((p) => MODULES.every((m) => levels[m] === (p.modules.includes(m) ? "full" : "none")))?.key ?? null,
    [levels],
  );
  const fullCount = MODULES.filter((m) => levels[m] === "full").length;
  const viewCount = MODULES.filter((m) => levels[m] === "view").length;

  function applyPreset(modules: ModuleKey[]) {
    setLevels(Object.fromEntries(MODULES.map((m) => [m, modules.includes(m) ? "full" : "none"])) as Record<ModuleKey, AccessLevel>);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const permissions: PermissionValue[] = MODULES.flatMap((m) =>
      levels[m] === "full" ? [m] : levels[m] === "view" ? [viewKey(m)] : [],
    );
    if (permissions.length === 0) {
      toast.error(bn ? "অন্তত একটি অংশ চালু করুন" : "Turn on at least one section");
      return;
    }
    setPending(true);
    setEmailError(null);
    if (member) {
      const result = await updateModeratorAction({ membershipId: member.id, permissions });
      setPending(false);
      if (!result.ok) {
        toast.error(result.message);
        return;
      }
      toast.success(result.message ?? (bn ? "সেভ হয়েছে" : "Saved"));
      router.push("/dashboard/team");
      router.refresh();
      return;
    }
    const result = await inviteModeratorAction({ email, permissions });
    setPending(false);
    if (result.ok && result.data) {
      toast.success(result.message ?? (bn ? "ইনভাইট তৈরি হয়েছে" : "Invite created"));
      setInvited({ link: result.data.link, email: email.trim().toLowerCase(), emailed: result.data.emailed });
      window.scrollTo({ top: 0, behavior: "smooth" });
    } else if (!result.ok) {
      if (result.fieldErrors?.email) setEmailError(bn ? "সঠিক ইমেইল দিন" : "Enter a valid email");
      toast.error(result.message);
    }
  }

  if (invited) {
    return (
      <Card>
        <CardContent className="space-y-5 p-5 sm:p-8">
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-300">
              <CheckCircle2 className="h-5 w-5" />
            </span>
            <div>
              <h2 className="text-lg font-semibold text-white">{bn ? "ইনভাইট তৈরি হয়েছে" : "Invite created"}</h2>
              <p className="text-sm text-muted-foreground">
                {bn ? `লিংকটি ${n(7)} দিন কাজ করবে।` : "The link works for 7 days."}
              </p>
            </div>
          </div>
          <InviteLinkShare {...invited} lang={lang} />
          <div className="flex flex-col gap-2 border-t border-white/[0.06] pt-4 sm:flex-row sm:justify-end">
            <Button
              variant="outline"
              onClick={() => {
                setInvited(null);
                setEmail("");
              }}
            >
              {bn ? "আরেকজনকে যোগ করুন" : "Add another"}
            </Button>
            <Button asChild>
              <Link href="/dashboard/team">{bn ? "টিম পেজে ফিরুন" : "Back to team"}</Link>
            </Button>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <form onSubmit={submit} className="space-y-5">
      <div className="grid gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
      <Card>
        <CardContent className="space-y-3 p-4 sm:p-6">
          <h2 className="font-semibold text-white">{member ? (bn ? "মডারেটর" : "Moderator") : bn ? "১. কাকে যোগ করবেন?" : "1. Who are you adding?"}</h2>
          {member ? (
            <div className="flex items-center gap-3">
              <Avatar className="h-10 w-10">
                {member.image && <AvatarImage src={member.image} alt="" />}
                <AvatarFallback>{initials(member.name)}</AvatarFallback>
              </Avatar>
              <div className="min-w-0">
                <p className="truncate font-medium">{member.name}</p>
                <p className="truncate text-sm text-muted-foreground">{member.email}</p>
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              <Label htmlFor="invite-email">{bn ? "ইমেইল" : "Email"}</Label>
              <Input
                id="invite-email"
                type="email"
                autoComplete="off"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder={bn ? "যেমন: rakib@gmail.com" : "e.g. rakib@gmail.com"}
                aria-invalid={Boolean(emailError)}
              />
              {emailError ? (
                <p className="text-xs text-rose-300">{emailError}</p>
              ) : (
                <p className="text-xs text-muted-foreground">
                  {bn ? "এই ইমেইল দিয়েই তাঁকে লগইন বা সাইন আপ করতে হবে।" : "They must log in or sign up with this email."}
                </p>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardContent className="space-y-3 p-4 sm:p-6">
          <div>
            <h2 className="font-semibold text-white">{member ? (bn ? "দ্রুত বাছাই" : "Quick pick") : bn ? "২. দ্রুত বাছাই" : "2. Quick pick"}</h2>
            <p className="text-xs text-muted-foreground">
              {bn ? "একটি বেছে নিন, তারপর নিচে চাইলে বদলাতে পারবেন।" : "Pick one, then fine-tune below if you like."}
            </p>
          </div>
          <div className="grid gap-2 sm:grid-cols-3">
            {PERMISSION_PRESETS.map((p) => {
              const active = activePreset === p.key;
              return (
                <button
                  key={p.key}
                  type="button"
                  onClick={() => applyPreset(p.modules)}
                  className={
                    "rounded-xl border p-3 text-left transition-colors " +
                    (active ? "border-primary bg-primary/10" : "border-white/[0.08] hover:border-white/20 hover:bg-white/[0.03]")
                  }
                >
                  <span className="flex items-center justify-between gap-2 text-sm font-medium text-white">
                    {bn ? p.bn : p.en}
                    {active && <CheckCircle2 className="h-4 w-4 text-primary" />}
                  </span>
                </button>
              );
            })}
          </div>
        </CardContent>
      </Card>

      </div>

      <Card>
        <CardContent className="space-y-5 p-4 sm:p-6">
          <div>
            <h2 className="font-semibold text-white">{member ? (bn ? "অনুমতি" : "Access") : bn ? "৩. অনুমতি" : "3. Access"}</h2>
            <p className="text-xs text-muted-foreground">
              {bn
                ? "বন্ধ = পেজটি দেখবেন না · শুধু দেখা = দেখবেন, কিছু বদলাতে পারবেন না · পূর্ণ = সব করতে পারবেন"
                : "Off = can't open it · View = can look, can't change · Full = can do everything"}
            </p>
          </div>

          <div className="grid gap-2 lg:grid-cols-2">
            {MODULE_ORDER.map((m) => (
              <div
                key={m}
                className="flex flex-col gap-2.5 rounded-xl border border-white/[0.08] px-3 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-4 lg:flex-col lg:items-stretch xl:flex-row xl:items-center"
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium text-white">{MODULE_LABELS[m][bn ? "bn" : "en"]}</p>
                  <p className="text-xs text-muted-foreground">{MODULE_HINTS[m][bn ? "bn" : "en"]}</p>
                </div>
                <LevelPicker
                  value={levels[m]}
                  onChange={(level) => setLevels((prev) => ({ ...prev, [m]: level }))}
                  label={MODULE_LABELS[m][bn ? "bn" : "en"]}
                  bn={bn}
                  toggle={TOGGLE_MODULES.includes(m)}
                />
              </div>
            ))}
          </div>

          <p className="text-xs text-muted-foreground">
            {bn
              ? "অ্যাকাউন্ট পেজ আর সাপোর্ট চ্যাট সবাই পান। টিম আর অ্যাক্টিভিটি পেজ শুধু মালিকের।"
              : "Account and support chat are open to everyone. Team and activity pages are owner-only."}
          </p>
        </CardContent>
      </Card>

      {/* Sticky action bar: always reachable on long forms and small screens. */}
      <div className="sticky bottom-3 z-30 rounded-xl border border-white/[0.08] bg-background/95 shadow-lg backdrop-blur">
        <div className="flex flex-col gap-2 px-3 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-4">
          <p className="text-xs text-muted-foreground">
            {bn
              ? `${n(fullCount)}টি অংশে পূর্ণ · ${n(viewCount)}টি অংশে শুধু দেখা`
              : `${fullCount} full · ${viewCount} view-only`}
          </p>
          <div className="flex gap-2">
            <Button asChild type="button" variant="outline" className="flex-1 sm:flex-none">
              <Link href="/dashboard/team">{bn ? "বাতিল" : "Cancel"}</Link>
            </Button>
            <Button type="submit" disabled={pending} className="flex-1 sm:flex-none">
              {pending ? <Loader2 className="animate-spin" /> : member ? null : <Send />}
              {member ? (bn ? "সেভ করুন" : "Save") : bn ? "ইনভাইট পাঠান" : "Send invite"}
            </Button>
          </div>
        </div>
      </div>
    </form>
  );
}
