import crypto from "node:crypto";

declare global {
  var __salesmanproEphemeralAuthSecret: string | undefined;
}

/**
 * Resolves the authoritative JWT signing/verification secret.
 * Fails closed in production if NEXTAUTH_SECRET / AUTH_SECRET is missing.
 * In development/test, generates a per-process random ephemeral secret.
 */
export function getAuthSecret(): string {
  const configured = process.env.NEXTAUTH_SECRET || process.env.AUTH_SECRET;
  if (configured && configured.trim().length > 0) {
    return configured;
  }

  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "[AUTH_CONFIG_ERROR] NEXTAUTH_SECRET or AUTH_SECRET must be configured in production.",
    );
  }

  if (!globalThis.__salesmanproEphemeralAuthSecret) {
    globalThis.__salesmanproEphemeralAuthSecret = crypto
      .randomBytes(32)
      .toString("hex");
  }
  return globalThis.__salesmanproEphemeralAuthSecret;
}
