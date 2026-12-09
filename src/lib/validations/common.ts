import { z } from "zod";

/** Prisma cuid() ids. */
export const idSchema = z.string().cuid("Invalid id");

/** Optional free text: may be an empty string; the server stores "" as NULL. */
export const optionalText = (max: number, label = "This field") =>
  z.string().trim().max(max, `${label} must be at most ${max} characters`);

export const wholeNumber = (label: string, max: number) =>
  z
    .number({ invalid_type_error: `${label} must be a number`, required_error: `${label} is required` })
    .int(`${label} must be a whole number`)
    .min(0, `${label} cannot be negative`)
    .max(max, `${label} is too large`);

export const emailSchema = z
  .string({ required_error: "Email is required" })
  .trim()
  .toLowerCase()
  .min(1, "Email is required")
  .email("Enter a valid email address")
  .max(254);

/** Convert "" to null for the given optional text columns before writing them. */
export function emptyToNull<T extends Record<string, unknown>, K extends keyof T>(
  values: T,
  keys: readonly K[],
): Omit<T, K> & { [P in K]: string | null } {
  const out: Record<string, unknown> = { ...values };
  for (const key of keys) {
    const v = values[key];
    out[key as string] = typeof v === "string" && v.trim() !== "" ? v : null;
  }
  return out as Omit<T, K> & { [P in K]: string | null };
}
