/** Rows per page for every paginated table. Change it here to change all of them. */
export const TABLE_PAGE_SIZE = 10;

/** `?page=` from the URL → a page number ≥ 1 (anything invalid becomes 1). */
export function parsePage(raw: string | string[] | undefined | null): number {
  const value = Array.isArray(raw) ? raw[0] : raw;
  return Math.max(1, Number.parseInt(value ?? "1", 10) || 1);
}

/** Prisma `skip`/`take` for a 1-based page. */
export function pageArgs(page: number, pageSize: number = TABLE_PAGE_SIZE): { skip: number; take: number } {
  return { skip: (Math.max(1, page) - 1) * pageSize, take: pageSize };
}
