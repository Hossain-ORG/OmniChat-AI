import { z } from "zod";

export const visitorIdSchema = z
  .string()
  .trim()
  .min(6, "visitorId is too short")
  .max(80, "visitorId is too long")
  .regex(/^[A-Za-z0-9_-]+$/, "visitorId has invalid characters");

export const workspacePublicKeySchema = z.string().trim().regex(/^pk_[A-Za-z0-9_]{4,96}$/, "Invalid workspace public key");

export const widgetPostSchema = z.object({
  workspacePublicKey: workspacePublicKeySchema,
  visitorId: visitorIdSchema,
  message: z.string().trim().min(1, "Message is empty").max(2000, "Message is too long"),
  visitorName: z.string().trim().max(80).optional(),
  pageUrl: z.string().max(500).optional(),
  pageTitle: z.string().trim().max(200).optional(),
  pageProductId: z.string().trim().max(120).optional(),
});

export const widgetGetSchema = z.object({
  key: workspacePublicKeySchema,
  visitorId: visitorIdSchema,
  since: z.string().datetime({ offset: true }).optional(),
  before: z.string().datetime({ offset: true }).optional(),
  limit: z.coerce.number().int().min(1).max(50).optional(),
});
