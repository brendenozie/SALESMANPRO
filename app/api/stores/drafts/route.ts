/**
 * app/api/stores/drafts/route.ts
 *
 * Server-side cross-device Store Onboarding Draft persistence API.
 * Enables seamless resume across Desktop, Mobile Web, and Android.
 *
 * Security & Integrity:
 * - Strictly scoped to authenticated user (`userId: actor.id`).
 * - Strips plaintext payment gateway secret keys before persisting draft JSON.
 * - Supports optimistic concurrency (`expectedVersion`) to prevent stale tabs
 *   or devices from silently overwriting newer edits.
 * - 100% deterministic — zero AI dependencies.
 */

import prisma from "@/server/db/prismadb";
import { getAuthSession } from "@/lib/auth";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { z } from "zod";

export const dynamic = "force-dynamic";

const MAX_DRAFT_PAYLOAD_BYTES = 512 * 1024; // 512 KB cap

const saveDraftSchema = z.object({
  id: z.string().optional(),
  companyId: z.string().nullable().optional(),
  setupMode: z.enum(["EXPRESS", "FULL"]).optional().default("EXPRESS"),
  currentStep: z.number().int().min(0).max(50).optional().default(0),
  completedSteps: z.array(z.string().max(64)).max(50).optional().default([]),
  deviceOrigin: z.enum(["WEB", "MOBILE", "ANDROID"]).optional().default("WEB"),
  expectedVersion: z.number().int().min(1).optional(),
  forceOverwrite: z.boolean().optional().default(false),
  payload: z.record(z.any()),
});

const SENSITIVE_PAYMENT_KEYS = [
  "stripeSecretKey",
  "paypalClientSecret",
  "paystackSecretKey",
  "ghubaApiKey",
  "mpesaConsumerSecret",
] as const;

/**
 * Strips plaintext payment gateway secrets from draft JSON so sensitive
 * credentials are never persisted unencrypted in StoreDraft.
 */
export function sanitizeDraftPayload(
  payload: Record<string, any>,
): Record<string, any> {
  if (!payload || typeof payload !== "object") return {};
  const clone: Record<string, any> = { ...payload };
  if (clone.paymentSettings && typeof clone.paymentSettings === "object") {
    const cleanPs = { ...clone.paymentSettings };
    for (const key of SENSITIVE_PAYMENT_KEYS) {
      if (key in cleanPs) {
        delete cleanPs[key];
      }
    }
    clone.paymentSettings = cleanPs;
  }
  return clone;
}

async function resolveActor(context: any) {
  if (context?.user?.id) return context.user;
  const session = await getAuthSession();
  return session?.user || null;
}

function getStoreDraftDelegate() {
  return (prisma as any).storeDraft ?? null;
}

// =======================
// GET: Fetch latest server-saved draft for the authenticated user
// =======================
async function getStoreDraft(req: Request, context: any) {
  const actor = await resolveActor(context);
  if (!actor?.id) {
    return formatResponse(false, null, "Unauthorized", 401);
  }

  const { searchParams } = new URL(req.url);
  const companyId = searchParams.get("companyId");
  const all = searchParams.get("all") === "true";

  if (companyId && !isValidObjectId(companyId)) {
    return formatResponse(false, null, "Invalid companyId format", 400);
  }

  const where: any = {
    userId: actor.id,
    companyId: companyId || null,
  };

  const storeDraft = getStoreDraftDelegate();
  if (!storeDraft) {
    return formatResponse(true, all ? [] : null, "Store drafts unavailable until prisma generate is run");
  }

  if (all) {
    const drafts = await storeDraft.findMany({
      where: { userId: actor.id },
      orderBy: { updatedAt: "desc" },
      take: 10,
    });
    return formatResponse(true, drafts, "Store drafts retrieved");
  }

  const draft = await storeDraft.findFirst({
    where,
    orderBy: { updatedAt: "desc" },
  });

  return formatResponse(
    true,
    draft,
    draft ? "Store draft retrieved" : "No active draft found",
  );
}

// =======================
// PUT: Create or update server-side draft with optimistic concurrency
// =======================
async function saveStoreDraft(req: Request, context: any) {
  const actor = await resolveActor(context);
  if (!actor?.id) {
    return formatResponse(false, null, "Unauthorized", 401);
  }

  let body: any;
  try {
    body = await req.json();
  } catch {
    return formatResponse(false, null, "Invalid JSON payload", 400);
  }

  const parsed = saveDraftSchema.safeParse(body);
  if (!parsed.success) {
    return formatResponse(
      false,
      parsed.error.errors,
      "Invalid draft payload",
      400,
    );
  }

  const {
    id,
    companyId,
    setupMode,
    currentStep,
    completedSteps,
    deviceOrigin,
    expectedVersion,
    forceOverwrite,
    payload,
  } = parsed.data;

  if (id && !isValidObjectId(id)) {
    return formatResponse(false, null, "Invalid draft ID format", 400);
  }
  if (companyId && !isValidObjectId(companyId)) {
    return formatResponse(false, null, "Invalid companyId format", 400);
  }

  const sanitizedPayload = sanitizeDraftPayload(payload);
  const serializedSize = Buffer.byteLength(
    JSON.stringify(sanitizedPayload),
    "utf8",
  );
  if (serializedSize > MAX_DRAFT_PAYLOAD_BYTES) {
    return formatResponse(
      false,
      null,
      "Draft payload exceeds maximum allowed size (512 KB).",
      413,
    );
  }

  const storeDraft = getStoreDraftDelegate();
  if (!storeDraft) {
    return formatResponse(
      false,
      null,
      "Store draft persistence is pending Prisma client regeneration.",
      503,
    );
  }

  // Locate existing draft belonging strictly to this user
  const existing = id
    ? await storeDraft.findFirst({
        where: { id, userId: actor.id },
      })
    : await storeDraft.findFirst({
        where: { userId: actor.id, companyId: companyId || null },
        orderBy: { updatedAt: "desc" },
      });

  // Optimistic concurrency check across devices/tabs
  if (
    existing &&
    typeof expectedVersion === "number" &&
    !forceOverwrite &&
    existing.version > expectedVersion
  ) {
    return formatResponse(
      false,
      {
        code: "STALE_DRAFT_VERSION",
        serverVersion: existing.version,
        clientVersion: expectedVersion,
        serverDraft: existing,
      },
      "This draft was updated more recently on another device or tab.",
      409,
    );
  }

  const now = new Date();
  const draftMeta = {
    name:
      typeof sanitizedPayload.name === "string"
        ? sanitizedPayload.name.slice(0, 150)
        : null,
    slug:
      typeof sanitizedPayload.slug === "string"
        ? sanitizedPayload.slug.slice(0, 120)
        : null,
    category:
      typeof sanitizedPayload.category === "string"
        ? sanitizedPayload.category.slice(0, 100)
        : null,
    variant:
      typeof sanitizedPayload.variant === "string"
        ? sanitizedPayload.variant.slice(0, 100)
        : null,
    setupMode,
    currentStep,
    completedSteps,
    payload: sanitizedPayload as any,
    deviceOrigin,
    lastSavedAt: now,
  };

  if (existing) {
    const updated = await storeDraft.update({
      where: { id: existing.id },
      data: {
        ...draftMeta,
        version: existing.version + 1,
      },
    });
    return formatResponse(true, updated, "Draft saved", 200);
  }

  const created = await storeDraft.create({
    data: {
      userId: actor.id,
      companyId: companyId || null,
      ...draftMeta,
      version: 1,
    },
  });

  return formatResponse(true, created, "Draft created", 201);
}

// =======================
// DELETE: Discard authenticated user's draft
// =======================
async function deleteStoreDraft(req: Request, context: any) {
  const actor = await resolveActor(context);
  if (!actor?.id) {
    return formatResponse(false, null, "Unauthorized", 401);
  }

  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");
  const companyId = searchParams.get("companyId");

  const storeDraft = getStoreDraftDelegate();
  if (!storeDraft) {
    return formatResponse(true, null, "Draft deleted", 200);
  }

  if (id) {
    if (!isValidObjectId(id)) {
      return formatResponse(false, null, "Invalid draft ID format", 400);
    }
    await storeDraft.deleteMany({
      where: { id, userId: actor.id },
    });
  } else {
    if (companyId && !isValidObjectId(companyId)) {
      return formatResponse(false, null, "Invalid companyId format", 400);
    }
    await storeDraft.deleteMany({
      where: { userId: actor.id, companyId: companyId || null },
    });
  }

  return formatResponse(true, null, "Draft deleted", 200);
}

export const GET = withApiHandler(getStoreDraft);
export const PUT = withApiHandler(saveStoreDraft);
export const DELETE = withApiHandler(deleteStoreDraft);
