import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import {
  MEDIA_MODE_PRESETS,
  MediaBusinessMode,
  resolveMediaProfile,
} from "@/lib/media/mediaProfile";
import { invalidateBlogCaches } from "@/lib/blog/contentService";
import { clearMediaCaches } from "@/lib/media/adminService";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
export const GET = withApiHandler(async (_req: Request, context: any) => {
  const companyId = context.companyId;
  if (!companyId) {
    return formatResponse(false, null, "companyId is required", 400);
  }

  const company = await prisma.company.findUnique({
    where: { id: companyId },
    select: { id: true, themeSettings: true },
  });

  if (!company) {
    return formatResponse(false, null, "Company not found", 404);
  }

  const profile = resolveMediaProfile(company.themeSettings);
  return formatResponse(true, profile, "Media profile fetched", 200);
}, { requireAuth: true, requireTenant: true, requiredPermissions: ["dashboard.view", "cms.view", "cms.publish"] });

export const PUT = withApiHandler(async (req: Request, context: any) => {
  const companyId = context.companyId;
  if (!companyId) {
    return formatResponse(false, null, "companyId is required", 400);
  }

  const parsed_body = await parseJsonBody(req, portalPayloadSchema);
  if (!parsed_body.success) return parsed_body.response;
  const body = parsed_body.data as any;
  const mode: MediaBusinessMode =
    body?.mode && body.mode in MEDIA_MODE_PRESETS
      ? body.mode
      : "HYBRID_STUDIO";

  const company = await prisma.company.findUnique({
    where: { id: companyId },
    select: { id: true, slug: true, themeSettings: true },
  });

  if (!company) {
    return formatResponse(false, null, "Company not found", 404);
  }

  const existingTheme =
    company.themeSettings && typeof company.themeSettings === "object"
      ? (company.themeSettings as Record<string, any>)
      : {};

  const presetModules = MEDIA_MODE_PRESETS[mode].modules;
  const incomingModules =
    body?.enabledModules && typeof body.enabledModules === "object"
      ? body.enabledModules
      : {};

  const nextProfile = {
    mode,
    enabledModules: {
      ...presetModules,
      ...incomingModules,
    },
  };

  await prisma.company.update({
    where: { id: companyId },
    data: {
      themeSettings: {
        ...existingTheme,
        mediaProfile: nextProfile,
      },
    },
  });

  // The website and the admin menu read the profile from the cached store record.
  await invalidateBlogCaches(companyId);
  await clearMediaCaches(companyId);

  return formatResponse(true, nextProfile, "Media business profile updated", 200);
}, { requireAuth: true, requireTenant: true, requiredPermissions: ["settings.store", "settings.company"] });
