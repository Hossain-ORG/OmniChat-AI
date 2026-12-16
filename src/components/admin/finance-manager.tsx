"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  ArrowDownCircle,
  ArrowUpCircle,
  BadgePercent,
  CalendarClock,
  Edit3,
  Loader2,
  PiggyBank,
  Plus,
  RefreshCw,
  Repeat,
  Save,
  StickyNote,
  Trash2,
  Wallet,
  XCircle,
} from "lucide-react";
import { localDigits, type Lang } from "@/lib/i18n";
import { cn, formatMoney } from "@/lib/utils";
import { toast } from "@/lib/toast";
import { handleActionResult } from "@/lib/form-feedback";
import type { ActionResult } from "@/lib/action-result";
import {
  FINANCE_CATEGORIES,
  PERIOD_INFO,
  FINANCE_PERIODS,
  RENEWAL_CYCLES,
  categoryLabel,
  cycleLabel,
  daysLeftText,
  daysLeftVariant,
  nextRenewalDay,
  showDay,
  type FinanceCategoryId,
  type FinancePeriod,
  type RenewalCycleId,
} from "@/lib/finance-shared";
import type { CategoryTotal, FinanceExpenseItem, FinanceIncomeItem, FinanceTotals, MonthlyFinance, RenewalItem } from "@/lib/finance";
import {
  makeExpenseSchema,
  makeIncomeSchema,
  makeRenewSchema,
  type ExpenseInput,
  type IncomeInput,
  type RenewInput,
} from "@/lib/validations/finance";
import {
  deleteExpenseAction,
  deleteIncomeAction,
  renewExpenseAction,
  saveExpenseAction,
  saveIncomeAction,
  stopRenewalAction,
} from "@/server/actions/finance";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { NumberInput } from "@/components/shared/number-input";
import { DatePicker } from "@/components/shared/date-picker";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { Pagination } from "@/components/shared/pagination";
import { StatCard, StatGrid } from "@/components/shared/stat-card";
import { UrlFilters } from "@/components/shared/url-filters";
import { CategoryBreakdown, MonthlyFinanceChart } from "@/components/admin/finance-charts";

function useRunAction() {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [, startTransition] = useTransition();
  const run = async (tag: string, fn: () => Promise<ActionResult>) => {
    setBusy(tag);
    try {
      const res = await fn();
      if (res.ok) toast.success(res.message ?? "Done");
      else toast.error(res.message);
      startTransition(() => router.refresh());
      return res;
    } finally {
      setBusy(null);
    }
  };
  return { busy, run };
}

const usdText = (v: number | null) => (v === null ? "" : String(v));

export function FinanceManager({
  lang = "en",
  today,
  period,
  tab,
  totals,
  fixed,
  monthly,
  categories,
  renewals,
  expenses,
  incomes,
  expenseCount,
  incomeCount,
  page,
  pageSize,
  params,
}: {
  lang?: Lang;
  /** Today in Bangladesh, YYYY-MM-DD. */
  today: string;
  period: FinancePeriod;
  tab: "expenses" | "income";
  totals: FinanceTotals;
  fixed: { perMonth: number; items: number };
  monthly: MonthlyFinance;
  categories: CategoryTotal[];
  renewals: RenewalItem[];
  expenses: FinanceExpenseItem[];
  incomes: FinanceIncomeItem[];
  expenseCount: number;
  incomeCount: number;
  page: number;
  pageSize: number;
  params: Record<string, string | undefined>;
}) {
  const bn = lang === "bn";
  const n = (v: number) => localDigits(new Intl.NumberFormat("en-IN").format(v), lang);
  const money = (v: number) => localDigits(formatMoney(v), lang);
  const router = useRouter();
  const { busy, run } = useRunAction();

  // ── dialogs ──
  const [expenseOpen, setExpenseOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState<FinanceExpenseItem | null>(null);
  const [incomeOpen, setIncomeOpen] = useState(false);
  const [editingIncome, setEditingIncome] = useState<FinanceIncomeItem | null>(null);
  const [renewing, setRenewing] = useState<RenewalItem | null>(null);
  const [renewOpen, setRenewOpen] = useState(false);
  const [confirmDeleteExpense, setConfirmDeleteExpense] = useState<FinanceExpenseItem | null>(null);
  const [confirmDeleteIncome, setConfirmDeleteIncome] = useState<FinanceIncomeItem | null>(null);
  const [confirmStop, setConfirmStop] = useState<RenewalItem | null>(null);

  const expenseForm = useForm<ExpenseInput>({ resolver: zodResolver(makeExpenseSchema(lang)), mode: "onChange" });
  const incomeForm = useForm<IncomeInput>({ resolver: zodResolver(makeIncomeSchema(lang)), mode: "onChange" });
  const renewForm = useForm<RenewInput>({ resolver: zodResolver(makeRenewSchema(lang)), mode: "onChange" });

  const cycle = expenseForm.watch("renewCycle") as RenewalCycleId | undefined;
  const paidAt = expenseForm.watch("paidAt");
  const alreadyRenewed = Boolean(editingExpense?.renewedAt);

  // A fixed cycle suggests the next renewal date when the person changes the cycle or the
  // payment date; they can still pick another date.
  function suggestRenewal(nextCycle: RenewalCycleId | undefined, day: string | undefined) {
    if (alreadyRenewed || !nextCycle) return;
    if (nextCycle === "NONE") {
      expenseForm.setValue("renewsAt", "", { shouldValidate: true });
      return;
    }
    const next = day ? nextRenewalDay(day, nextCycle) : null;
    if (next) expenseForm.setValue("renewsAt", next, { shouldValidate: true });
    // A custom date may now be exactly a month, 3 months or a year after the payment.
    else if (nextCycle === "CUSTOM") matchCycle(day, expenseForm.getValues("renewsAt"));
  }

  // The other way round: a picked renewal date chooses the cycle it fits, or "on a date I set".
  function matchCycle(day: string | undefined, renewsAt: string | undefined) {
    if (alreadyRenewed || !day || !renewsAt) return;
    const fits = (["MONTHLY", "QUARTERLY", "YEARLY"] as const).find((c) => nextRenewalDay(day, c) === renewsAt);
    expenseForm.setValue("renewCycle", fits ?? "CUSTOM", { shouldValidate: true });
  }

  function openNewExpense() {
    setEditingExpense(null);
    expenseForm.reset({
      title: "",
      category: "DOMAIN",
      vendor: "",
      amountBdt: Number.NaN,
      usdAmount: "",
      note: "",
      paidAt: today,
      renewCycle: "NONE",
      renewsAt: "",
    });
    setExpenseOpen(true);
  }

  function openEditExpense(e: FinanceExpenseItem) {
    setEditingExpense(e);
    expenseForm.reset({
      id: e.id,
      title: e.title,
      category: e.category,
      vendor: e.vendor ?? "",
      amountBdt: e.amountBdt,
      usdAmount: usdText(e.usdAmount),
      note: e.note ?? "",
      paidAt: e.paidAt,
      // A renewed payment's renewal lives on the newer payment (the server keeps these as they are);
      // blank here so a hidden date can't block saving.
      renewCycle: e.renewedAt ? "NONE" : e.renewCycle,
      renewsAt: e.renewedAt ? "" : (e.renewsAt ?? ""),
    });
    setExpenseOpen(true);
  }

  function openNewIncome() {
    setEditingIncome(null);
    incomeForm.reset({ title: "", source: "", amountBdt: Number.NaN, note: "", receivedAt: today });
    setIncomeOpen(true);
  }

  function openEditIncome(i: FinanceIncomeItem) {
    setEditingIncome(i);
    incomeForm.reset({ id: i.id, title: i.title, source: i.source ?? "", amountBdt: i.amountBdt, note: i.note ?? "", receivedAt: i.receivedAt });
    setIncomeOpen(true);
  }

  function openRenew(r: RenewalItem) {
    setRenewing(r);
    renewForm.reset({
      id: r.id,
      amountBdt: r.amountBdt,
      usdAmount: usdText(r.usdAmount),
      paidAt: today,
      // The next period starts where this one ends, even when paid early or late.
      renewsAt: nextRenewalDay(r.renewsAt, r.renewCycle) ?? "",
      note: "",
    });
    setRenewOpen(true);
  }

  const submitExpense = expenseForm.handleSubmit(async (values) => {
    const res = await saveExpenseAction(values);
    if (handleActionResult(res, expenseForm)) {
      setExpenseOpen(false);
      router.refresh();
    }
  });
  const submitIncome = incomeForm.handleSubmit(async (values) => {
    const res = await saveIncomeAction(values);
    if (handleActionResult(res, incomeForm)) {
      setIncomeOpen(false);
      router.refresh();
    }
  });
  const submitRenew = renewForm.handleSubmit(async (values) => {
    const res = await renewExpenseAction(values);
    if (handleActionResult(res, renewForm)) {
      setRenewOpen(false);
      router.refresh();
    }
  });

  // ── numbers ──
  const margin = totals.income > 0 ? Math.round((totals.profit / totals.income) * 100) : null;
  const costPer100 = totals.income > 0 ? Math.round((totals.expense / totals.income) * 100) : null;
  const periodName = bn ? PERIOD_INFO[period].bn : PERIOD_INFO[period].en;
  const incomeSeries = monthly.months.map((_, i) => monthly.topups[i] + monthly.otherIncome[i]);
  const overdue = renewals.filter((r) => r.daysLeft < 0).length;
  const dueWeek = renewals.filter((r) => r.daysLeft >= 0 && r.daysLeft <= 7).length;

  const tabHref = (t: "expenses" | "income") => {
    const next = new URLSearchParams();
    for (const [k, v] of Object.entries({ ...params, tab: t === "income" ? "income" : undefined, category: t === "income" ? undefined : params.category })) {
      if (v) next.set(k, v);
    }
    return `/admin/finance${next.size ? `?${next}` : ""}`;
  };

  const periodOptions = FINANCE_PERIODS.filter((p) => p !== "month").map((p) => ({ value: p, label: bn ? PERIOD_INFO[p].bn : PERIOD_INFO[p].en }));

  return (
    <>
      <PageHeader
        eyebrow={bn ? "সুপার অ্যাডমিন" : "Super Admin"}
        title={bn ? "হিসাব" : "Finance"}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" onClick={openNewIncome}>
              <ArrowDownCircle /> {bn ? "আয় যোগ করুন" : "Add income"}
            </Button>
            <Button onClick={openNewExpense}>
              <Plus /> {bn ? "খরচ যোগ করুন" : "Add expense"}
            </Button>
          </div>
        }
      />

      <UrlFilters
        lang={lang}
        searchKey="q"
        searchPlaceholder={bn ? "নাম, কোথা থেকে, নোট দিয়ে খুঁজুন" : "Search name, vendor, note"}
        filters={[
          { key: "period", label: bn ? "সময়" : "Period", allLabel: bn ? PERIOD_INFO.month.bn : PERIOD_INFO.month.en, options: periodOptions },
          ...(tab === "expenses"
            ? [
                {
                  key: "category",
                  label: bn ? "ধরন" : "Category",
                  allLabel: bn ? "সব ধরন" : "All categories",
                  options: FINANCE_CATEGORIES.map((c) => ({ value: c.toLowerCase(), label: categoryLabel(c, bn) })),
                },
              ]
            : []),
        ]}
      />

      <StatGrid cols={4}>
        <StatCard
          label={bn ? `আয় · ${periodName}` : `Income · ${periodName}`}
          value={money(totals.income)}
          hint={
            bn
              ? `টপ-আপ ${money(totals.topups)} (${n(totals.topupCount)}টি) · অন্যান্য ${money(totals.otherIncome)}`
              : `Top-ups ${money(totals.topups)} (${totals.topupCount}) · other ${money(totals.otherIncome)}`
          }
          icon={<ArrowDownCircle />}
          tone="emerald"
        />
        <StatCard
          label={bn ? `খরচ · ${periodName}` : `Expense · ${periodName}`}
          value={money(totals.expense)}
          hint={
            fixed.items > 0
              ? bn
                ? `নিয়মিত খরচ মাসে প্রায় ${money(fixed.perMonth)} (${n(fixed.items)}টা)`
                : `Recurring ≈ ${money(fixed.perMonth)} / month (${fixed.items})`
              : bn
                ? "কোনো নিয়মিত খরচ নেই"
                : "No recurring costs"
          }
          icon={<ArrowUpCircle />}
          tone="rose"
        />
        <StatCard
          label={totals.profit >= 0 ? (bn ? "লাভ" : "Profit") : bn ? "লোকসান" : "Loss"}
          value={money(Math.abs(totals.profit))}
          hint={
            margin === null
              ? bn
                ? "এই সময়ে কোনো আয় নেই"
                : "No income in this period"
              : bn
                ? `আয়ের ${n(Math.abs(margin))}% ${totals.profit >= 0 ? "লাভ" : "লোকসান"}`
                : `${Math.abs(margin)}% of income ${totals.profit >= 0 ? "kept" : "lost"}`
          }
          icon={<PiggyBank />}
          tone={totals.profit >= 0 ? "brand" : "amber"}
        />
        <StatCard
          label={bn ? "আয়ের তুলনায় খরচ" : "Cost vs income"}
          value={costPer100 === null ? "—" : `${n(costPer100)}%`}
          hint={
            costPer100 === null
              ? bn
                ? "আয় হলে হিসাব দেখাবে"
                : "Shown once there is income"
              : bn
                ? `প্রতি ১০০ টাকা আয়ে ${money(costPer100)} খরচ`
                : `${money(costPer100)} spent per ৳100 earned`
          }
          icon={<BadgePercent />}
          tone="violet"
        />
      </StatGrid>

      <div className="mt-6 grid gap-6 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader className="pb-2">
            <CardTitle>{bn ? "মাসভিত্তিক আয় ও খরচ" : "Income and spending by month"}</CardTitle>
            <CardDescription>{bn ? "শেষ ১২ মাস · আয় মানে টপ-আপ + অন্যান্য আয়" : "Last 12 months · income is top-ups plus other income"}</CardDescription>
          </CardHeader>
          <CardContent>
            <MonthlyFinanceChart keys={monthly.months} income={incomeSeries} expense={monthly.expense} lang={lang} />
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle>{bn ? "কোন খাতে কত খরচ" : "Spending by category"}</CardTitle>
            <CardDescription>{periodName}</CardDescription>
          </CardHeader>
          <CardContent>
            <CategoryBreakdown items={categories} lang={lang} />
          </CardContent>
        </Card>
      </div>

      {/* Renewals */}
      <Card className="mt-6 overflow-hidden">
        <CardHeader className="flex-row flex-wrap items-center justify-between gap-2 space-y-0 pb-3">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <CalendarClock className="h-4 w-4 text-sky-400" />
              {bn ? "রিনিউ করতে হবে" : "Renewals"}
            </CardTitle>
            <CardDescription>
              {bn
                ? "৭ দিন আগে আর ১ দিন আগে অ্যাডমিন বেলে মনে করিয়ে দেওয়া হবে।"
                : "You get a bell alert 7 days and 1 day before each renewal."}
            </CardDescription>
          </div>
          <div className="flex gap-1.5">
            {overdue > 0 && <Badge variant="destructive">{bn ? `${n(overdue)}টা মেয়াদ শেষ` : `${overdue} overdue`}</Badge>}
            {dueWeek > 0 && <Badge variant="warning">{bn ? `${n(dueWeek)}টা এই সপ্তাহে` : `${dueWeek} this week`}</Badge>}
          </div>
        </CardHeader>
        {renewals.length === 0 ? (
          <CardContent>
            <p className="rounded-xl border border-dashed border-white/10 p-4 text-center text-xs text-muted-foreground">
              {bn
                ? "কোনো রিনিউ বাকি নেই। ডোমেইন, হোস্টিং এর মতো খরচ যোগ করার সময় \"রিনিউ\" বেছে নিলে এখানে দেখাবে।"
                : "Nothing to renew. Choose a renewal cycle when adding costs like a domain or hosting."}
            </p>
          </CardContent>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{bn ? "নাম" : "Name"}</TableHead>
                  <TableHead>{bn ? "কত দিন পর পর" : "Cycle"}</TableHead>
                  <TableHead className="text-right">{bn ? "আগেরবার" : "Last paid"}</TableHead>
                  <TableHead>{bn ? "রিনিউয়ের তারিখ" : "Renews on"}</TableHead>
                  <TableHead className="text-right">{bn ? "অ্যাকশন" : "Actions"}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {renewals.map((r) => (
                  <TableRow key={r.id} className={r.daysLeft < 0 ? "bg-rose-500/[0.04]" : undefined}>
                    <TableCell>
                      <p className="font-medium text-white">{r.title}</p>
                      <p className="text-[11px] text-muted-foreground">
                        {categoryLabel(r.category, bn)}
                        {r.vendor ? ` · ${r.vendor}` : ""}
                      </p>
                    </TableCell>
                    <TableCell className="text-xs text-slate-300">{cycleLabel(r.renewCycle, bn)}</TableCell>
                    <TableCell className="text-right tabular-nums">{money(r.amountBdt)}</TableCell>
                    <TableCell>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="tabular-nums">{showDay(r.renewsAt, lang)}</span>
                        <Badge variant={daysLeftVariant(r.daysLeft)} className="text-[10px]">
                          {daysLeftText(r.daysLeft, bn, n)}
                        </Badge>
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center justify-end gap-1">
                        <Button size="sm" onClick={() => openRenew(r)}>
                          <RefreshCw /> {bn ? "রিনিউ" : "Renew"}
                        </Button>
                        <Button size="icon" variant="ghost" title={bn ? "এডিট" : "Edit"} aria-label={bn ? "এডিট" : "Edit"} onClick={() => openEditExpense(r)}>
                          <Edit3 />
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          title={bn ? "আর রিনিউ করব না" : "Stop renewing"}
                          aria-label={bn ? "আর রিনিউ করব না" : "Stop renewing"}
                          onClick={() => setConfirmStop(r)}
                        >
                          <XCircle className="text-rose-300" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </Card>

      {/* Lists */}
      <div className="mb-3 mt-8 flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex rounded-lg bg-white/[0.06] p-1 text-sm">
          {(["expenses", "income"] as const).map((t) => (
            <Link
              key={t}
              href={tabHref(t)}
              className={cn(
                "rounded-md px-3 py-1.5 font-medium transition",
                tab === t ? "bg-white/[0.1] text-white shadow" : "text-muted-foreground hover:text-white",
              )}
            >
              {t === "expenses" ? (bn ? "খরচের তালিকা" : "Expenses") : bn ? "অন্যান্য আয়" : "Other income"}{" "}
              <span className="text-xs text-muted-foreground">({n(t === "expenses" ? expenseCount : incomeCount)})</span>
            </Link>
          ))}
        </div>
        {tab === "income" && (
          <p className="text-xs text-muted-foreground">
            {bn ? "ক্রেডিট টপ-আপের টাকা নিজে থেকেই আয়ে যোগ হয়; এখানে শুধু বাইরের আয় লিখুন।" : "Credit top-ups count automatically; add only other income here."}
          </p>
        )}
      </div>

      {tab === "expenses" ? (
        expenses.length === 0 ? (
          <EmptyState
            icon={<Wallet />}
            title={bn ? "কোনো খরচ পাওয়া যায়নি" : "No expenses found"}
            description={bn ? "ডোমেইন, হোস্টিং, AI ক্রেডিট, বিজ্ঞাপন, ব্যাংক চার্জ: সব খরচ এখানে লিখে রাখুন।" : "Record domains, hosting, AI credit, ads and bank fees here."}
            action={
              <Button onClick={openNewExpense}>
                <Plus /> {bn ? "খরচ যোগ করুন" : "Add expense"}
              </Button>
            }
          />
        ) : (
          <Card className="overflow-hidden">
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{bn ? "তারিখ" : "Date"}</TableHead>
                    <TableHead>{bn ? "নাম" : "Name"}</TableHead>
                    <TableHead>{bn ? "ধরন" : "Category"}</TableHead>
                    <TableHead className="text-right">{bn ? "টাকা" : "Amount"}</TableHead>
                    <TableHead>{bn ? "রিনিউ" : "Renewal"}</TableHead>
                    <TableHead className="text-right">{bn ? "অ্যাকশন" : "Actions"}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {expenses.map((e) => (
                    <TableRow key={e.id}>
                      <TableCell className="whitespace-nowrap tabular-nums text-slate-300">{showDay(e.paidAt, lang)}</TableCell>
                      <TableCell>
                        <p className="flex items-center gap-1.5 font-medium text-white">
                          {e.title}
                          {e.isRenewal && <Repeat className="h-3 w-3 text-sky-400" aria-label={bn ? "রিনিউ পেমেন্ট" : "Renewal payment"} />}
                          {e.note && (
                            <span title={e.note}>
                              <StickyNote className="h-3 w-3 text-muted-foreground" />
                            </span>
                          )}
                        </p>
                        {e.vendor && <p className="text-[11px] text-muted-foreground">{e.vendor}</p>}
                      </TableCell>
                      <TableCell>
                        <Badge variant="muted" className="whitespace-nowrap text-[10px]">
                          {categoryLabel(e.category, bn)}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <p className="font-medium tabular-nums text-white">{money(e.amountBdt)}</p>
                        {e.usdAmount !== null && <p className="text-[11px] tabular-nums text-muted-foreground">${localDigits(e.usdAmount, lang)}</p>}
                      </TableCell>
                      <TableCell className="text-xs">
                        {e.renewedAt ? (
                          <span className="text-emerald-300">{bn ? "রিনিউ করা হয়েছে" : "Renewed"}</span>
                        ) : e.renewsAt ? (
                          <span className="text-slate-300">
                            {cycleLabel(e.renewCycle, bn)} · <span className="tabular-nums">{showDay(e.renewsAt, lang)}</span>
                          </span>
                        ) : (
                          <span className="text-muted-foreground">{bn ? "একবারের" : "One-off"}</span>
                        )}
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center justify-end gap-1">
                          <Button size="icon" variant="ghost" title={bn ? "এডিট" : "Edit"} aria-label={bn ? "এডিট" : "Edit"} onClick={() => openEditExpense(e)}>
                            <Edit3 />
                          </Button>
                          <Button
                            size="icon"
                            variant="ghost"
                            title={bn ? "মুছুন" : "Delete"}
                            aria-label={bn ? "মুছুন" : "Delete"}
                            onClick={() => setConfirmDeleteExpense(e)}
                          >
                            <Trash2 className="text-rose-300" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            <Pagination lang={lang} page={page} pageSize={pageSize} total={expenseCount} basePath="/admin/finance" params={params} />
          </Card>
        )
      ) : incomes.length === 0 ? (
        <EmptyState
          icon={<ArrowDownCircle />}
          title={bn ? "কোনো অন্যান্য আয় নেই" : "No other income"}
          description={bn ? "টপ-আপের বাইরে কোনো টাকা পেলে (যেমন সেটআপ ফি, কাস্টম কাজ) এখানে লিখুন।" : "Money from outside top-ups (setup fees, custom work) goes here."}
          action={
            <Button onClick={openNewIncome}>
              <Plus /> {bn ? "আয় যোগ করুন" : "Add income"}
            </Button>
          }
        />
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{bn ? "তারিখ" : "Date"}</TableHead>
                  <TableHead>{bn ? "নাম" : "Name"}</TableHead>
                  <TableHead className="text-right">{bn ? "টাকা" : "Amount"}</TableHead>
                  <TableHead className="text-right">{bn ? "অ্যাকশন" : "Actions"}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {incomes.map((i) => (
                  <TableRow key={i.id}>
                    <TableCell className="whitespace-nowrap tabular-nums text-slate-300">{showDay(i.receivedAt, lang)}</TableCell>
                    <TableCell>
                      <p className="flex items-center gap-1.5 font-medium text-white">
                        {i.title}
                        {i.note && (
                          <span title={i.note}>
                            <StickyNote className="h-3 w-3 text-muted-foreground" />
                          </span>
                        )}
                      </p>
                      {i.source && <p className="text-[11px] text-muted-foreground">{i.source}</p>}
                    </TableCell>
                    <TableCell className="text-right font-medium tabular-nums text-emerald-300">{money(i.amountBdt)}</TableCell>
                    <TableCell>
                      <div className="flex items-center justify-end gap-1">
                        <Button size="icon" variant="ghost" title={bn ? "এডিট" : "Edit"} aria-label={bn ? "এডিট" : "Edit"} onClick={() => openEditIncome(i)}>
                          <Edit3 />
                        </Button>
                        <Button size="icon" variant="ghost" title={bn ? "মুছুন" : "Delete"} aria-label={bn ? "মুছুন" : "Delete"} onClick={() => setConfirmDeleteIncome(i)}>
                          <Trash2 className="text-rose-300" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <Pagination lang={lang} page={page} pageSize={pageSize} total={incomeCount} basePath="/admin/finance" params={params} />
        </Card>
      )}

      {/* ── Expense dialog ── */}
      <Dialog open={expenseOpen} onOpenChange={setExpenseOpen}>
        <DialogContent className="flex max-h-[90vh] max-w-lg flex-col gap-0 overflow-hidden p-0">
          <DialogHeader className="shrink-0 border-b border-white/[0.08] px-6 py-4 pr-12">
            <DialogTitle>{editingExpense ? (bn ? "খরচ এডিট করুন" : "Edit expense") : bn ? "নতুন খরচ" : "New expense"}</DialogTitle>
          </DialogHeader>
          <Form {...expenseForm}>
            <form onSubmit={submitExpense} className="flex min-h-0 flex-1 flex-col" noValidate>
              <div className="scrollbar-thin flex-1 space-y-4 overflow-y-auto px-6 py-4">
                <FormField
                  control={expenseForm.control}
                  name="title"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{bn ? "কিসের খরচ" : "What for"}</FormLabel>
                      <FormControl>
                        <Input placeholder={bn ? "যেমন: aialap.com ডোমেইন" : "e.g. aialap.com domain"} {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <div className="grid gap-4 sm:grid-cols-2">
                  <FormField
                    control={expenseForm.control}
                    name="category"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>{bn ? "ধরন" : "Category"}</FormLabel>
                        <Select value={field.value} onValueChange={field.onChange}>
                          <FormControl>
                            <SelectTrigger>
                              <SelectValue />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            {FINANCE_CATEGORIES.map((c) => (
                              <SelectItem key={c} value={c}>
                                {categoryLabel(c as FinanceCategoryId, bn)}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={expenseForm.control}
                    name="vendor"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>{bn ? "কোথা থেকে (ঐচ্ছিক)" : "Vendor (optional)"}</FormLabel>
                        <FormControl>
                          <Input placeholder={bn ? "যেমন: Namecheap" : "e.g. Namecheap"} {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <FormField
                    control={expenseForm.control}
                    name="amountBdt"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>{bn ? "মোট কত টাকা গেছে (৳)" : "Total paid (৳)"}</FormLabel>
                        <FormControl>
                          <NumberInput
                            placeholder="0"
                            name={field.name}
                            ref={field.ref}
                            onBlur={field.onBlur}
                            value={typeof field.value === "number" ? field.value : Number.NaN}
                            onChange={field.onChange}
                          />
                        </FormControl>
                        <FormDescription className="text-[11px]">{bn ? "ব্যাংক বা কার্ডের চার্জসহ" : "Including bank or card charges"}</FormDescription>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={expenseForm.control}
                    name="usdAmount"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>{bn ? "ডলারে দাম (ঐচ্ছিক)" : "Price in USD (optional)"}</FormLabel>
                        <FormControl>
                          <Input inputMode="decimal" placeholder="12.99" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>
                <FormField
                  control={expenseForm.control}
                  name="paidAt"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{bn ? "কবে কিনেছেন / টাকা দিয়েছেন" : "Paid on"}</FormLabel>
                      <FormControl>
                        <DatePicker
                          value={field.value ?? ""}
                          onChange={(v) => {
                            field.onChange(v);
                            suggestRenewal(cycle, v);
                          }}
                          placeholder={bn ? "তারিখ সিলেক্ট করুন" : "Pick a date"} lang={lang} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <div className="space-y-4 rounded-xl border border-white/[0.08] bg-white/[0.02] p-3.5">
                  {alreadyRenewed ? (
                    <p className="text-xs text-muted-foreground">
                      {bn
                        ? "এই পেমেন্টটা আগেই রিনিউ করা হয়েছে। পরের রিনিউয়ের তারিখ নতুন পেমেন্টে আছে।"
                        : "This payment was already renewed; the next renewal date lives on the newer payment."}
                    </p>
                  ) : (
                    <>
                      <FormField
                        control={expenseForm.control}
                        name="renewCycle"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>{bn ? "রিনিউ করতে হয়?" : "Does it renew?"}</FormLabel>
                            <Select
                              value={field.value}
                              onValueChange={(v) => {
                                field.onChange(v);
                                suggestRenewal(v as RenewalCycleId, paidAt);
                              }}
                            >
                              <FormControl>
                                <SelectTrigger>
                                  <SelectValue />
                                </SelectTrigger>
                              </FormControl>
                              <SelectContent>
                                {RENEWAL_CYCLES.map((c) => (
                                  <SelectItem key={c} value={c}>
                                    {c === "NONE" ? (bn ? "না, একবারের খরচ" : "No, one-off") : cycleLabel(c, bn)}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                      {cycle && cycle !== "NONE" && (
                        <FormField
                          control={expenseForm.control}
                          name="renewsAt"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel>{bn ? "পরের রিনিউয়ের তারিখ" : "Next renewal date"}</FormLabel>
                              <FormControl>
                                <DatePicker
                                  value={field.value ?? ""}
                                  onChange={(v) => {
                                    field.onChange(v);
                                    matchCycle(paidAt, v);
                                  }}
                                  placeholder={bn ? "তারিখ সিলেক্ট করুন" : "Pick a date"}
                                  lang={lang}
                                />
                              </FormControl>
                              <FormDescription className="text-[11px]">
                                {bn ? "এর ৭ দিন আগে আর ১ দিন আগে বেলে মনে করিয়ে দেওয়া হবে।" : "You get a bell alert 7 days and 1 day before."}
                              </FormDescription>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                      )}
                    </>
                  )}
                </div>

                <FormField
                  control={expenseForm.control}
                  name="note"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{bn ? "নোট (ঐচ্ছিক)" : "Note (optional)"}</FormLabel>
                      <FormControl>
                        <Textarea rows={2} placeholder={bn ? "যেমন: কোন কার্ড থেকে, ডলার রেট কত ছিল" : "e.g. which card, the dollar rate"} {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
              <DialogFooter className="shrink-0 border-t border-white/[0.08] px-6 py-4">
                <Button type="button" variant="outline" onClick={() => setExpenseOpen(false)}>
                  {bn ? "বাতিল" : "Cancel"}
                </Button>
                <Button type="submit" disabled={expenseForm.formState.isSubmitting}>
                  {expenseForm.formState.isSubmitting ? <Loader2 className="animate-spin" /> : <Save />}
                  {bn ? "সেভ করুন" : "Save"}
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

      {/* ── Renew dialog ── */}
      <Dialog open={renewOpen} onOpenChange={setRenewOpen}>
        <DialogContent className="flex max-h-[90vh] max-w-md flex-col gap-0 overflow-hidden p-0">
          <DialogHeader className="shrink-0 border-b border-white/[0.08] px-6 py-4 pr-12">
            <DialogTitle>{bn ? "রিনিউ করুন" : "Renew"}</DialogTitle>
            <DialogDescription>
              {renewing
                ? bn
                  ? `"${renewing.title}" এর নতুন পেমেন্ট খরচে যোগ হবে, আর পরের রিনিউয়ের তারিখ সেট হবে।`
                  : `A new payment for "${renewing.title}" is recorded and the next renewal date is set.`
                : null}
            </DialogDescription>
          </DialogHeader>
          <Form {...renewForm}>
            <form onSubmit={submitRenew} className="flex min-h-0 flex-1 flex-col" noValidate>
              <div className="scrollbar-thin flex-1 space-y-4 overflow-y-auto px-6 py-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <FormField
                    control={renewForm.control}
                    name="amountBdt"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>{bn ? "এবার কত টাকা গেছে (৳)" : "Paid this time (৳)"}</FormLabel>
                        <FormControl>
                          <NumberInput
                            name={field.name}
                            ref={field.ref}
                            onBlur={field.onBlur}
                            value={typeof field.value === "number" ? field.value : Number.NaN}
                            onChange={field.onChange}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={renewForm.control}
                    name="usdAmount"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>{bn ? "ডলারে (ঐচ্ছিক)" : "USD (optional)"}</FormLabel>
                        <FormControl>
                          <Input inputMode="decimal" placeholder="12.99" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>
                <FormField
                  control={renewForm.control}
                  name="paidAt"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{bn ? "কবে টাকা দিলেন" : "Paid on"}</FormLabel>
                      <FormControl>
                        <DatePicker value={field.value ?? ""} onChange={field.onChange} placeholder={bn ? "তারিখ সিলেক্ট করুন" : "Pick a date"} lang={lang} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={renewForm.control}
                  name="renewsAt"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{bn ? "পরের রিনিউয়ের তারিখ" : "Next renewal date"}</FormLabel>
                      <FormControl>
                        <DatePicker value={field.value ?? ""} onChange={field.onChange} placeholder={bn ? "তারিখ সিলেক্ট করুন" : "Pick a date"} lang={lang} />
                      </FormControl>
                      <FormDescription className="text-[11px]">
                        {bn ? "খালি রাখলে এরপর আর রিনিউ মনে করানো হবে না।" : "Leave empty if this is the last time."}
                      </FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={renewForm.control}
                  name="note"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{bn ? "নোট (ঐচ্ছিক)" : "Note (optional)"}</FormLabel>
                      <FormControl>
                        <Textarea rows={2} {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
              <DialogFooter className="shrink-0 border-t border-white/[0.08] px-6 py-4">
                <Button type="button" variant="outline" onClick={() => setRenewOpen(false)}>
                  {bn ? "বাতিল" : "Cancel"}
                </Button>
                <Button type="submit" disabled={renewForm.formState.isSubmitting}>
                  {renewForm.formState.isSubmitting ? <Loader2 className="animate-spin" /> : <RefreshCw />}
                  {bn ? "রিনিউ সেভ করুন" : "Save renewal"}
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

      {/* ── Income dialog ── */}
      <Dialog open={incomeOpen} onOpenChange={setIncomeOpen}>
        <DialogContent className="flex max-h-[90vh] max-w-md flex-col gap-0 overflow-hidden p-0">
          <DialogHeader className="shrink-0 border-b border-white/[0.08] px-6 py-4 pr-12">
            <DialogTitle>{editingIncome ? (bn ? "আয় এডিট করুন" : "Edit income") : bn ? "নতুন আয়" : "New income"}</DialogTitle>
            <DialogDescription>
              {bn ? "ক্রেডিট টপ-আপ নিজে থেকেই আয়ে যোগ হয়। এখানে শুধু বাইরের আয় লিখুন।" : "Top-ups count automatically; add other income only."}
            </DialogDescription>
          </DialogHeader>
          <Form {...incomeForm}>
            <form onSubmit={submitIncome} className="flex min-h-0 flex-1 flex-col" noValidate>
              <div className="scrollbar-thin flex-1 space-y-4 overflow-y-auto px-6 py-4">
                <FormField
                  control={incomeForm.control}
                  name="title"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{bn ? "কিসের আয়" : "What for"}</FormLabel>
                      <FormControl>
                        <Input placeholder={bn ? "যেমন: সেটআপ ফি" : "e.g. Setup fee"} {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <div className="grid gap-4 sm:grid-cols-2">
                  <FormField
                    control={incomeForm.control}
                    name="amountBdt"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>{bn ? "টাকা (৳)" : "Amount (৳)"}</FormLabel>
                        <FormControl>
                          <NumberInput
                            placeholder="0"
                            name={field.name}
                            ref={field.ref}
                            onBlur={field.onBlur}
                            value={typeof field.value === "number" ? field.value : Number.NaN}
                            onChange={field.onChange}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={incomeForm.control}
                    name="source"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>{bn ? "কার কাছ থেকে (ঐচ্ছিক)" : "From (optional)"}</FormLabel>
                        <FormControl>
                          <Input {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>
                <FormField
                  control={incomeForm.control}
                  name="receivedAt"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{bn ? "কবে পেয়েছেন" : "Received on"}</FormLabel>
                      <FormControl>
                        <DatePicker value={field.value ?? ""} onChange={field.onChange} placeholder={bn ? "তারিখ সিলেক্ট করুন" : "Pick a date"} lang={lang} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={incomeForm.control}
                  name="note"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{bn ? "নোট (ঐচ্ছিক)" : "Note (optional)"}</FormLabel>
                      <FormControl>
                        <Textarea rows={2} {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
              <DialogFooter className="shrink-0 border-t border-white/[0.08] px-6 py-4">
                <Button type="button" variant="outline" onClick={() => setIncomeOpen(false)}>
                  {bn ? "বাতিল" : "Cancel"}
                </Button>
                <Button type="submit" disabled={incomeForm.formState.isSubmitting}>
                  {incomeForm.formState.isSubmitting ? <Loader2 className="animate-spin" /> : <Save />}
                  {bn ? "সেভ করুন" : "Save"}
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={confirmStop !== null}
        onOpenChange={(o) => !o && setConfirmStop(null)}
        title={bn ? "আর রিনিউ করবেন না?" : "Stop renewing?"}
        description={
          confirmStop
            ? bn
              ? `"${confirmStop.title}" এর জন্য আর রিমাইন্ডার আসবে না। আগের খরচগুলো হিসাবে থেকে যাবে।`
              : `No more reminders for "${confirmStop.title}". Past payments stay in the books.`
            : undefined
        }
        confirmLabel={bn ? "রিনিউ বন্ধ করুন" : "Stop renewing"}
        cancelLabel={bn ? "বাতিল" : "Cancel"}
        destructive
        pending={confirmStop !== null && busy === `stop:${confirmStop.id}`}
        onConfirm={async () => {
          if (!confirmStop) return;
          const res = await run(`stop:${confirmStop.id}`, () => stopRenewalAction(confirmStop.id));
          if (res.ok) setConfirmStop(null);
        }}
      />

      <ConfirmDialog
        open={confirmDeleteExpense !== null}
        onOpenChange={(o) => !o && setConfirmDeleteExpense(null)}
        title={bn ? "খরচ মুছে ফেলবেন?" : "Delete this expense?"}
        description={
          confirmDeleteExpense
            ? confirmDeleteExpense.isRenewal && !confirmDeleteExpense.renewedAt
              ? bn
                ? `"${confirmDeleteExpense.title}" এর এই রিনিউ পেমেন্ট মুছে যাবে, আর আগের পেমেন্টটা আবার রিনিউয়ের অপেক্ষায় থাকবে।`
                : `This renewal payment of "${confirmDeleteExpense.title}" is deleted and the previous one waits for renewal again.`
              : bn
                ? `"${confirmDeleteExpense.title}" (${money(confirmDeleteExpense.amountBdt)}) হিসাব থেকে স্থায়ীভাবে মুছে যাবে।`
                : `"${confirmDeleteExpense.title}" (${money(confirmDeleteExpense.amountBdt)}) will be removed for good.`
            : undefined
        }
        confirmLabel={bn ? "মুছুন" : "Delete"}
        cancelLabel={bn ? "বাতিল" : "Cancel"}
        destructive
        pending={confirmDeleteExpense !== null && busy === `del-e:${confirmDeleteExpense.id}`}
        onConfirm={async () => {
          if (!confirmDeleteExpense) return;
          const res = await run(`del-e:${confirmDeleteExpense.id}`, () => deleteExpenseAction(confirmDeleteExpense.id));
          if (res.ok) setConfirmDeleteExpense(null);
        }}
      />

      <ConfirmDialog
        open={confirmDeleteIncome !== null}
        onOpenChange={(o) => !o && setConfirmDeleteIncome(null)}
        title={bn ? "আয় মুছে ফেলবেন?" : "Delete this income?"}
        description={
          confirmDeleteIncome
            ? bn
              ? `"${confirmDeleteIncome.title}" (${money(confirmDeleteIncome.amountBdt)}) হিসাব থেকে স্থায়ীভাবে মুছে যাবে।`
              : `"${confirmDeleteIncome.title}" (${money(confirmDeleteIncome.amountBdt)}) will be removed for good.`
            : undefined
        }
        confirmLabel={bn ? "মুছুন" : "Delete"}
        cancelLabel={bn ? "বাতিল" : "Cancel"}
        destructive
        pending={confirmDeleteIncome !== null && busy === `del-i:${confirmDeleteIncome.id}`}
        onConfirm={async () => {
          if (!confirmDeleteIncome) return;
          const res = await run(`del-i:${confirmDeleteIncome.id}`, () => deleteIncomeAction(confirmDeleteIncome.id));
          if (res.ok) setConfirmDeleteIncome(null);
        }}
      />
    </>
  );
}
