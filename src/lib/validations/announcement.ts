import { z } from "zod";
import { idSchema, optionalText } from "./common";

export const announcementCategorySchema = z.enum(["FEATURE", "BUG_FIX", "MAINTENANCE", "GENERAL"]);
export type AnnouncementCategoryValue = z.infer<typeof announcementCategorySchema>;

export const announcementSchema = z.object({
  title: z.string().trim().min(2, "Title must be at least 2 characters").max(160, "Title is too long"),
  description: z.string().trim().min(4, "Description must be at least 4 characters").max(5000, "Description is too long"),
  category: announcementCategorySchema.default("FEATURE"),
  version: optionalText(30, "Version"),
  attachmentUrl: optionalText(600, "Attachment URL").refine(
    (v) => v === "" || /^https?:\/\/\S+\.\S+$/i.test(v),
    "Enter a valid http(s) URL",
  ),
  attachmentName: optionalText(200, "Attachment name"),
  attachmentType: z.enum(["", "image", "document"]).optional().default(""),
  isPinned: z.boolean().default(false),
  isPublished: z.boolean().default(true),
});

export type AnnouncementInput = z.infer<typeof announcementSchema>;

export const announcementUpdateSchema = announcementSchema.extend({ id: idSchema });
export const announcementIdSchema = z.object({ id: idSchema });
