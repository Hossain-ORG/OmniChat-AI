import { z } from "zod";
import { idSchema, optionalText, wholeNumber } from "./common";

export const serviceImageItemSchema = z.object({
  url: z.string().trim().refine((v) => /^https?:\/\/\S+\.\S+$/i.test(v), "Enter a valid http(s) image URL"),
  variant: z.string().trim().max(80, "Label too long").optional(),
});

export const serviceSchema = z.object({
  title: z.string().trim().min(2, "Title must be at least 2 characters").max(150, "Title is too long"),
  category: optionalText(80, "Category"),
  price: wholeNumber("Price", 10_000_000),
  duration: optionalText(80, "Duration"),
  packages: optionalText(500, "Packages"),
  description: optionalText(3000, "Description"),
  imageUrl: optionalText(500, "Image URL").refine(
    (v) => v === "" || /^https?:\/\/\S+\.\S+$/i.test(v),
    "Enter a valid http(s) image URL",
  ),
  images: z.array(serviceImageItemSchema).optional(),
  isActive: z.boolean(),
});

export type ServiceInput = z.infer<typeof serviceSchema>;

export const serviceUpdateSchema = serviceSchema.extend({ id: idSchema });
export const serviceIdSchema = z.object({ id: idSchema });
export const serviceToggleSchema = z.object({ id: idSchema, isActive: z.boolean() });
export const servicePostLinksSchema = z.object({
  id: idSchema,
  linkedPostUrls: z.array(z.string().trim().min(4).max(500)).max(20),
});
