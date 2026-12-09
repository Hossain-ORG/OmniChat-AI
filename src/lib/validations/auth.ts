import { z } from "zod";
import { emailSchema } from "./common";

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, "Password is required").max(200),
});
export type LoginInput = z.infer<typeof loginSchema>;

export const registerSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters").max(80, "Name is too long"),
  businessName: z.string().trim().min(2, "Business name must be at least 2 characters").max(80, "Business name is too long"),
  email: emailSchema,
  password: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .max(100, "Password is too long")
    .regex(/[A-Za-z]/, "Password must contain a letter")
    .regex(/\d/, "Password must contain a number"),
});
export type RegisterInput = z.infer<typeof registerSchema>;

/** Query string Google sends to the OAuth callback. */
export const googleCallbackQuerySchema = z.union([
  z.object({ code: z.string().min(1).max(2048), state: z.string().min(16).max(256) }),
  z.object({ error: z.string().min(1).max(200) }),
]);

/** OpenID Connect userinfo response. */
export const googleUserInfoSchema = z.object({
  sub: z.string().min(1),
  email: z.string().email(),
  email_verified: z.boolean(),
  name: z.string().optional(),
  given_name: z.string().optional(),
  picture: z.string().url().optional(),
});
export type GoogleUserInfo = z.infer<typeof googleUserInfoSchema>;

export const googleTokenResponseSchema = z.object({
  access_token: z.string().min(1),
  id_token: z.string().optional(),
  expires_in: z.number().optional(),
  token_type: z.string(),
});
