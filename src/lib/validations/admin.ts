import { z } from "zod";
import { idSchema } from "./common";

export const creditAdjustmentSchema = z.object({
  workspaceId: idSchema,
  direction: z.enum(["GRANT", "DEDUCT"]),
  bucket: z.enum(["FREE", "PAID"]),
  amount: z
    .number({ invalid_type_error: "Amount must be a number", required_error: "Amount is required" })
    .int("Amount must be a whole number")
    .min(1, "Amount must be at least 1")
    .max(1_000_000, "Amount is too large"),
  reason: z.string().trim().min(3, "Give a short reason for the audit log").max(300, "Reason is too long"),
});
export type CreditAdjustmentInput = z.infer<typeof creditAdjustmentSchema>;

export const workspaceStatusSchema = z
  .object({
    workspaceId: idSchema,
    status: z.enum(["ACTIVE", "SUSPENDED"]),
    reason: z.string().trim().max(300, "Reason is too long"),
  })
  .refine((v) => v.status === "ACTIVE" || v.reason.length >= 3, {
    path: ["reason"],
    message: "A reason is required when suspending a workspace",
  });
export type WorkspaceStatusInput = z.infer<typeof workspaceStatusSchema>;

/** Optional enum filter from a query string: "", "ALL" and invalid values all mean "no filter". */
const optionalEnum = <E extends z.ZodEnum<[string, ...string[]]>>(schema: E) =>
  z.preprocess((v) => (v === "" || v === "ALL" ? undefined : v), schema.optional()).catch(undefined);

const page = z.coerce.number().int().min(1).max(10_000).catch(1);

/** Search params for admin list pages (invalid values fall back to defaults instead of erroring). */
export const adminWorkspaceFilterSchema = z.object({
  q: z.string().trim().max(100).catch("").default(""),
  status: optionalEnum(z.enum(["ACTIVE", "SUSPENDED"])),
  credits: optionalEnum(z.enum(["LOW", "EMPTY"])),
  page,
});

export const adminUserFilterSchema = z.object({
  q: z.string().trim().max(100).catch("").default(""),
  status: optionalEnum(z.enum(["ACTIVE", "DELETION_PENDING", "DELETED"])),
  /** Not seen for at least this many days */
  inactive: optionalEnum(z.enum(["7", "30", "90"])),
  role: optionalEnum(z.enum(["OWNER", "MODERATOR", "NONE"])),
  sort: optionalEnum(z.enum(["inactive", "newest"])),
  page,
});

export const userIdSchema = z.object({ userId: idSchema });

export const channelRefSchema = z.object({ channelId: idSchema });

export const workspaceLimitSchema = z.object({
  userId: idSchema,
  maxWorkspaces: z.number().int().min(1).max(50).nullable(),
});

export const adminOrderFilterSchema = z.object({
  channel: optionalEnum(z.enum(["MESSENGER", "INSTAGRAM", "WEB", "OTHERS"])),
  status: optionalEnum(z.enum(["PENDING", "CONFIRMED", "CANCELLED"])),
  workspace: idSchema.optional().catch(undefined),
  page,
});

export const adminConversationFilterSchema = z.object({
  channel: optionalEnum(z.enum(["MESSENGER", "INSTAGRAM", "WEB"])),
  takeover: optionalEnum(z.enum(["HUMAN", "AI"])),
  workspace: idSchema.optional().catch(undefined),
  page,
});

export const adminCreditLogFilterSchema = z.object({
  type: optionalEnum(z.enum(["USAGE", "TOPUP", "GRANT", "ADMIN_GRANT", "ADMIN_DEDUCT"])),
  workspace: idSchema.optional().catch(undefined),
  page,
});

/** Search params for the merchant comments log. */
export const commentFilterSchema = z.object({
  q: z.string().trim().max(100).catch("").default(""),
  status: optionalEnum(z.enum(["REPLIED", "PARTIAL", "SKIPPED", "FAILED", "PENDING"])),
  channel: optionalEnum(z.enum(["MESSENGER", "INSTAGRAM"])),
  hidden: optionalEnum(z.enum(["1", "0"])),
  page,
});

export const merchantOrderFilterSchema = z.object({
  q: z.string().trim().max(100).catch("").default(""),
  channel: optionalEnum(z.enum(["MESSENGER", "INSTAGRAM", "WEB", "OTHERS", "SANDBOX"])),
  status: optionalEnum(z.enum(["PENDING", "CONFIRMED", "CANCELLED"])),
  area: optionalEnum(z.enum(["INSIDE_DHAKA", "OUTSIDE_DHAKA"])),
  page,
});

export const merchantProductFilterSchema = z.object({
  q: z.string().trim().max(100).catch("").default(""),
  category: z.string().trim().max(80).optional().transform((v) => (v && v.length > 0 ? v : undefined)).catch(undefined),
  visibility: optionalEnum(z.enum(["ACTIVE", "HIDDEN"])),
  stock: optionalEnum(z.enum(["IN_STOCK", "LOW", "OUT"])),
  page,
});

export const merchantCreditFilterSchema = z.object({
  type: optionalEnum(z.enum(["USAGE", "TOPUP", "BONUS", "GRANT", "ADMIN_GRANT", "ADMIN_DEDUCT"])),
  bucket: optionalEnum(z.enum(["FREE", "PAID"])),
  page,
});

export const merchantInboxFilterSchema = z.object({
  c: idSchema.optional().catch(undefined),
  q: z.string().trim().max(100).catch("").default(""),
  channel: optionalEnum(z.enum(["MESSENGER", "INSTAGRAM", "WEB"])),
  state: optionalEnum(z.enum(["UNREAD", "HUMAN", "AI"])),
  /** Team filter: chats assigned to me, or to nobody */
  assigned: optionalEnum(z.enum(["ME", "NONE"])),
});

/** Super-admin: plan limits in Settings. Only the free plan exists today; paid plans come later. */
export const planLimitsSchema = z.object({
  freePlanMaxModerators: z.number().int().min(0).max(100),
});

/** Super-admin: per-workspace moderator cap. null = use the free plan limit. */
export const moderatorLimitSchema = z.object({
  workspaceId: idSchema,
  maxModerators: z.number().int().min(0).max(100).nullable(),
});
