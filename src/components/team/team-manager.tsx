"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Activity, Clock, Eye, Crown, Loader2, Mail, Pencil, RefreshCw, Trash2, UserPlus, Users, X } from "lucide-react";
import { toast } from "@/lib/toast";
import { localDigits, type Lang } from "@/lib/i18n";
import { permissionLabel, type PermissionValue } from "@/lib/permissions";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { StatCard, StatGrid } from "@/components/shared/stat-card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { InviteLinkShare } from "@/components/team/member-editor-form";
import {
  removeModeratorAction,
  transferOwnershipAction,
  renewInviteAction,
  revokeInviteAction,
} from "@/server/actions/team";

export interface TeamMemberView {
  id: string;
  userId: string;
  role: "OWNER" | "MODERATOR";
  permissions: PermissionValue[];
  name: string;
  email: string;
  image: string | null;
  joinedAt: string;
  lastActiveAt: string | null;
  /** False = signed up but never confirmed the email (can't log in yet). */
  emailVerified: boolean;
  lastLoginAt: string | null;
  /** Last 30 days */
  stats: { replies: number; orderChanges: number; activity: number; openChats: number };
}

export interface TeamInviteView {
  id: string;
  email: string;
  permissions: PermissionValue[];
  expiresAt: string;
  expired: boolean;
  /** They opened an account with this email but haven't confirmed it yet: joins on confirmation. */
  awaitingConfirm: boolean;
}

type ConfirmState = { kind: "remove"; member: TeamMemberView } | { kind: "revoke"; invite: TeamInviteView } | null;

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("");
}

function lastActiveText(iso: string | null, lang: Lang): string {
  const bn = lang === "bn";
  if (!iso) return bn ? "এখনো ড্যাশবোর্ড খোলেননি" : "Hasn't opened the dashboard yet";
  const minutes = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 60_000));
  const n = (v: number) => localDigits(v, lang);
  if (minutes < 10) return bn ? "এখন সক্রিয়" : "Active now";
  if (minutes < 60) return bn ? `শেষ সক্রিয়: ${n(minutes)} মিনিট আগে` : `Last active ${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return bn ? `শেষ সক্রিয়: ${n(hours)} ঘণ্টা আগে` : `Last active ${hours} h ago`;
  const days = Math.floor(hours / 24);
  return bn ? `শেষ সক্রিয়: ${n(days)} দিন আগে` : `Last active ${days} d ago`;
}

/** One clear state per member: can't log in yet / never logged in / online / last seen. */
function MemberStatus({ m, lang }: { m: TeamMemberView; lang: Lang }) {
  const bn = lang === "bn";
  if (!m.emailVerified) {
    return <Badge variant="warning">{bn ? "লগইন বাকি" : "Not logged in yet"}</Badge>;
  }
  if (!m.lastLoginAt && !m.lastActiveAt) {
    return <Badge variant="warning">{bn ? "এখনো লগইন করেননি" : "Never logged in"}</Badge>;
  }
  const online = m.lastActiveAt && Date.now() - new Date(m.lastActiveAt).getTime() < 10 * 60_000;
  return (
    <div className="space-y-1">
      {online ? (
        <Badge variant="success">{bn ? "অনলাইন" : "Online"}</Badge>
      ) : (
        <Badge variant="muted">{bn ? "অফলাইন" : "Offline"}</Badge>
      )}
      {!online && <p className="text-[11px] text-muted-foreground">{lastActiveText(m.lastActiveAt, lang)}</p>}
    </div>
  );
}

function StatsCell({ stats, lang }: { stats: TeamMemberView["stats"]; lang: Lang }) {
  const bn = lang === "bn";
  const n = (v: number) => localDigits(v, lang);
  const items = [
    { label: bn ? "রিপ্লাই" : "Replies", value: stats.replies },
    { label: bn ? "আপডেট" : "Updates", value: stats.orderChanges },
    { label: bn ? "চ্যাট" : "Chats", value: stats.openChats },
  ];
  return (
    <div className="grid w-max grid-cols-3 gap-3">
      {items.map((i) => (
        <div key={i.label} className="text-center">
          <p className="text-sm font-semibold tabular-nums text-white">{n(i.value)}</p>
          <p className="text-[10px] text-muted-foreground">{i.label}</p>
        </div>
      ))}
    </div>
  );
}

function ModuleBadges({ modules, bn }: { modules: PermissionValue[]; bn: boolean }) {
  if (modules.length === 0) {
    return <span className="text-xs text-muted-foreground">{bn ? "কোনো অনুমতি নেই" : "No access"}</span>;
  }
  return (
    <div className="flex flex-wrap gap-1.5">
      {modules.map((m) => (
        <Badge key={m} variant={m.endsWith(":view") ? "outline" : "muted"} className="font-normal">
          {permissionLabel(m, bn ? "bn" : "en")}
        </Badge>
      ))}
    </div>
  );
}

export function TeamManager({
  lang,
  businessName,
  maxModerators,
  seatsUsed,
  members,
  invites,
}: {
  lang: Lang;
  businessName: string;
  maxModerators: number;
  seatsUsed: number;
  members: TeamMemberView[];
  invites: TeamInviteView[];
}) {
  const bn = lang === "bn";
  const router = useRouter();
  const n = (v: number) => localDigits(v, lang);

  const [confirm, setConfirm] = useState<ConfirmState>(null);
  const [confirmPending, setConfirmPending] = useState(false);
  const [shareLink, setShareLink] = useState<{ link: string; email: string; emailed: boolean } | null>(null);
  const [renewingId, setRenewingId] = useState<string | null>(null);
  const [transferTo, setTransferTo] = useState<TeamMemberView | null>(null);

  const full = seatsUsed >= maxModerators;
  const activeNow = members.filter(
    (m) => m.role !== "OWNER" && m.lastActiveAt && Date.now() - new Date(m.lastActiveAt).getTime() < 10 * 60_000,
  ).length;

  async function runConfirm() {
    if (!confirm) return;
    setConfirmPending(true);
    const result =
      confirm.kind === "remove"
        ? await removeModeratorAction({ membershipId: confirm.member.id })
        : await revokeInviteAction({ inviteId: confirm.invite.id });
    setConfirmPending(false);
    if (result.ok) {
      toast.success(result.message ?? (bn ? "সম্পন্ন" : "Done"));
      setConfirm(null);
      router.refresh();
    } else {
      toast.error(result.message);
    }
  }

  async function renew(invite: TeamInviteView) {
    setRenewingId(invite.id);
    const result = await renewInviteAction({ inviteId: invite.id });
    setRenewingId(null);
    if (result.ok && result.data) {
      setShareLink({ link: result.data.link, email: invite.email, emailed: result.data.emailed });
      router.refresh();
    } else if (!result.ok) {
      toast.error(result.message);
    }
  }

  function daysLeft(iso: string): number {
    return Math.max(0, Math.ceil((new Date(iso).getTime() - Date.now()) / 86_400_000));
  }

  return (
    <>
      <div className="space-y-5">
      <StatGrid cols={4}>
        <StatCard label={bn ? "মোট সদস্য" : "Members"} value={n(members.length)} hint={bn ? "মালিকসহ" : "Owner included"} icon={<Users />} tone="brand" />
        <StatCard
          label={bn ? "মডারেটর সিট" : "Moderator seats"}
          value={`${n(seatsUsed)}/${n(maxModerators)}`}
          hint={bn ? "পেন্ডিং ইনভাইটসহ" : "Pending invites included"}
          icon={<UserPlus />}
          tone={full ? "rose" : "violet"}
        />
        <StatCard
          label={bn ? "পেন্ডিং ইনভাইট" : "Pending invites"}
          value={n(invites.filter((i) => !i.expired).length)}
          hint={bn ? `${n(invites.filter((i) => i.expired).length)}টির মেয়াদ শেষ` : `${invites.filter((i) => i.expired).length} expired`}
          icon={<Mail />}
          tone="amber"
        />
        <StatCard
          label={bn ? "এখন সক্রিয়" : "Active now"}
          value={n(activeNow)}
          hint={bn ? "গত ১০ মিনিটে" : "In the last 10 min"}
          icon={<Activity />}
          tone="emerald"
        />
      </StatGrid>

      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.06] p-4 sm:px-6">
          <div>
            <h2 className="font-semibold">{bn ? "টিম মেম্বার" : "Team members"}</h2>
            <p className="text-xs text-muted-foreground">
              {bn ? "পরিসংখ্যান গত ৩০ দিনের।" : "Stats cover the last 30 days."}
            </p>
          </div>
          {full ? (
            <Button disabled className="w-full sm:w-auto">
              <UserPlus /> {bn ? "মডারেটর যোগ করুন" : "Add moderator"}
            </Button>
          ) : (
            <Button asChild className="w-full sm:w-auto">
              <Link href="/dashboard/team/new">
                <UserPlus /> {bn ? "মডারেটর যোগ করুন" : "Add moderator"}
              </Link>
            </Button>
          )}
        </div>

        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{bn ? "সদস্য" : "Member"}</TableHead>
              <TableHead>{bn ? "অনুমতি" : "Access"}</TableHead>
              <TableHead>{bn ? "গত ৩০ দিন" : "Last 30 days"}</TableHead>
              <TableHead>{bn ? "অবস্থা" : "Status"}</TableHead>
              <TableHead className="text-right">{bn ? "অ্যাকশন" : "Actions"}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {members.map((m) => (
              <TableRow key={m.id}>
                <TableCell>
                  <div className="flex min-w-[200px] items-center gap-3">
                    <Avatar className="h-9 w-9 shrink-0">
                      {m.image && <AvatarImage src={m.image} alt="" />}
                      <AvatarFallback>{initials(m.name)}</AvatarFallback>
                    </Avatar>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="truncate font-medium">{m.name}</span>
                        <Badge variant={m.role === "OWNER" ? "brand" : "info"}>
                          {m.role === "OWNER" ? (bn ? "মালিক" : "Owner") : bn ? "মডারেটর" : "Moderator"}
                        </Badge>
                      </div>
                      <p className="truncate text-xs text-muted-foreground">{m.email}</p>
                    </div>
                  </div>
                </TableCell>
                <TableCell className="min-w-[220px] max-w-[360px]">
                  {m.role === "OWNER" ? (
                    <span className="text-xs text-muted-foreground">{bn ? "সব অংশে পূর্ণ অ্যাক্সেস" : "Full access to everything"}</span>
                  ) : (
                    <ModuleBadges modules={m.permissions} bn={bn} />
                  )}
                </TableCell>
                <TableCell>
                  <StatsCell stats={m.stats} lang={lang} />
                </TableCell>
                <TableCell className="whitespace-nowrap">
                  <MemberStatus m={m} lang={lang} />
                </TableCell>
                <TableCell className="text-right">
                  <div className="flex justify-end gap-1">
                    <Button asChild size="icon" variant="ghost" className="h-8 w-8 text-sky-300 hover:text-sky-200" title={bn ? "বিস্তারিত দেখুন" : "View details"}>
                      <Link href={`/dashboard/team/${m.id}`} aria-label={bn ? `${m.name}-এর বিস্তারিত` : `View ${m.name}`}>
                        <Eye className="h-4 w-4" />
                      </Link>
                    </Button>
                  {m.role !== "OWNER" && (
                    <>
                      <Button asChild size="icon" variant="ghost" className="h-8 w-8" title={bn ? "এডিট" : "Edit"}>
                        <Link href={`/dashboard/team/${m.id}/edit`} aria-label={bn ? `${m.name} এডিট` : `Edit ${m.name}`}>
                          <Pencil className="h-4 w-4" />
                        </Link>
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-8 w-8 text-amber-300 hover:text-amber-200"
                        title={bn ? "মালিক বানান" : "Make owner"}
                        aria-label={bn ? `${m.name}-কে মালিক বানান` : `Make ${m.name} owner`}
                        onClick={() => setTransferTo(m)}
                      >
                        <Crown className="h-4 w-4" />
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-8 w-8 text-rose-400 hover:text-rose-300"
                        title={bn ? "সরান" : "Remove"}
                        aria-label={bn ? `${m.name}-কে সরান` : `Remove ${m.name}`}
                        onClick={() => setConfirm({ kind: "remove", member: m })}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </>
                  )}
                  </div>
                </TableCell>
              </TableRow>
            ))}

            {invites.map((i) => (
              <TableRow key={i.id}>
                <TableCell>
                  <div className="flex min-w-[200px] items-center gap-3">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/[0.05] text-muted-foreground">
                      <Mail className="h-4 w-4" />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate font-medium">{i.email}</p>
                      <p className="text-xs text-muted-foreground">
                        {i.awaitingConfirm
                          ? bn
                            ? "অ্যাকাউন্ট খুলেছেন, ইমেইল কনফার্ম করলেই যোগ হবেন"
                            : "Signed up; joins after confirming the email"
                          : bn
                            ? "ইনভাইট করা হয়েছে"
                            : "Invited"}
                      </p>
                    </div>
                  </div>
                </TableCell>
                <TableCell className="min-w-[220px] max-w-[360px]">
                  <ModuleBadges modules={i.permissions} bn={bn} />
                </TableCell>
                <TableCell className="text-xs text-muted-foreground">—</TableCell>
                <TableCell className="whitespace-nowrap">
                  {i.expired ? (
                    <Badge variant="destructive">{bn ? "মেয়াদ শেষ" : "Expired"}</Badge>
                  ) : i.awaitingConfirm ? (
                    <Badge variant="info">{bn ? "ইমেইল কনফার্ম বাকি" : "Email not confirmed"}</Badge>
                  ) : (
                    <Badge variant="warning">
                      <Clock className="mr-1 h-3 w-3" />
                      {bn ? `পেন্ডিং · ${n(daysLeft(i.expiresAt))} দিন বাকি` : `Pending · ${daysLeft(i.expiresAt)} days left`}
                    </Badge>
                  )}
                </TableCell>
                <TableCell className="text-right">
                  <div className="flex justify-end gap-1">
                    <Button size="sm" variant="outline" disabled={renewingId === i.id} onClick={() => renew(i)}>
                      {renewingId === i.id ? <Loader2 className="animate-spin" /> : <RefreshCw />}
                      {bn ? "লিংক পাঠান" : "Send link"}
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="text-rose-400 hover:text-rose-300"
                      onClick={() => setConfirm({ kind: "revoke", invite: i })}
                    >
                      <X /> {bn ? "বাতিল" : "Revoke"}
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>

        {members.length <= 1 && invites.length === 0 && (
          <p className="p-6 text-center text-sm text-muted-foreground">
            {bn
              ? "এখনো কোনো মডারেটর নেই। ইনবক্স বা অর্ডার সামলাতে টিমের কাউকে যোগ করুন।"
              : "No moderators yet. Add someone to help with the inbox or orders."}
          </p>
        )}
      </Card>
      </div>


      <Dialog open={Boolean(shareLink)} onOpenChange={(o) => !o && setShareLink(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{bn ? "ইনভাইট লিংক" : "Invite link"}</DialogTitle>
            <DialogDescription>{bn ? "নতুন লিংক তৈরি হয়েছে। আগের লিংক আর কাজ করবে না।" : "A new link was created. The old link no longer works."}</DialogDescription>
          </DialogHeader>
          {shareLink && <InviteLinkShare link={shareLink.link} email={shareLink.email} emailed={shareLink.emailed} lang={lang} />}
        </DialogContent>
      </Dialog>

      {transferTo && (
        <TransferOwnershipDialog
          lang={lang}
          businessName={businessName}
          member={transferTo}
          onClose={() => setTransferTo(null)}
          onDone={() => {
            setTransferTo(null);
            // The team page is owner-only, and we're not the owner any more.
            router.push("/dashboard");
            router.refresh();
          }}
        />
      )}

      <ConfirmDialog
        open={Boolean(confirm)}
        onOpenChange={(o) => !o && setConfirm(null)}
        destructive
        pending={confirmPending}
        onConfirm={runConfirm}
        title={
          confirm?.kind === "remove"
            ? bn
              ? "মডারেটর সরাবেন?"
              : "Remove moderator?"
            : bn
              ? "ইনভাইট বাতিল করবেন?"
              : "Revoke invite?"
        }
        description={
          confirm?.kind === "remove"
            ? bn
              ? `${confirm.member.name} সাথে সাথে এই ব্যবসার ড্যাশবোর্ডে আর ঢুকতে পারবেন না।`
              : `${confirm.member.name} loses access to this business immediately.`
            : confirm?.kind === "revoke"
              ? bn
                ? `${confirm.invite.email}-এর ইনভাইট লিংক আর কাজ করবে না।`
                : `The invite link for ${confirm.invite.email} will stop working.`
              : undefined
        }
        confirmLabel={confirm?.kind === "remove" ? (bn ? "হ্যাঁ, সরান" : "Yes, remove") : bn ? "হ্যাঁ, বাতিল করুন" : "Yes, revoke"}
        cancelLabel={bn ? "ফিরে যান" : "Cancel"}
      />
    </>
  );
}


/** Owner → hand the business to a moderator. Asks for the business name, never window.confirm. */
function TransferOwnershipDialog({
  lang,
  businessName,
  member,
  onClose,
  onDone,
}: {
  lang: Lang;
  businessName: string;
  member: TeamMemberView;
  onClose: () => void;
  onDone: () => void;
}) {
  const bn = lang === "bn";
  const [typed, setTyped] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const matches = typed.trim().toLowerCase() === businessName.trim().toLowerCase();

  async function submit() {
    if (!matches) return;
    setPending(true);
    setError(null);
    const result = await transferOwnershipAction({ membershipId: member.id, confirmName: typed });
    setPending(false);
    if (!result.ok) {
      setError(result.fieldErrors?.confirmName?.[0] ?? result.message);
      return;
    }
    toast.success(result.message ?? (bn ? "মালিকানা হস্তান্তর হয়েছে" : "Ownership transferred"));
    onDone();
  }

  return (
    <Dialog open onOpenChange={(o) => !o && !pending && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{bn ? "মালিকানা হস্তান্তর" : "Transfer ownership"}</DialogTitle>
          <DialogDescription>
            {bn
              ? `${member.name} এই ব্যবসার নতুন মালিক হবেন: টিম, বিলিং, সেটিংস সব তাঁর হাতে যাবে। আপনি সব অংশে পূর্ণ অ্যাক্সেসসহ মডারেটর হয়ে থাকবেন। নতুন মালিক চাইলে আপনাকে সরাতেও পারবেন। এটি আপনি নিজে ফেরাতে পারবেন না।`
              : `${member.name} becomes the owner: team, billing and settings all move to them. You stay as a moderator with full access to every module. The new owner can remove you, and you can't undo this yourself.`}
          </DialogDescription>
        </DialogHeader>
        <form
          className="space-y-2"
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          <Label htmlFor="transfer-confirm">
            {bn ? (
              <>
                নিশ্চিত করতে ব্যবসার নাম লিখুন: <span className="font-semibold">{businessName}</span>
              </>
            ) : (
              <>
                Type the business name to confirm: <span className="font-semibold">{businessName}</span>
              </>
            )}
          </Label>
          <Input
            id="transfer-confirm"
            autoComplete="off"
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            aria-invalid={Boolean(error)}
          />
          {error && <p className="text-xs text-rose-300">{error}</p>}
          <DialogFooter className="gap-2 pt-2">
            <Button type="button" variant="outline" disabled={pending} onClick={onClose}>
              {bn ? "বাতিল" : "Cancel"}
            </Button>
            <Button type="submit" variant="destructive" disabled={!matches || pending}>
              {pending ? <Loader2 className="animate-spin" /> : <Crown />}
              {bn ? "মালিকানা দিন" : "Transfer"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
