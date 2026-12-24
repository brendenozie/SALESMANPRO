import { requireAdminPage } from "@/lib/rbac/adminPageGuard";
import React from "react";
import { findCompanyCached } from "@/lib/company-fetcher";
import prisma from "@/server/db/prismadb";
import { getAuthSession } from "@/lib/auth";
import {
  adaptLegacyActivityToUniversal,
  buildMasteringFractionsActivity,
  LearningActivityDefinition,
} from "@/lib/learning-engine/activityEngine";
import UniversalActivityPlayerClient from "./UniversalActivityPlayerClient";

interface PageProps {
  params: Promise<{ slug: string; activityId: string }>;
}

function isValidObjectId(id?: string | null): boolean {
  return typeof id === "string" && /^[0-9a-fA-F]{24}$/.test(id);
}

export default async function UniversalActivityPlayerPage({ params }: PageProps) {
  const { slug, activityId } = await params;
  const company = await findCompanyCached(slug, "page");
  const session = await getAuthSession();

  if (!company) {
    return (
      <div className="min-h-screen flex items-center justify-center p-8 bg-slate-950 text-white">
        <div className="max-w-md w-full bg-slate-900 border border-slate-800 rounded-3xl p-8 text-center space-y-3">
          <h2 className="text-xl font-bold">School Not Found</h2>
          <p className="text-xs text-slate-400">
            Could not locate the institution &apos;{slug}&apos;.
          </p>
        </div>
      </div>
    );
  }

  await requireAdminPage(company, "play/activity/[activityId]");

  let activityDef: LearningActivityDefinition | null = null;
  let isPersistedRecord = false;

  if (isValidObjectId(activityId)) {
    const dbAct = await prisma.activity.findFirst({
      where: { id: activityId, companyId: company.id },
      include: { activityType: { select: { slug: true, name: true } } },
    });
    if (dbAct) {
      activityDef = adaptLegacyActivityToUniversal(dbAct);
      isPersistedRecord = true;
    }
  } else {
    // Try slug match inside company activities
    const candidates = await prisma.activity.findMany({
      where: { companyId: company.id },
      include: { activityType: { select: { slug: true, name: true } } },
      take: 200,
    });
    const matched = candidates.find(
      (a) =>
        (a.content as any)?.slug === activityId ||
        a.title.toLowerCase().replace(/[^a-z0-9]+/g, "-") === activityId.toLowerCase()
    );
    if (matched) {
      activityDef = adaptLegacyActivityToUniversal(matched);
      isPersistedRecord = true;
    }
  }

  // Canonical Mastering Fractions fallback for direct slug testing
  if (!activityDef && activityId.toLowerCase().includes("fraction")) {
    activityDef = buildMasteringFractionsActivity(activityId);
  }

  if (!activityDef) {
    return (
      <div className="min-h-screen flex items-center justify-center p-8 bg-slate-50 dark:bg-slate-950">
        <div className="max-w-md w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-8 text-center space-y-3">
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">
            Activity Not Found
          </h2>
          <p className="text-xs text-slate-500">
            This learning activity could not be found or has been archived.
          </p>
        </div>
      </div>
    );
  }

  // Load any saved pause/resume draft for the current user
  let initialDraftResponse: any = undefined;
  if (session?.user?.id) {
    const draft = await prisma.aIAgentMemory.findFirst({
      where: {
        companyId: company.id,
        scope: "CONVERSATION",
        key: `learning_draft:${session.user.id}:${activityDef.id}`,
      },
      select: { metadata: true },
    });
    if ((draft?.metadata as any)?.draftResponse) {
      initialDraftResponse = (draft?.metadata as any).draftResponse;
    }
  }

  return (
    <UniversalActivityPlayerClient
      slug={slug}
      companyId={company.id}
      schoolName={company.name || "School"}
      activity={activityDef}
      initialDraftResponse={initialDraftResponse}
      isPersistedRecord={isPersistedRecord}
    />
  );
}
