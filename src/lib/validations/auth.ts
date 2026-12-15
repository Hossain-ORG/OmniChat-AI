import { z } from "zod";
import { emailSchema } from "./common";

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, "Password is required").max(200),
});
export type LoginInput = z.infer<typeof loginSchema>;

// ---------------------------------------------------------------------------
// Bangla login / password-reset forms
// ---------------------------------------------------------------------------

const emailBn = z
  .string({ required_error: "ইমেইল দিন" })
  .trim()
  .toLowerCase()
  .min(1, "ইমেইল দিন")
  .email("সঠিক ইমেইল ঠিকানা দিন")
  .max(254, "ইমেইল অনেক লম্বা");

const newPasswordBn = z
  .string()
  .min(8, "পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের হতে হবে")
  .max(100, "পাসওয়ার্ড অনেক লম্বা")
  .regex(/[A-Za-z]/, "পাসওয়ার্ডে অন্তত একটি অক্ষর (a-z) রাখুন")
  .regex(/\d/, "পাসওয়ার্ডে অন্তত একটি সংখ্যা রাখুন");

export const loginSchemaBn = z.object({
  email: emailBn,
  password: z.string().min(1, "পাসওয়ার্ড দিন").max(200),
});

export const forgotPasswordSchema = z.object({ email: emailBn });
export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;

export const resetPasswordSchema = z
  .object({
    token: z.string().regex(/^[a-f0-9]{64}$/, "রিসেট লিংকটি সঠিক নয়"),
    password: newPasswordBn,
    confirmPassword: z.string().min(1, "পাসওয়ার্ডটি আবার লিখুন"),
  })
  .refine((v) => v.password === v.confirmPassword, { path: ["confirmPassword"], message: "দুটি পাসওয়ার্ড মেলেনি" });
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;

export const verifyTokenSchema = z.object({ token: z.string().regex(/^[a-f0-9]{64}$/) });

export const registerSchema = z.object({
  name: z.string().trim().min(2, "নাম কমপক্ষে ২ অক্ষরের হতে হবে").max(80, "নাম অনেক লম্বা"),
  businessName: z.string().trim().min(2, "ব্যবসার নাম কমপক্ষে ২ অক্ষরের হতে হবে").max(80, "ব্যবসার নাম অনেক লম্বা"),
  email: emailBn,
  password: newPasswordBn,
  // Checked on the server as well, so the account can't be created without accepting.
  acceptTerms: z.boolean().refine((v) => v === true, "অ্যাকাউন্ট খুলতে শর্তাবলী ও প্রাইভেসি পলিসিতে সম্মতি দিন"),
});
export type RegisterInput = z.infer<typeof registerSchema>;

/** Sign-up from a team invite: no business is created, so no business name is asked. */
export const inviteRegisterSchema = registerSchema.extend({
  businessName: z.string().trim().max(80),
});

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
