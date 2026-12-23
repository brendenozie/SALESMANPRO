import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
// app/api/admin/patients/route.ts
import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { HEALTHCARE_STAFF_ROLES, resolveScopedCompanyId } from "@/lib/healthcare/auth";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
// Helper function to format patient data
  function formatPatientData(patient: any, lastVisitMap?: Map<string, string>) {
    const user = patient.user;
    const lastVisitDate = user?.id && lastVisitMap ? lastVisitMap.get(user.id) || null : null;

    return {
      id: patient.id,
      userId: user?.id || null,
      name: user?.name || "N/A",
      email: user?.email || "N/A",
      phone: user?.phone || "",
      profilePicture:
        user?.profilePicture ||
        `https://placehold.co/100x100/A7F3D0/0D9488?text=${user?.name ? user.name.charAt(0) : "?"
        }${user?.name ? user.name.charAt(1) : ""}`,
      dob: user?.dateOfBirth
        ? new Date(user.dateOfBirth).toISOString().split("T")[0]
        : "N/A",
      gender: user?.gender || "Other",
      lastVisit: lastVisitDate || "N/A",
      createdAt: patient.createdAt
        ? new Date(patient.createdAt).toLocaleDateString()
        : "N/A",
    };
  }

  // GET /api/admin/patients
    export const GET = withApiHandler(
      async (request: Request, context) => {
        const { searchParams } = new URL(request.url);
        const scoped = resolveScopedCompanyId(context.companyId, searchParams.get("companyId"));
        if (scoped.error) return scoped.error;
        const companyId = scoped.companyId;
        const searchTerm = searchParams.get("searchTerm") || "";

        const cacheKey = buildTenantCacheKey(companyId, "patients", { searchTerm });

        try {
          const cached = await cacheGet(cacheKey);
          if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
        } catch (e) { }

                let patients = await prisma.patient.findMany({
                  take: 500,
                  where: { user: { companyId } },
                  include: {
                    user: {
                      select: {
                        id: true,
                        name: true,
                        email: true,
                        phone: true,
                        profilePicture: true,
                        dateOfBirth: true,
                        gender: true,
                      },
                    },
                  },
        orderBy: { createdAt: "desc" },
      });

    if (searchTerm) {
      const lower = searchTerm.toLowerCase();
      patients = patients.filter(
        (p) =>
          p.user?.name?.toLowerCase().includes(lower) ||
          p.user?.email?.toLowerCase().includes(lower) ||
          p.user?.phone?.toLowerCase().includes(lower) ||
          p.user?.dateOfBirth?.toISOString().toLowerCase().includes(lower),
      );
    }

    const userIds = patients.map((p) => p.user?.id).filter(Boolean) as string[];
    const lastVisitMap = new Map<string, string>();
    if (userIds.length > 0) {
      const recentAppointments = await prisma.appointment.findMany({
        where: { userId: { in: userIds }, companyId },
        orderBy: { date: "desc" },
        select: { userId: true, date: true },
      });
      for (const appt of recentAppointments) {
        if (appt.userId && appt.date && !lastVisitMap.has(appt.userId)) {
          lastVisitMap.set(appt.userId, new Date(appt.date).toLocaleDateString());
        }
      }
    }

    const enriched = patients.map((p) => formatPatientData(p, lastVisitMap));

    try {
      await cacheSet(cacheKey, enriched, 60);
    } catch (e) { }

  return formatResponse(true, enriched, null, 200);
},
{ requiredPermissions: ["healthcare.view", "healthcare.manage"] },
);

// POST /api/admin/patients
  export const POST = withApiHandler(
    async (request: Request, context) => {
      const parsed_body = await parseJsonBody(request, portalPayloadSchema);
      if (!parsed_body.success) return parsed_body.response;
      const body = parsed_body.data as any;
      const {
        name,
        email,
        phone,
        dob,
        gender,
        profilePicture,
        companyId: bodyCompanyId,
        address,
        contactInfo,
      } = body;

      const scoped = resolveScopedCompanyId(context.companyId, bodyCompanyId);
      if (scoped.error) return scoped.error;
      const companyId = scoped.companyId;

        if (!email || !name) {
          return formatResponse(false, null, "name and email are required", 400);
        }

        try {
          const user = await prisma.user.create({
            data: {
              name,
              email,
              phone,
              profilePicture,
              role: "PATIENT",
              dateOfBirth: dob ? new Date(dob) : null,
              gender: gender || null,
              companyId,
            },
          });

            const patient = await prisma.patient.create({
              data: {
                userId: user.id,
                address: address || null,
                contactInfo: contactInfo || null,
              },
              include: { user: true },
            });

            const newPatient = formatPatientData(patient);

            try {
              await cacheDel(`tenant:${companyId}:patients:*`);
              await cacheDel(`admin:patients:*`);
            } catch (e) { }

            return formatResponse(true, newPatient, null, 201);
          } catch (err: any) {
            if (err.code === "P2002" && err.meta?.target?.includes("email")) {
              return formatResponse(false, null, "Email already exists", 409);
            }
            console.error("[GET /api/admin/patients] Error:", err);
    return formatResponse(false, null, "Failed to fetch patients", 500);
          }
},
  { requiredPermissions: ["healthcare.manage", "customers.create"] },
);
