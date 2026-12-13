import { z } from "zod";
import { sanitizePageTitle, sanitizePageUrl } from "@/lib/page-context";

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
  visitorName: z.string().max(200).optional().transform((v) => sanitizePageTitle(v, 80)),
  // Untrusted page metadata: a bad value is dropped (never rejects the visitor's message).
  pageUrl: z.string().max(2000).optional().transform((v) => sanitizePageUrl(v)),
  pageTitle: z.string().max(1000).optional().transform((v) => sanitizePageTitle(v)),
  pageProductId: z.string().max(120).optional().transform((v) => sanitizePageTitle(v, 120)),
});

export const widgetGetSchema = z.object({
  key: workspacePublicKeySchema,
  visitorId: visitorIdSchema,
  since: z.string().datetime({ offset: true }).optional(),
  before: z.string().datetime({ offset: true }).optional(),
  limit: z.coerce.number().int().min(1).max(50).optional(),
});
