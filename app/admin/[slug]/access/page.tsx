import React from "react";
import { notFound, redirect } from "next/navigation";
import { getAuthSession } from "@/lib/auth";
import { findCompanyCached } from "@/lib/company-fetcher";
import { requireAdminPage } from "@/lib/rbac/adminPageGuard";
import prisma from "@/server/db/prismadb";
import AccessControlClient from "./AccessControlClient";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ slug: string }>;
}

export default async function AccessControlAdminPage({ params }: PageProps) {
  const { slug } = await params;
  const session = await getAuthSession();
  const user = session?.user as any;

  if (!user?.id) {
    redirect(
      "https://auth.salesmanpro.store/signin?callbackUrl=" +
        encodeURIComponent(`https://salesmanpro.store/admin/${slug}/access`),
    );
  }

  const identifier = slug || user.id;
  const company = await findCompanyCached(identifier, "page");

  if (!company) {
    notFound();
  }
  await requireAdminPage(company, "access");

  const companyId = company.id;

  // Fetch initial points, policies, events, and enrolled subjects concurrently
  const [rawPoints, rawPolicies, rawEvents, rawSubjects] = await Promise.all([
    prisma.accessPoint.findMany({
      where: { companyId },
      include: {
        devices: {
          include: { accessDevice: true },
        },
      },
      orderBy: { createdAt: "desc" },
    }),
    prisma.accessPolicy.findMany({
      where: { companyId },
      include: {
        grants: {
          include: {
            subject: { select: { id: true, displayName: true, subjectType: true } },
            accessPoint: { select: { id: true, name: true, pointType: true } },
          },
        },
      },
      orderBy: { createdAt: "desc" },
    }),
    prisma.accessEvent.findMany({
      where: { companyId },
      include: {
        subject: { select: { id: true, displayName: true, subjectType: true, photoUrl: true } },
        accessPoint: { select: { id: true, name: true, pointType: true } },
        accessDevice: { select: { id: true, name: true, serialNumber: true } },
      },
      orderBy: { timestamp: "desc" },
      take: 50,
    }),
    prisma.accessSubject.findMany({
      where: { companyId, isActive: true },
      select: { id: true, displayName: true, subjectType: true, externalId: true },
      take: 100,
    }),
  ]);

  // Normalize dates for serialization
  const initialPoints = rawPoints.map((pt) => ({
    id: pt.id,
    name: pt.name,
    code: pt.code,
    pointType: pt.pointType,
    locationName: pt.locationName,
    isLockedDown: pt.isLockedDown,
    antiPassback: pt.antiPassback,
    devices: pt.devices.map((d) => ({
      id: d.id,
      direction: d.direction,
      accessDevice: {
        id: d.accessDevice.id,
        name: d.accessDevice.name,
        serialNumber: d.accessDevice.serialNumber,
        isOnline: d.accessDevice.isOnline,
        protocol: d.accessDevice.protocol,
        lastHeartbeatAt: d.accessDevice.lastHeartbeatAt
          ? d.accessDevice.lastHeartbeatAt.toISOString()
          : null,
      },
    })),
  }));

  const initialPolicies = rawPolicies.map((pol) => ({
    id: pol.id,
    name: pol.name,
    description: pol.description,
    scheduleJson: pol.scheduleJson,
    allowHolidays: pol.allowHolidays,
    grants: pol.grants,
  }));

  const initialEvents = rawEvents.map((ev) => ({
    id: ev.id,
    timestamp: ev.timestamp.toISOString(),
    direction: ev.direction,
    authMethod: ev.authMethod,
    decision: ev.decision,
    rejectionReason: ev.rejectionReason,
    rawIdentifier: ev.rawIdentifier,
    subject: ev.subject,
    accessPoint: ev.accessPoint,
    accessDevice: ev.accessDevice,
  }));

  return (
    <AccessControlClient
      slug={slug}
      companyId={companyId}
      companyName={company.name || "Company"}
      initialPoints={initialPoints}
      initialPolicies={initialPolicies}
      initialEvents={initialEvents}
      enrolledSubjects={rawSubjects}
    />
  );
}

