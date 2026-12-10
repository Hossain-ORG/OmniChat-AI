import { z } from "zod";
import { idSchema, optionalText, wholeNumber } from "./common";

export const productSchema = z.object({
  title: z.string().trim().min(2, "Title must be at least 2 characters").max(150, "Title is too long"),
  category: optionalText(80, "Category"),
  price: wholeNumber("Price", 10_000_000),
  stock: wholeNumber("Stock", 1_000_000),
  description: optionalText(3000, "Description"),
  imageUrl: optionalText(500, "Image URL").refine((v) => v === "" || /^https?:\/\/\S+\.\S+$/i.test(v), "Enter a valid http(s) image URL"),
  variants: optionalText(1000, "Variants"),
  isActive: z.boolean(),
});
export type ProductInput = z.infer<typeof productSchema>;

export const productUpdateSchema = productSchema.extend({ id: idSchema });
export const productIdSchema = z.object({ id: idSchema });
export const productToggleSchema = z.object({ id: idSchema, isActive: z.boolean() });
export const csvImportSchema = z.object({
  products: z.array(productSchema).min(1, "Add at least one valid product row").max(200, "Maximum 200 products per import"),
});
