import crypto from "crypto";

const TRACKING_SECRET =
  process.env.NEXTAUTH_SECRET ||
  process.env.JWT_SECRET ||
  "salesmanpro-service-tracking-secret";

export function generateTrackingToken(): { token: string; tokenHash: string } {
  const token = crypto.randomBytes(20).toString("hex");
  const tokenHash = hashTrackingToken(token);
  return { token, tokenHash };
}

export function hashTrackingToken(token: string): string {
  return crypto
    .createHmac("sha256", TRACKING_SECRET)
    .update(String(token || "").trim())
    .digest("hex");
}

/**
 * Generates a deterministic HMAC-signed tracking token for a reference + companyId
 * so existing bookings/job cards without a stored random token can still receive
 * a PII-free tracking URL (?token=...).
 */
export function buildSignedTrackingToken(companyId: string, reference: string): string {
  const payload = Buffer.from(`${companyId}:${reference.trim().toUpperCase()}`).toString("base64url");
  const sig = crypto
    .createHmac("sha256", TRACKING_SECRET)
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
      .createHmac("sha256", TRACKING_SECRET)
      .update(payload)
      .digest("base64url")
      .slice(0, 24);
    if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expectedSig))) {
      return null;
    }
    const decoded = Buffer.from(payload, "base64url").toString("utf8");
    const sepIdx = decoded.indexOf(":");
    if (sepIdx <= 0) return null;
    return {
      companyId: decoded.slice(0, sepIdx),
      reference: decoded.slice(sepIdx + 1),
    };
  } catch {
    return null;
  }
}

