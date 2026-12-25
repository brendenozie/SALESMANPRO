// /lib/hooks/handlePrismaError.ts
import { Prisma } from "@prisma/client";
import { formatResponse } from "../formatResponse";

export function handlePrismaError(error: unknown, requestId?: string) {
  // A refusal thrown on purpose, such as a teacher closing a term. It explains itself and is not a server fault.
  const refusal = error as { name?: string; statusCode?: number; code?: string; message?: string } | null;
  if (refusal?.name === "AIPlatformError" && refusal.statusCode && refusal.statusCode >= 400 && refusal.statusCode < 500) {
    return formatResponse(false, null, { code: refusal.code || "REFUSED", message: refusal.message || "Refused" }, refusal.statusCode, undefined, requestId);
  }

  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    switch (error.code) {
      case "P2002": // Unique constraint
        return formatResponse(
          false,
          null,
          { code: "DUPLICATE_ENTRY", message: "Duplicate entry already exists" },
          409,
          undefined,
          requestId,
        );

      case "P2003": // Foreign key constraint
        return formatResponse(
          false,
          null,
          { code: "CONFLICTING_RELATION", message: "Linked records prevent this action" },
          409,
          undefined,
          requestId,
        );

      case "P2025": // Record not found
        return formatResponse(
          false,
          null,
          { code: "NOT_FOUND", message: "Record not found" },
          404,
          undefined,
          requestId,
        );

      default:
        console.error(`[PRISMA_DB_ERROR][${requestId || "unknown"}] code: ${error.code}:`, error.message);
        return formatResponse(
          false,
          null,
          { code: "DATABASE_ERROR", message: "A database error occurred" },
          500,
          undefined,
          requestId,
        );
    }
  }

  console.error(`[UNHANDLED_ERROR][${requestId || "unknown"}]:`, error);
  return formatResponse(
    false,
    null,
    { code: "INTERNAL_SERVER_ERROR", message: "Internal server error" },
    500,
    undefined,
    requestId,
  );
}
