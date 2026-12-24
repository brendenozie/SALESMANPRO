import { NextResponse } from "next/server";
import { z } from "zod";
import { formatResponse } from "@/lib/formatResponse";

export type ParseBodyResult<T> =
  | { success: true; data: T }
  | { success: false; response: NextResponse };

const peeked = new WeakMap<Request, { clone: Request; body: Promise<any> }>();

/**
 * Reads a JSON body without using it up, so the handler can still read it. Undefined when it is not JSON.
 * The clone is kept for as long as the request: on Node 22, once a clone is garbage collected the
 * original body can no longer be read, and a valid save fails as "Malformed JSON".
 */
export function peekJsonBody(req: Request): Promise<any> {
  let entry = peeked.get(req);
  if (!entry) {
    const clone = req.clone();
    entry = { clone, body: clone.json().catch(() => undefined) };
    peeked.set(req, entry);
  }
  return entry.body;
}

/**
 * Safely parses a JSON request body and validates it against a Zod schema
 * BEFORE any database or external service calls are executed.
 */
export async function parseJsonBody<T>(
  req: Request,
  schema: z.ZodType<T, z.ZodTypeDef, any>,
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
