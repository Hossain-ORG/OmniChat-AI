"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  BookOpen,
  Check,
  Code2,
  Copy,
  KeyRound,
  Loader2,
  MessagesSquare,
  Plus,
  ShieldCheck,
  Terminal,
  Trash2,
} from "lucide-react";
import { toast } from "@/lib/toast";
import type { BusinessType } from "@prisma/client";
import type { Lang } from "@/lib/i18n";
import { localDigits } from "@/lib/i18n";
import { formatDateTime, formatNumber, timeAgo } from "@/lib/utils";
import { createWorkspaceApiKeyAction, revokeWorkspaceApiKeyAction } from "@/server/actions/api-keys";
import { withTopLoader } from "@/components/shared/top-loader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

export interface ApiKeyItem {
  id: string;
  name: string;
  keyPrefix: string;
  lastUsedAt: string | null;
  revokedAt: string | null;
  createdAt: string;
}

export function DeveloperApiClient({
  lang,
  baseUrl,
  publicKey,
  workspaceName,
  businessType,
  keys,
  syncedProducts,
  syncedServices,
  readOnly = false,
}: {
  lang: Lang;
  baseUrl: string;
  publicKey: string;
  workspaceName: string;
  businessType: BusinessType;
  keys: ApiKeyItem[];
  syncedProducts: number;
  syncedServices: number;
  /** View-only developer access: no creating or revoking keys. */
  readOnly?: boolean;
}) {
  const bn = lang === "bn";
  const n = (v: number) => localDigits(formatNumber(v), lang);
  const router = useRouter();

  const showProducts = businessType === "PRODUCT_STORE" || businessType === "BOTH";
  const showServices = businessType === "SERVICE_BUSINESS" || businessType === "BOTH";

  const [createOpen, setCreateOpen] = useState(false);
  const [keyName, setKeyName] = useState("");
  const [creating, setCreating] = useState(false);
  const [newRawKey, setNewRawKey] = useState<string | null>(null);
  const [revokeTarget, setRevokeTarget] = useState<ApiKeyItem | null>(null);
  const [revoking, setRevoking] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [exampleScope, setExampleScope] = useState<"products" | "services" | "both">(
    businessType === "BOTH" ? "both" : businessType === "SERVICE_BUSINESS" ? "services" : "products",
  );

  const activeKeys = keys.filter((k) => !k.revokedAt);
  const cleanBase = baseUrl.replace(/\/$/, "");
  const syncEndpoint = `${cleanBase}/api/v1/catalog/sync`;
  const safeTitle = workspaceName.replace(/"/g, "&quot;");
  const widgetSnippet = `<script src="${cleanBase}/widget.js" data-key="${publicKey}" data-title="${safeTitle}" async></script>`;

  const copyText = async (text: string, id: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      toast.success(bn ? "কপি করা হয়েছে" : "Copied to clipboard");
      setTimeout(() => setCopiedId((cur) => (cur === id ? null : cur)), 1800);
    } catch {
      toast.error(bn ? "কপি করা যায়নি" : "Failed to copy");
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!keyName.trim()) {
      toast.error(bn ? "Key-এর একটি নাম দিন" : "Please enter a key name");
      return;
    }
    setCreating(true);
    try {
      const res = await withTopLoader(() => createWorkspaceApiKeyAction({ name: keyName.trim() }));
      if (!res.ok) {
        toast.error(res.message ?? (bn ? "তৈরি করা যায়নি" : "Failed to create key"));
        return;
      }
      setNewRawKey(res.data?.rawKey ?? null);
      setKeyName("");
      setCreateOpen(false);
      toast.success(res.message);
      router.refresh();
    } finally {
      setCreating(false);
    }
  };

  const handleRevoke = async () => {
    if (!revokeTarget) return;
    setRevoking(true);
    try {
      const res = await withTopLoader(() => revokeWorkspaceApiKeyAction(revokeTarget.id));
      if (!res.ok) {
        toast.error(res.message ?? (bn ? "বাতিল করা যায়নি" : "Failed to revoke"));
        return;
      }
      toast.success(res.message);
      setRevokeTarget(null);
      router.refresh();
    } finally {
      setRevoking(false);
    }
  };

  const includeExampleProducts = exampleScope === "products" || exampleScope === "both";
  const includeExampleServices = exampleScope === "services" || exampleScope === "both";

  const samplePayload = JSON.stringify(
    {
      ...(includeExampleProducts
        ? {
            products: [
              {
                externalId: "prod-101",
                title: "Premium Cotton Hoodie",
                price: 1250,
                stock: 25,
                category: "Winter",
                description: "100% cotton fleece hoodie, soft & warm.",
                variants: "Sizes: M, L, XL | Colors: Black, Navy",
                imageUrls: [
                  "https://yourstore.com/images/hoodie-1.jpg",
                  "https://yourstore.com/images/hoodie-2.jpg",
                ],
                productUrl: "https://yourstore.com/product/premium-cotton-hoodie",
                isActive: true,
              },
            ],
          }
        : {}),
      ...(includeExampleServices
        ? {
            services: [
              {
                externalId: "srv-201",
                title: "AC Deep Servicing",
                price: 1200,
                duration: "1 hour",
                category: "Home Service",
                description: "Complete split AC cleaning and gas pressure check.",
                packages: "Basic: 800 | Deep Clean: 1200",
                imageUrls: [
                  "https://yourstore.com/images/ac-service-1.jpg",
                  "https://yourstore.com/images/ac-service-2.jpg",
                ],
                productUrl: "https://yourstore.com/service/ac-deep-servicing",
                isActive: true,
              },
            ],
          }
        : {}),
    },
    null,
    2,
  );

  const curlSnippet = `curl -X POST "${syncEndpoint}" \\
  -H "Content-Type: application/json" \\
  -H "Authorization: Bearer YOUR_API_KEY" \\
  -d '${samplePayload}'`;

  const nodeSnippet = `const res = await fetch("${syncEndpoint}", {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
    "Authorization": \`Bearer \${process.env.AIALAP_API_KEY}\`,
  },
  body: JSON.stringify(${samplePayload}),
});

const data = await res.json();
console.log(data); // { ok: true, synced: { ... } }`;

  const phpSnippet = `$payload = ${samplePayload};

$ch = curl_init("${syncEndpoint}");
curl_setopt_array($ch, [
  CURLOPT_POST => true,
  CURLOPT_RETURNTRANSFER => true,
  CURLOPT_HTTPHEADER => [
    "Content-Type: application/json",
    "Authorization: Bearer " . getenv("AIALAP_API_KEY"),
  ],
  CURLOPT_POSTFIELDS => json_encode($payload),
]);
$response = curl_exec($ch);
curl_close($ch);`;

  const deleteSnippet = `curl -X DELETE "${syncEndpoint}" \\
  -H "Content-Type: application/json" \\
  -H "Authorization: Bearer YOUR_API_KEY" \\
  -d '{"type": "${exampleScope === "services" ? "service" : "product"}", "externalIds": ["${exampleScope === "services" ? "srv-201" : "prod-101"}"]}'`;

  return (
    <div className="space-y-6">
      <Card className="border-indigo-500/30 bg-gradient-to-br from-[#1f5bff]/10 via-[#9b1cff]/5 to-transparent">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <MessagesSquare className="h-4 w-4 text-[#7db4ff]" />
            {bn ? "ওয়েবসাইট চ্যাটবট (Embed Code)" : "Website Chatbot (Embed Code)"}
          </CardTitle>
          <CardDescription>
            {bn
              ? "এই ১ লাইনের কোডটি আপনার ওয়েবসাইটের </body> ট্যাগের আগে বসালেই নিচের ডানদিকে লাইভ চ্যাট বাটন দেখা যাবে — ভিজিটররা মেসেজ করলে আপনার AI বট সাথে সাথে উত্তর দেবে।"
              : "Paste this 1-line script before </body> on your website to show the live AI chat bubble."}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="relative rounded-xl border border-white/[0.1] bg-[#0b0d14] p-4 pr-20">
            <Button
              type="button"
              size="sm"
              variant="secondary"
              className="absolute right-3 top-3 h-7 px-2.5 text-xs"
              onClick={() => copyText(widgetSnippet, "widget-snippet")}
            >
              {copiedId === "widget-snippet" ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
              {bn ? "কপি" : "Copy"}
            </Button>
            <pre className="scrollbar-thin overflow-x-auto font-mono text-xs leading-relaxed text-sky-300">
              <code>{widgetSnippet}</code>
            </pre>
          </div>
          <p className="text-xs text-amber-600 dark:text-amber-300">
            {bn
              ? "এই কোডের data-key টি আপনার পাবলিক key (pk_…) — এটি নিরাপদে ওয়েবসাইটে রাখা যায়। নিচের API Key (oc_live_…) এর সাথে এর কোনো সম্পর্ক নেই; সেটি এখানে বসাবেন না।"
              : "The data-key in this snippet is your public key (pk_…) and is safe to place on your website. It is unrelated to the API Keys below (oc_live_…) — don't put those here."}
          </p>
          <div className="space-y-2 text-xs text-muted-foreground">
            <p className="font-medium text-foreground/80">
              {bn ? "ঐচ্ছিক কাস্টমাইজেশন (কোডের <script …> অংশের ভেতরে যোগ করুন):" : "Optional customization (add inside the <script …> tag):"}
            </p>
            <ul className="space-y-1.5 pl-1">
              <li>
                <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-[11px] text-sky-400">data-greeting=&quot;{bn ? "স্বাগতম! কীভাবে সাহায্য করতে পারি?" : "Hi! How can we help?"}&quot;</code>{" "}
                {bn ? "— চ্যাট খুললে প্রথম যে মেসেজ দেখাবে।" : "— the first message shown when the chat opens."}
              </li>
              <li>
                <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-[11px] text-sky-400">data-color=&quot;#9b1cff&quot;</code>{" "}
                {bn
                  ? "— চ্যাট বক্সের রঙ। যেকোনো ফরম্যাট চলবে: #9b1cff, rgb(155, 28, 255), 155, 28, 255, hsl(...) বা crimson-এর মতো নাম। হালকা রঙ দিলে লেখা নিজে থেকেই গাঢ় হয়ে যাবে।"
                  : "— the chat box color. Any format works: #9b1cff, rgb(155, 28, 255), 155, 28, 255, hsl(...) or a name like crimson. Text switches to dark automatically on light colors."}
              </li>
              <li>
                <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-[11px] text-sky-400">data-logo=&quot;https://yourshop.com/logo.png&quot;</code>{" "}
                {bn
                  ? "— চ্যাট বক্সের উপরে দোকানের নামের পাশে এই লোগো দেখাবে। না দিলে বিজনেস সেটিংসের লোগো নিজে থেকেই দেখাবে; কোনো লোগো না থাকলে শুধু নাম দেখাবে। লিংক অবশ্যই https:// দিয়ে শুরু হতে হবে; বর্গাকার (১:১) ছবি সবচেয়ে ভালো দেখায়।"
                  : "— shown next to your shop name at the top of the chat box. If omitted, the logo from Business Settings is used automatically; with no logo, only the name is shown. The link must start with https://; a square (1:1) image looks best."}
              </li>
            </ul>
            <p>
              {bn ? "উদাহরণ:" : "Example:"}{" "}
              <code className="break-all rounded bg-muted px-1.5 py-0.5 font-mono text-[11px] text-sky-400">
                {`<script src="…/widget.js" data-key="pk_…" data-title="…" data-color="rgb(155, 28, 255)" data-logo="https://yourshop.com/logo.png" async></script>`}
              </code>
            </p>
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardContent className="flex items-center justify-between p-4">
            <div>
              <p className="text-xs text-muted-foreground">{bn ? "সক্রিয় API Key" : "Active API Keys"}</p>
              <p className="mt-1 text-2xl font-bold text-white tabular-nums">
                {n(activeKeys.length)} <span className="text-sm font-normal text-muted-foreground">/ {n(5)}</span>
              </p>
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-500/15 text-sky-400">
              <KeyRound className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        {showProducts && (
          <Card>
            <CardContent className="flex items-center justify-between p-4">
              <div>
                <p className="text-xs text-muted-foreground">{bn ? "API সিঙ্কড প্রোডাক্ট" : "API Synced Products"}</p>
                <p className="mt-1 text-2xl font-bold text-white tabular-nums">{n(syncedProducts)}</p>
              </div>
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/15 text-amber-400">
                <Code2 className="h-5 w-5" />
              </div>
            </CardContent>
          </Card>
        )}

        {showServices && (
          <Card>
            <CardContent className="flex items-center justify-between p-4">
              <div>
                <p className="text-xs text-muted-foreground">{bn ? "API সিঙ্কড সার্ভিস" : "API Synced Services"}</p>
                <p className="mt-1 text-2xl font-bold text-white tabular-nums">{n(syncedServices)}</p>
              </div>
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400">
                <Terminal className="h-5 w-5" />
              </div>
            </CardContent>
          </Card>
        )}
      </div>

      {newRawKey && (
        <Card className="border-emerald-500/40 bg-emerald-500/10">
          <CardContent className="space-y-3 p-5">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2 text-sm font-semibold text-emerald-300">
                <ShieldCheck className="h-4 w-4 shrink-0" />
                {bn ? "নতুন API Key তৈরি হয়েছে — এখনই কপি করে রাখুন!" : "New API Key Created — Copy it now!"}
              </div>
              <Button variant="ghost" size="sm" onClick={() => setNewRawKey(null)}>
                {bn ? "বন্ধ করুন" : "Dismiss"}
              </Button>
            </div>
            <p className="text-xs text-emerald-100/80">
              {bn
                ? "নিরাপত্তার জন্য এই পুরো Key-টি আর কখনো দেখানো হবে না। আপনার ওয়েবসাইটের ব্যাকএন্ড (.env) ফাইলে সেভ করুন, ব্রাউজারে নয়।"
                : "For security, this full key will not be shown again. Store it only in your backend (.env), never in frontend JS."}
            </p>
            <div className="flex items-center gap-2 rounded-lg border border-emerald-400/30 bg-[#0b0d14]/80 px-3 py-2">
              <code className="flex-1 break-all font-mono text-xs text-emerald-200">{newRawKey}</code>
              <Button type="button" size="sm" variant="secondary" onClick={() => copyText(newRawKey, "new-key")}>
                {copiedId === "new-key" ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                {bn ? "কপি" : "Copy"}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader className="flex-row flex-wrap items-center justify-between gap-3 space-y-0">
          <div>
            <CardTitle className="flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-[#7db4ff]" />
              {bn ? "আপনার API Keys" : "Your API Keys"}
            </CardTitle>
            <CardDescription>
              {bn
                ? "আপনার ওয়েবসাইটের ডেভেলপারকে এই Key দিন যাতে ওয়েবসাইট থেকে সরাসরি প্রোডাক্ট/সার্ভিস অটো-সিঙ্ক হয়।"
                : "Give this key to your website developer to automatically sync products/services from your site."}
            </CardDescription>
          </div>
          {!readOnly && (
            <Button onClick={() => setCreateOpen(true)} disabled={activeKeys.length >= 5}>
              <Plus className="h-4 w-4" />
              {bn ? "নতুন API Key তৈরি করুন" : "Create API Key"}
            </Button>
          )}
        </CardHeader>
        <CardContent>
          {keys.length === 0 ? (
            <div className="rounded-xl border border-dashed border-white/10 p-8 text-center">
              <KeyRound className="mx-auto h-8 w-8 text-muted-foreground" />
              <p className="mt-2 text-sm font-medium text-white">
                {bn ? "এখনো কোনো API Key তৈরি করা হয়নি" : "No API keys created yet"}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                {bn
                  ? "উপরের বাটনে ক্লিক করে একটি API Key তৈরি করুন।"
                  : "Click the button above to generate your first API key."}
              </p>
            </div>
          ) : (
            <div className="divide-y divide-white/[0.06] rounded-xl border border-white/[0.08] bg-white/[0.02]">
              {keys.map((k) => (
                <div key={k.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-medium text-white">{k.name}</span>
                      <Badge variant={k.revokedAt ? "destructive" : "success"}>
                        {k.revokedAt ? (bn ? "বাতিল" : "Revoked") : bn ? "সক্রিয়" : "Active"}
                      </Badge>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                      <code className="rounded bg-white/[0.06] px-1.5 py-0.5 font-mono text-slate-300">
                        {k.keyPrefix}••••••••
                      </code>
                      <span>
                        {bn ? "তৈরি:" : "Created:"} {formatDateTime(new Date(k.createdAt))}
                      </span>
                      <span>
                        {bn ? "শেষ ব্যবহার:" : "Last used:"}{" "}
                        {k.lastUsedAt ? timeAgo(new Date(k.lastUsedAt)) : bn ? "এখনো হয়নি" : "Never"}
                      </span>
                    </div>
                  </div>
                  {!k.revokedAt && !readOnly && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="text-rose-400 hover:bg-rose-500/10 hover:text-rose-300"
                      onClick={() => setRevokeTarget(k)}
                    >
                      <Trash2 className="h-4 w-4" />
                      {bn ? "বাতিল করুন" : "Revoke"}
                    </Button>
                  )}
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <BookOpen className="h-4 w-4 text-[#a78bff]" />
            {bn ? "কীভাবে ব্যবহার করবেন (Developer Guide)" : "How to Use (Developer Guide)"}
          </CardTitle>
          <CardDescription>
            {bn
              ? "আপনার ওয়েবসাইটের ডেভেলপার এই ৩টি সহজ ধাপ অনুসরণ করলেই ওয়েবসাইটের সব ডেটা আমাদের AI-তে চলে আসবে।"
              : "Share these 3 simple steps with your developer to sync your website catalog with Aialap."}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="grid gap-3 md:grid-cols-3">
            <div className="rounded-xl border border-white/[0.08] bg-white/[0.02] p-4">
              <Badge variant="brand" className="mb-2">{bn ? "ধাপ ১" : "Step 1"}</Badge>
              <p className="text-sm font-semibold text-white">{bn ? "API Key তৈরি ও সংরক্ষণ" : "Generate & Secure Key"}</p>
              <p className="mt-1 text-xs leading-relaxed text-slate-300">
                {bn
                  ? "উপর থেকে API Key তৈরি করে ওয়েবসাইটের ব্যাকএন্ড (.env) ফাইলে রাখুন। কখনোই ফ্রন্টএন্ড JavaScript-এ রাখবেন না।"
                  : "Create an API key above and store it in your backend .env file. Never expose it in browser JS."}
              </p>
            </div>
            <div className="rounded-xl border border-white/[0.08] bg-white/[0.02] p-4">
              <Badge variant="brand" className="mb-2">{bn ? "ধাপ ২" : "Step 2"}</Badge>
              <p className="text-sm font-semibold text-white">{bn ? "Endpoint-এ ডেটা পাঠান" : "POST Catalog Items"}</p>
              <p className="mt-1 text-xs leading-relaxed text-slate-300">
                {bn
                  ? "নতুন আইটেম যোগ হলে বা দাম/স্টক পরিবর্তন হলে নিচের Endpoint-এ Bearer Token সহ JSON পাঠান।"
                  : "Whenever an item is added or updated on your site, send a POST request with your Bearer token."}
              </p>
            </div>
            <div className="rounded-xl border border-white/[0.08] bg-white/[0.02] p-4">
              <Badge variant="brand" className="mb-2">{bn ? "ধাপ ৩" : "Step 3"}</Badge>
              <p className="text-sm font-semibold text-white">{bn ? "অটো Upsert ও AI উত্তর" : "Auto Upsert & Live AI"}</p>
              <p className="mt-1 text-xs leading-relaxed text-slate-300">
                {bn
                  ? "প্রতিটি আইটেমে আপনার সাইটের ইউনিক externalId দিন। বারবার পাঠালেও ডুপ্লিকেট হবে না — AI সাথে সাথে আপডেট তথ্য বলবে!"
                  : "Include your unique externalId per item. Repeated syncs update existing items without duplicates."}
              </p>
            </div>
          </div>

          <div className="space-y-2">
            <Label className="text-xs uppercase tracking-wide text-muted-foreground">
              {bn ? "Sync Endpoint URL" : "Sync Endpoint URL"}
            </Label>
            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-white/[0.08] bg-[#0b0d14]/70 px-3 py-2.5">
              <Badge variant="success">POST / DELETE / GET</Badge>
              <code className="order-last w-full min-w-0 break-all font-mono text-xs text-sky-300 sm:order-none sm:w-auto sm:flex-1">{syncEndpoint}</code>
              <Button type="button" size="sm" variant="outline" onClick={() => copyText(syncEndpoint, "endpoint")}>
                {copiedId === "endpoint" ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                {bn ? "কপি" : "Copy"}
              </Button>
            </div>
          </div>

          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Label className="text-xs uppercase tracking-wide text-muted-foreground">
                {bn ? "কোড উদাহরণ (Code Examples)" : "Code Examples"}
              </Label>
              <div className="inline-flex rounded-lg border border-white/[0.08] bg-[#0b0d14] p-0.5 text-xs">
                {(
                  [
                    { id: "products", label: bn ? "প্রোডাক্ট" : "Products" },
                    { id: "services", label: bn ? "সার্ভিস" : "Services" },
                    { id: "both", label: bn ? "প্রোডাক্ট + সার্ভিস" : "Both" },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setExampleScope(opt.id)}
                    className={`rounded-md px-2.5 py-1 font-medium transition-colors ${
                      exampleScope === opt.id
                        ? "bg-white/10 text-white"
                        : "text-muted-foreground hover:text-slate-200"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
            {((businessType === "PRODUCT_STORE" && exampleScope !== "products") ||
              (businessType === "SERVICE_BUSINESS" && exampleScope !== "services")) && (
              <p className="rounded-lg border border-sky-500/25 bg-sky-500/10 px-3 py-2 text-xs text-sky-200">
                {bn
                  ? "টিপস: আপনার বিজনেস সেটিংস থেকে Business Type পরিবর্তন করে 'Service Business' বা 'Both (Product + Service)' সিলেক্ট করলে এই পেলোড সিঙ্ক করতে পারবেন।"
                  : "Tip: Switch Business Type in Business Settings to 'Service Business' or 'Both (Product + Service)' to sync this payload."}
              </p>
            )}
            <Tabs defaultValue="node">
              <TabsList>
                <TabsTrigger value="node">Node.js / Next.js</TabsTrigger>
                <TabsTrigger value="php">PHP / Laravel</TabsTrigger>
                <TabsTrigger value="curl">cURL</TabsTrigger>
                <TabsTrigger value="delete">DELETE</TabsTrigger>
              </TabsList>

              {(
                [
                  { id: "node", code: nodeSnippet },
                  { id: "php", code: phpSnippet },
                  { id: "curl", code: curlSnippet },
                  { id: "delete", code: deleteSnippet },
                ] as const
              ).map((tab) => (
                <TabsContent key={tab.id} value={tab.id} className="relative mt-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    className="absolute right-3 top-3 z-10 h-7 px-2 text-xs"
                    onClick={() => copyText(tab.code, `code-${tab.id}`)}
                  >
                    {copiedId === `code-${tab.id}` ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
                    {bn ? "কপি" : "Copy"}
                  </Button>
                  <pre className="scrollbar-thin overflow-x-auto rounded-xl border border-white/[0.08] bg-[#0b0d14] p-4 pr-20 font-mono text-xs leading-relaxed text-slate-200">
                    <code>{tab.code}</code>
                  </pre>
                </TabsContent>
              ))}
            </Tabs>
          </div>

          <div className="rounded-xl border border-amber-500/25 bg-amber-500/10 p-4 text-xs leading-relaxed text-amber-100/90">
            <p className="flex items-center gap-1.5 font-semibold text-amber-300">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              {bn ? "গুরুত্বপূর্ণ নিয়ম ও সীমাবদ্ধতা" : "Important Rules & Limits"}
            </p>
            <ul className="mt-2 list-disc space-y-1 pl-5">
              <li>
                {bn
                  ? "একবারেই সর্বোচ্চ ১০০টি প্রোডাক্ট বা ১০০টি সার্ভিস পাঠানো যাবে (Batch Limit: 100)।"
                  : "Maximum 100 products or 100 services per request."}
              </li>
              <li>
                {bn
                  ? "প্রতি মিনিটে সর্বোচ্চ ৬০টি API রিকোয়েস্ট পাঠানো যাবে (Rate Limit: 60/min)।"
                  : "Rate limit is 60 requests per minute per workspace."}
              </li>
              <li>
                {bn
                  ? "দাম (price) ও স্টক (stock) পূর্ণসংখ্যায় (integer) পাঠাতে হবে।"
                  : "Price and stock must be non-negative integers."}
              </li>
              <li>
                {bn
                  ? "একটি ছবির জন্য imageUrl এবং একাধিক ছবির জন্য imageUrls (সর্বোচ্চ ১০টি URL অ্যারে) অথবা variant-সহ images: [{ url, variant }] ব্যবহার করা যাবে।"
                  : "Use imageUrl for a single image, imageUrls (up to 10 URLs) for multiple images, or images: [{ url, variant }] for variant-tagged images."}
              </li>
              <li>
                {bn
                  ? "productUrl-এ ওয়েবসাইটে পণ্যের পেজের লিংক দিন — ওয়েবসাইট চ্যাটের প্রোডাক্ট কার্ডে “বিস্তারিত” চাপলে কাস্টমার সেই পেজে যাবে।"
                  : "Set productUrl to the item's page on your website — the “Details” button on website chat product cards opens it."}
              </li>
              <li>
                {bn
                  ? "শুধু প্রোডাক্ট, শুধু সার্ভিস, অথবা Business Type 'Both' হলে একই রিকোয়েস্টে products ও services দুটোই পাঠানো যাবে।"
                  : "Send products, services, or both in the same request when your workspace Business Type is set to Both."}
              </li>
              <li>
                {bn
                  ? "ওয়েবসাইটে কোনো ১টি প্রোডাক্ট বা সার্ভিস এডিট করলে সব ডেটা না পাঠিয়ে শুধু সেই ১টি আইটেমই background/async-এ পাঠান — এতে ওয়েবসাইটের সেভ স্পিড একদমই ধীর হবে না।"
                  : "When editing a single product or service on your website, send only that edited item asynchronously in the background rather than re-sending the entire catalog."}
              </li>
              <li>
                {bn
                  ? "GET রিকোয়েস্ট পাঠিয়ে কানেকশন ও মোট সিঙ্কড সংখ্যা টেস্ট করা যাবে।"
                  : "Send a GET request with your Bearer key to verify connection and synced counts."}
              </li>
            </ul>
          </div>
        </CardContent>
      </Card>

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{bn ? "নতুন API Key তৈরি করুন" : "Create New API Key"}</DialogTitle>
            <DialogDescription>
              {bn
                ? "সহজে চেনার জন্য একটি নাম দিন (যেমন: Main Website বা WooCommerce)।"
                : "Give this key a label so you can identify where it is used."}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreate} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="api-key-name">{bn ? "Key-এর নাম" : "Key Name"}</Label>
              <Input
                id="api-key-name"
                value={keyName}
                onChange={(e) => setKeyName(e.target.value)}
                placeholder={bn ? "যেমন: Production Website" : "e.g. Production Website"}
                maxLength={60}
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
                {bn ? "বাতিল" : "Cancel"}
              </Button>
              <Button type="submit" disabled={creating}>
                {creating && <Loader2 className="animate-spin" />}
                {bn ? "তৈরি করুন" : "Create Key"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(revokeTarget)} onOpenChange={(o) => !o && setRevokeTarget(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{bn ? "API Key বাতিল করবেন?" : "Revoke API Key?"}</DialogTitle>
            <DialogDescription>
              {bn
                ? `"${revokeTarget?.name}" বাতিল করলে এই Key দিয়ে আর কোনো সিঙ্ক কাজ করবে না।`
                : `Revoking "${revokeTarget?.name}" will immediately block any website using this key.`}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setRevokeTarget(null)}>
              {bn ? "ফিরে যান" : "Cancel"}
            </Button>
            <Button type="button" variant="destructive" onClick={handleRevoke} disabled={revoking}>
              {revoking && <Loader2 className="animate-spin" />}
              {bn ? "হ্যাঁ, বাতিল করুন" : "Yes, Revoke"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
