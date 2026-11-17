import { NextResponse } from "next/server";
import { z, ZodSchema } from "zod";
import { formatResponse } from "@/lib/formatResponse";

export type ParseBodyResult<T> =
  | { success: true; data: T }
  | { success: false; response: NextResponse };

/**
 * Safely parses a JSON request body and validates it against a Zod schema
 * BEFORE any database or external service calls are executed.
 */
export async function parseJsonBody<T>(
  req: Request,
  schema: ZodSchema<T>,
): Promise<ParseBodyResult<T>> {
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return {
      success: false,
      response: formatResponse(false, null, "Malformed JSON request body", 400),
    };
  }

  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    const details = parsed.error.issues.map((issue) => ({
      path: issue.path.join("."),
      message: issue.message,
    }));
    return {
      success: false,
      response: formatResponse(
        false,
        { details },
        details[0]?.message || "Validation failed",
        400,
      ),
    };
  }

  return { success: true, data: parsed.data };
}

/**
 * Reusable 24-hex MongoDB ObjectId Zod validator.
 */
export const objectIdSchema = z
  .string()
  .trim()
  .regex(/^[0-9a-fA-F]{24}$/, "Invalid ObjectId format");
