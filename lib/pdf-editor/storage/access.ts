import { getAuthSession, authOptions } from "@/lib/auth";
import { getServerSession } from "next-auth";
import prisma from "@/server/db/prismadb";
import type { PDFProjectRecord } from "./project-storage";

export interface PDFSessionIdentity {
  userId: string;
  companyId: string;
  companySlug?: string;
  isSuperAdmin?: boolean;
}

export function isAllowedCompanySlug(
  companySlug: string | undefined,
  allowedCompanySlugs: string[] | undefined
): boolean {
  if (!allowedCompanySlugs || allowedCompanySlugs.length === 0) return false;
  if (!companySlug) return false;
  const normalized = companySlug.toLowerCase().trim();
  return allowedCompanySlugs.some((allowed) => {
    const target = allowed.toLowerCase().trim();
    return normalized === target || normalized.startsWith(`${target}-`);
  });
}

export async function getPDFSessionIdentity(
  requestedCompanyId?: string | null
): Promise<PDFSessionIdentity | null> {
  let session: any = null;
  try {
    session = await getAuthSession();
  } catch {
    try {
      session = await getServerSession(authOptions as any);
    } catch { }
  }

  let user = session?.user as { id?: string; email?: string; companyId?: string; role?: string } | undefined;

  if (!user?.id && user?.email) {
    try {
      const u = await prisma.user.findUnique({
        where: { email: user.email.toLowerCase().trim() },
        select: { id: true, companyId: true, role: true },
      });
      if (u) {
        user = { ...user, id: u.id, companyId: u.companyId || user.companyId, role: u.role || user.role };
      }
    } catch { }
  }

  // Strictly restrict cross-tenant PDF Super Admin authority to SUPER_ADMIN only.
  // Ordinary store ADMINs remain strictly isolated to their own companyId.
  const isSuperAdmin = user?.role === "SUPER_ADMIN";

  if (user?.id) {
    let resolvedCompanyId: string | undefined;

    if (requestedCompanyId) {
      if (isSuperAdmin || requestedCompanyId === user.companyId) {
        resolvedCompanyId = requestedCompanyId;
      } else {
        // Regular users may only act inside a company they own or belong to.
        try {
          const member = await prisma.company.findFirst({
            where: { id: requestedCompanyId, userId: user.id },
            select: { id: true },
          });
          if (member?.id) resolvedCompanyId = member.id;
        } catch { }
      }
    }

    if (!resolvedCompanyId) resolvedCompanyId = user.companyId || undefined;

    if (!resolvedCompanyId) {
      try {
        const owned = await prisma.company.findFirst({
          where: { userId: user.id },
          select: { id: true },
        });
        if (owned?.id) resolvedCompanyId = owned.id;
      } catch { }
    }

    let resolvedSlug: string | undefined;
    const finalCompanyId = resolvedCompanyId || "store_default";
    if (finalCompanyId !== "store_default") {
      try {
        const comp = await prisma.company.findUnique({
          where: { id: finalCompanyId },
          select: { slug: true },
        });
        if (comp?.slug) resolvedSlug = comp.slug.toLowerCase();
      } catch { }
    }

    return {
      userId: user.id,
      companyId: finalCompanyId,
      companySlug: resolvedSlug,
      isSuperAdmin: Boolean(isSuperAdmin),
    };
  }

  // Development / local fallback only. A client-supplied companyId is never
  // accepted as proof of identity outside development.
  if (process.env.NODE_ENV === "development") {
    return {
      userId: "dev_user",
      companyId: requestedCompanyId || "store_default",
      isSuperAdmin: true,
    };
  }

  return null;
}

export function ownsPDFProject(
  first: PDFProjectRecord | PDFSessionIdentity,
  second: PDFProjectRecord | PDFSessionIdentity
): boolean {
  const project = ("originalPdfKey" in first ? first : second) as PDFProjectRecord;
  const identity = ("originalPdfKey" in first ? second : first) as PDFSessionIdentity;
  if (identity.isSuperAdmin) return true;
  if (project.allowedCompanySlugs && project.allowedCompanySlugs.length > 0) {
    return isAllowedCompanySlug(identity.companySlug, project.allowedCompanySlugs);
  }
  if (project.isSuperAdminOnly) return false;
  return project.companyId === identity.companyId && project.userId === identity.userId;
}
