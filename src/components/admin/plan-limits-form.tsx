"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Save, Users } from "lucide-react";
import { toast } from "@/lib/toast";
import { localDigits, type Lang } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { savePlanLimitsAction } from "@/server/actions/admin";

/**
 * Super-admin Settings: limits of the free plan. Only the free plan exists today; the "free plan"
 * naming leaves room for paid plans with their own limits later.
 */
export function PlanLimitsForm({ lang, freePlanMaxModerators }: { lang: Lang; freePlanMaxModerators: number }) {
  const bn = lang === "bn";
  const router = useRouter();
  const [value, setValue] = useState(String(freePlanMaxModerators));
  const [pending, setPending] = useState(false);

  const parsed = Number(value.trim());
  const invalid = value.trim() === "" || !Number.isInteger(parsed) || parsed < 0 || parsed > 100;
  const unchanged = !invalid && parsed === freePlanMaxModerators;

  async function save() {
    if (invalid) return;
    setPending(true);
    const res = await savePlanLimitsAction({ freePlanMaxModerators: parsed });
    setPending(false);
    if (!res.ok) {
      toast.error(res.message);
      return;
    }
    toast.success(res.message ?? (bn ? "সংরক্ষিত" : "Saved"));
    router.refresh();
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Users className="h-4 w-4 text-[#7db4ff]" />
          {bn ? "প্ল্যানের সীমা" : "Plan limits"}
        </CardTitle>
        <CardDescription>
          {bn
            ? "সব বিজনেস এখন ফ্রি প্ল্যানে। কোনো একটা বিজনেসের জন্য আলাদা সীমা দিতে চাইলে ওয়ার্কস্পেসের পেজ থেকে দিন — সেটাই আগে ধরা হবে।"
            : "Every business is on the free plan for now. To give one business its own limit, set it on that workspace's page — that wins."}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form
          className="space-y-2"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          <label htmlFor="free-plan-moderators" className="text-sm font-medium">
            {bn ? "ফ্রি প্ল্যান — প্রতি বিজনেসে মডারেটর" : "Free plan — moderators per business"}
          </label>
          <div className="flex flex-wrap items-center gap-2">
            <Input
              id="free-plan-moderators"
              type="number"
              inputMode="numeric"
              min={0}
              max={100}
              value={value}
              onChange={(e) => setValue(e.target.value)}
              className="w-28"
              aria-invalid={invalid}
            />
            <Button type="submit" size="sm" disabled={pending || invalid || unchanged}>
              {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              {bn ? "সংরক্ষণ" : "Save"}
            </Button>
          </div>
          <p className={invalid ? "text-xs text-destructive" : "text-xs text-muted-foreground"}>
            {invalid
              ? bn
                ? "০ থেকে ১০০-এর মধ্যে একটা পূর্ণ সংখ্যা দিন।"
                : "Enter a whole number from 0 to 100."
              : bn
                ? `পেন্ডিং ইনভাইটও গোনা হয়। ০ দিলে নতুন মডারেটর যোগ করা যাবে না। কমালে যারা আছে তারা থাকবে, শুধু নতুন যোগ বন্ধ হবে। এখন: ${localDigits(freePlanMaxModerators, lang)} জন।`
                : `Pending invites count too. 0 blocks new moderators. Lowering it keeps existing ones; only new invites stop. Now: ${freePlanMaxModerators}.`}
          </p>
        </form>
      </CardContent>
    </Card>
  );
}
