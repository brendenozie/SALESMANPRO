import { requireAdminPage } from "@/lib/rbac/adminPageGuard";
import React from "react";
import AdminActivitiesClient, { ActivityTypeItem, ActivityItem } from "./AdminActivitiesClient";
import { getAuthSession } from "@/lib/auth";
import { findCompanyCached } from "@/lib/company-fetcher";
import { serverFetchJson } from "@/lib/api/serverFetch";
import prisma from "@/server/db/prismadb";
import { ensureDefaultActivityTypesAndActivities } from "@/lib/school/defaultActivitiesSeed";

interface PageProps {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ type?: string }>;
}

export default async function AdminActivitiesPage({ params, searchParams }: PageProps) {
  const { slug } = await params;
  const { type: initialType } = await searchParams;

  const session = await getAuthSession();
  const identifier = slug || session?.user?.id || "";
  let company = await findCompanyCached(identifier, "page");

  if (!company && session?.user?.id) {
    const userCompany = await prisma.company.findFirst({
      where: {
        OR: [
          { userId: session.user.id },
          { id: (session.user as any).companyId || undefined },
        ],
      },
    });
    if (userCompany) {
      company = userCompany as any;
    }
  }

  if (!company) {
    return (
      <div className="min-h-screen flex items-center justify-center p-8 bg-slate-950 text-white">
        <div className="max-w-md w-full bg-slate-900 border border-slate-800 rounded-3xl p-8 text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-rose-500/10 text-rose-400 flex items-center justify-center mx-auto text-2xl font-bold">
            ⚠️
          </div>
          <h2 className="text-xl font-bold text-white">School Not Found</h2>
          <p className="text-xs text-slate-400">
            The educational institution at &apos;{slug}&apos; could not be located.
          </p>
        </div>
      </div>
    );
  }

  await requireAdminPage(company, "activities");
  const companyId = company.id;
  let initialActivities: ActivityItem[] = [];
  let initialTypes: ActivityTypeItem[] = [];

  try {
    const typeParam = initialType && initialType !== "ALL" ? `&type=${encodeURIComponent(initialType)}` : "";
    const [typesRes, activitiesRes] = await Promise.all([
      serverFetchJson<ActivityTypeItem[]>(`/api/admin/activity-types?companyId=${encodeURIComponent(companyId)}`),
      serverFetchJson<{ activities: ActivityItem[] } | ActivityItem[]>(
        `/api/admin/activities?companyId=${encodeURIComponent(companyId)}${typeParam}&limit=500`
      ),
    ]);

    if (typesRes.success && Array.isArray(typesRes.data)) {
      initialTypes = typesRes.data;
    }

    if (activitiesRes.success && activitiesRes.data) {
      if (Array.isArray(activitiesRes.data)) {
        initialActivities = activitiesRes.data;
      } else if (Array.isArray((activitiesRes.data as any).activities)) {
        initialActivities = (activitiesRes.data as any).activities;
      }
    }
  } catch (err: any) {
    console.error("[AdminActivitiesPage] Error fetching activities via API:", err);
  }

  // Guaranteed fallback: If empty, auto-seed defaults and fetch directly from database
  if (initialActivities.length === 0 || initialTypes.length === 0) {
    await ensureDefaultActivityTypesAndActivities(companyId);

    const [dbTypes, dbActivities] = await Promise.all([
      prisma.activityType.findMany({
        where: { companyId },
        orderBy: { sortOrder: "asc" },
        include: { _count: { select: { activities: true } } },
      }),
      prisma.activity.findMany({
        where: { companyId },
        include: {
          activityType: { select: { id: true, name: true, slug: true, icon: true, color: true } },
          _count: { select: { assignments: true } },
        },
        orderBy: { createdAt: "desc" },
      }),
    ]);

    if (dbTypes.length > 0) initialTypes = dbTypes as any;
    if (dbActivities.length > 0) initialActivities = dbActivities as any;
  }

  // Fetch school classrooms and students for the assignment orchestrator
  const [classrooms, students] = await Promise.all([
    prisma.classroom.findMany({
      where: { companyId },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
    prisma.student.findMany({
      where: { companyId },
      select: { id: true, firstName: true, lastName: true, admissionNumber: true },
      orderBy: { firstName: "asc" },
      take: 100,
    }),
  ]);

  return (
    <AdminActivitiesClient
      initialActivities={initialActivities}
      activityTypes={initialTypes}
      classrooms={classrooms}
      students={students}
      companyId={companyId}
      schoolSlug={slug}
      initialTypeFilter={initialType || "ALL"}
    />
  );
}
