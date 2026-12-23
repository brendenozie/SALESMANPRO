import crypto from "crypto";

/** Read when used. There is no built-in fallback: anyone could sign links with a published one. */
function trackingSecret(): string {
  const secret = process.env.NEXTAUTH_SECRET || process.env.AUTH_SECRET || process.env.JWT_SECRET;
  if (!secret) throw new Error("NEXTAUTH_SECRET is required to sign booking links.");
  return secret;
}

export function generateTrackingToken(): { token: string; tokenHash: string } {
  const token = crypto.randomBytes(20).toString("hex");
  const tokenHash = hashTrackingToken(token);
  return { token, tokenHash };
}

export function hashTrackingToken(token: string): string {
  return crypto
    .createHmac("sha256", trackingSecret())
    .update(String(token || "").trim())
    .digest("hex");
}

/**
 * Generates a deterministic HMAC-signed tracking token for a reference + companyId
 * so existing bookings/job cards without a stored random token can still receive
 * a PII-free tracking URL (?token=...).
 */
export function buildSignedTrackingToken(
  companyId: string,
  reference: string,
  ttlSeconds = 30 * 24 * 60 * 60
): string {
  const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
  const payload = Buffer.from(
    `${companyId}:${reference.trim().toUpperCase()}:${exp}`
  ).toString("base64url");
  const sig = crypto
    .createHmac("sha256", trackingSecret())
    .update(payload)
    .digest("base64url")
    .slice(0, 24);
  return `${payload}.${sig}`;
}

export function verifySignedTrackingToken(
  token: string
): { companyId: string; reference: string } | null {
  try {
    const parts = String(token || "").trim().split(".");
    if (parts.length !== 2) return null;
    const [payload, sig] = parts;
    const expectedSig = crypto
      .createHmac("sha256", trackingSecret())
      .update(payload)
      .digest("base64url")
      .slice(0, 24);
    if (sig.length !== expectedSig.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expectedSig))) {
      return null;
    }
    const decoded = Buffer.from(payload, "base64url").toString("utf8");
    const segments = decoded.split(":");
    if (segments.length < 2) return null;
    const companyId = segments[0];
    // Support 3-segment (companyId:reference:exp) and legacy 2-segment (companyId:reference)
    if (segments.length >= 3 && /^\d+$/.test(segments[segments.length - 1])) {
      const exp = Number(segments[segments.length - 1]);
      if (Math.floor(Date.now() / 1000) > exp) return null;
      return {
        companyId,
        reference: segments.slice(1, -1).join(":"),
      };
    }
    return {
      companyId,
      reference: segments.slice(1).join(":"),
    };
  } catch {
    return null;
  }
}

