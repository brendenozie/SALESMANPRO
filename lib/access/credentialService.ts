/**
 * Credential Management & Visitor Pass Security Service
 * Enforces Privacy-by-Design: No raw biometric images or templates stored centrally.
 */

import crypto from "crypto";
import prisma from "@/server/db/prismadb";
import { CredentialType, DynamicQrPassPayload } from "./types";

function getPassSigningSecret(): string {
  return (
    process.env.VISITOR_PASS_SECRET ||
    process.env.NEXTAUTH_SECRET ||
    "salesmanpro-visitor-dynamic-qr-signing-key-2026"
  );
}

export function hashPinCode(pin: string): string {
  return crypto.createHash("sha256").update(pin.trim()).digest("hex");
}

/**
 * Creates or updates an enrolled subject credential reference
 */
export async function registerCredential(params: {
  companyId: string;
  subjectId: string;
  type: CredentialType;
  cardUid?: string;
  pin?: string;
  hardwareTokenId?: string;
  fingerIndex?: number;
  templateVersion?: string;
}) {
  const pinSha256 = params.pin ? hashPinCode(params.pin) : undefined;

  return prisma.accessCredential.create({
    data: {
      companyId: params.companyId,
      subjectId: params.subjectId,
      type: params.type,
      cardUid: params.cardUid ? params.cardUid.toUpperCase().trim() : null,
      pinSha256: pinSha256 || null,
      hardwareTokenId: params.hardwareTokenId || null,
      fingerIndex: params.fingerIndex ?? null,
      templateVersion: params.templateVersion || null,
      isEnrolled: true,
    },
  });
}

/**
 * Revokes a credential immediately
 */
export async function revokeCredential(credentialId: string, reason: string) {
  return prisma.accessCredential.update({
    where: { id: credentialId },
    data: {
      isEnrolled: false,
      revokedAt: new Date(),
      revocationReason: reason,
    },
  });
}

/**
 * Issues a dynamic, rotating QR visitor pass
 */
export async function issueVisitorPass(params: {
  companyId: string;
  hostSubjectId: string;
  visitorName: string;
  visitorPhone: string;
  visitorIdNumber?: string;
  purpose?: string;
  validFrom: Date;
  validTo: Date;
  maxUses?: number;
  vehiclePlate?: string;
}) {
  const dynamicQrSecret = crypto.randomBytes(32).toString("hex");
  const entryOtp = String(Math.floor(100000 + Math.random() * 900000)); // 6-digit PIN

  const pass = await prisma.visitorPass.create({
    data: {
      companyId: params.companyId,
      hostSubjectId: params.hostSubjectId,
      visitorName: params.visitorName,
      visitorPhone: params.visitorPhone,
      visitorIdNumber: params.visitorIdNumber || null,
      purpose: params.purpose || null,
      entryOtp,
      dynamicQrSecret,
      validFrom: params.validFrom,
      validTo: params.validTo,
      maxUses: params.maxUses ?? 1,
      vehiclePlate: params.vehiclePlate ? params.vehiclePlate.toUpperCase().trim() : null,
      status: "ACTIVE",
    },
  });

  return pass;
}

/**
 * Generates an ephemeral TOTP QR token for an active VisitorPass (valid for 60 seconds)
 */
export function generateDynamicQrToken(pass: {
  id: string;
  companyId: string;
  hostSubjectId: string;
  visitorName: string;
  validFrom: Date;
  validTo: Date;
  dynamicQrSecret: string;
}): string {
  const timeStep = Math.floor(Date.now() / 60000); // 60-second window
  const payload: DynamicQrPassPayload = {
    passId: pass.id,
    companyId: pass.companyId,
    hostSubjectId: pass.hostSubjectId,
    visitorName: pass.visitorName,
    validFrom: pass.validFrom.getTime(),
    validTo: pass.validTo.getTime(),
    salt: crypto.randomBytes(4).toString("hex"),
  };

  const payloadBase64 = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const signature = crypto
    .createHmac("sha256", getPassSigningSecret() + pass.dynamicQrSecret)
    .update(`${payloadBase64}:${timeStep}`)
    .digest("base64url");

  return `${payloadBase64}.${signature}`;
}

/**
 * Verifies an ephemeral dynamic QR token presented at an entrance
 */
export async function verifyDynamicQrToken(
  tokenString: string,
): Promise<{ isValid: boolean; pass?: any; error?: string }> {
  try {
    const [payloadBase64, signature] = tokenString.split(".");
    if (!payloadBase64 || !signature) {
      return { isValid: false, error: "Invalid token format" };
    }

    const payload: DynamicQrPassPayload = JSON.parse(
      Buffer.from(payloadBase64, "base64url").toString("utf8"),
    );

    const now = Date.now();
    if (now < payload.validFrom || now > payload.validTo) {
      return { isValid: false, error: "Visitor pass has expired" };
    }

    const pass = await prisma.visitorPass.findUnique({
      where: { id: payload.passId },
    });

    if (!pass || pass.status !== "ACTIVE" || pass.companyId !== payload.companyId) {
      return { isValid: false, error: "Pass not found or revoked" };
    }

    if (pass.usedCount >= pass.maxUses) {
      return { isValid: false, error: "Pass usage limit exceeded" };
    }

    // Verify HMAC signature against current and previous 60s window to handle clock drift
    const currentStep = Math.floor(now / 60000);
    const validSteps = [currentStep, currentStep - 1, currentStep + 1];

    let signatureMatch = false;
    for (const step of validSteps) {
      const expectedSig = crypto
        .createHmac("sha256", getPassSigningSecret() + pass.dynamicQrSecret)
        .update(`${payloadBase64}:${step}`)
        .digest("base64url");
      if (crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expectedSig))) {
        signatureMatch = true;
        break;
      }
    }

    if (!signatureMatch) {
      return { isValid: false, error: "Invalid or expired QR signature" };
    }

    // Increment usage counter
    await prisma.visitorPass.update({
      where: { id: pass.id },
      data: {
        usedCount: { increment: 1 },
        status: pass.usedCount + 1 >= pass.maxUses ? "COMPLETED" : "ACTIVE",
      },
    });

    return { isValid: true, pass };
  } catch (err: any) {
    return { isValid: false, error: err.message || "Failed to parse QR token" };
  }
}

