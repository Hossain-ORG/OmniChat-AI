import { z } from "zod";
import { optionalText } from "./common";

export const profileSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters").max(80, "Name is too long"),
});

export const avatarSchema = z.object({
  image: optionalText(500, "Profile image URL").refine((v) => v === "" || /^https?:\/\/\S+\.\S+$/i.test(v), "Enter a valid http(s) image URL"),
});

export const passwordChangeSchema = z
  .object({
    currentPassword: z.string().max(200).optional().default(""),
    newPassword: z
      .string()
      .min(8, "Password must be at least 8 characters")
      .max(100, "Password is too long")
      .regex(/[A-Za-z]/, "Password must contain a letter")
      .regex(/\d/, "Password must contain a number"),
    confirmPassword: z.string(),
  })
  .refine((d) => d.newPassword === d.confirmPassword, { path: ["confirmPassword"], message: "Passwords do not match" });
