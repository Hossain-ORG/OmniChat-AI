import type { Prisma } from "@prisma/client";
import { requireSuperAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getLang, pageTitle } from "@/lib/i18n-server";
import {
  expenseByCategory,
  financeTotals,
  maybeRunRenewalReminders,
  monthlyFinance,
  monthlyFixedCost,
  toExpenseItem,
  toIncomeItem,
  upcomingRenewals,
} from "@/lib/finance";
import { FINANCE_CATEGORIES, dayKeyOf, parsePeriod, periodRange, type FinanceCategoryId } from "@/lib/finance-shared";
import { FinanceManager } from "@/components/admin/finance-manager";

export const dynamic = "force-dynamic";
export const generateMetadata = pageTitle("Finance", "হিসাব");

const PAGE_SIZE = 20;

export default async function AdminFinancePage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requireSuperAdmin();
  maybeRunRenewalReminders();
  const [lang, params] = await Promise.all([getLang(), searchParams]);

  const period = parsePeriod(params.period);
  const range = periodRange(period);
  const tab = params.tab === "income" ? "income" : "expenses";
  const q = (params.q ?? "").trim().slice(0, 100);
  const categoryRaw = (params.category ?? "").toUpperCase();
  const category = (FINANCE_CATEGORIES as readonly string[]).includes(categoryRaw) ? (categoryRaw as FinanceCategoryId) : null;
  const askedPage = Math.max(1, Number.parseInt(params.page ?? "1", 10) || 1);
  const inRange = range.gte || range.lt ? range : undefined;

  const text = (fields: string[]) =>
    q ? { OR: fields.map((f) => ({ [f]: { contains: q, mode: "insensitive" as const } })) } : {};
  const expenseWhere: Prisma.FinanceExpenseWhereInput = {
    ...(inRange ? { paidAt: inRange } : {}),
    ...(category ? { category } : {}),
    ...text(["title", "vendor", "note"]),
  };
  const incomeWhere: Prisma.FinanceIncomeWhereInput = {
    ...(inRange ? { receivedAt: inRange } : {}),
    ...text(["title", "source", "note"]),
  };

  const [expenseCount, incomeCount] = await Promise.all([
    prisma.financeExpense.count({ where: expenseWhere }),
    prisma.financeIncome.count({ where: incomeWhere }),
  ]);
  // Past the last page (say, after deleting its only row) → show the last page instead of nothing.
  const page = Math.min(askedPage, Math.max(1, Math.ceil((tab === "expenses" ? expenseCount : incomeCount) / PAGE_SIZE)));

  const [totals, fixed, monthly, categories, renewals, rows] = await Promise.all([
    financeTotals(range),
    monthlyFixedCost(),
    monthlyFinance(12),
    expenseByCategory(range),
    upcomingRenewals(),
    tab === "expenses"
      ? prisma.financeExpense
          .findMany({ where: expenseWhere, orderBy: [{ paidAt: "desc" }, { createdAt: "desc" }], skip: (page - 1) * PAGE_SIZE, take: PAGE_SIZE })
          .then((r) => ({ expenses: r.map(toExpenseItem), incomes: [] }))
      : prisma.financeIncome
          .findMany({ where: incomeWhere, orderBy: [{ receivedAt: "desc" }, { createdAt: "desc" }], skip: (page - 1) * PAGE_SIZE, take: PAGE_SIZE })
          .then((r) => ({ expenses: [], incomes: r.map(toIncomeItem) })),
  ]);

  return (
    <div className="animate-fade-up">
      <FinanceManager
        lang={lang}
        today={dayKeyOf()}
        period={period}
        tab={tab}
        totals={totals}
        fixed={fixed}
        monthly={monthly}
        categories={categories}
        renewals={renewals}
        expenses={rows.expenses}
        incomes={rows.incomes}
        expenseCount={expenseCount}
        incomeCount={incomeCount}
        page={page}
        pageSize={PAGE_SIZE}
        params={{
          period: params.period,
          tab: tab === "income" ? "income" : undefined,
          q: q || undefined,
          category: category ? category.toLowerCase() : undefined,
        }}
      />
    </div>
  );
}
