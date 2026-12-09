import type { ZodError, ZodType, ZodTypeDef } from "zod";

/** Uniform return type for every server action (serialisable, safe to send to the client). */
export type ActionResult<T = undefined> =
  | { ok: true; message?: string; data?: T }
  | { ok: false; message: string; fieldErrors?: Record<string, string[] | undefined> };

export function zodFailure(error: ZodError, message = "Please fix the highlighted fields."): ActionResult<never> {
  return { ok: false, message, fieldErrors: error.flatten().fieldErrors as Record<string, string[] | undefined> };
}

/** Validate untrusted input against a schema. Never trust client-side validation alone. */
export function validate<Output, Input>(
  schema: ZodType<Output, ZodTypeDef, Input>,
  input: unknown,
): { success: true; data: Output } | { success: false; result: ActionResult<never> } {
  const parsed = schema.safeParse(input);
  if (parsed.success) return { success: true, data: parsed.data };
  return { success: false, result: zodFailure(parsed.error) };
}

export function fail(message: string): ActionResult<never> {
  return { ok: false, message };
}
