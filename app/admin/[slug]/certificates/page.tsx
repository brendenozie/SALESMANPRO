import React from "react";
import { redirect } from "next/navigation";
import prisma from "@/server/db/prismadb";
import { getAuthSession } from "@/lib/auth";
import { findCompanyCached } from "@/lib/company-fetcher";
import { requireAdminPage } from "@/lib/rbac/adminPageGuard";
import { hasAnyPermission } from "@/lib/rbac";
import { courseScope, LMS_VIEW } from "@/lib/lms/access";
import CertificatesClient from "./CertificatesClient";
import { isUnset } from "@/lib/isUnset";

interface PageProps {
  params: Promise<{ slug: string }>;
}

export default async function CertificatesPage({ params }: PageProps) {
  const { slug } = await params;
  const session = await getAuthSession();
  if (!session?.user?.id) {
    redirect("/signin");
  }

  const company = await findCompanyCached(slug, "page");
  if (!company) {
    return <div className="p-8 text-slate-500">Academy not found.</div>;
  }
  const auth = await requireAdminPage(company, "certificates");

  const isAdminOrInstructor = auth.isSuperAdmin || auth.isCompanyOwner || (!auth.isCustomer && hasAnyPermission(auth, LMS_VIEW));
  const mine = Object.keys(await courseScope(auth, company.id)).length
    ? { courseId: { in: (await prisma.course.findMany({ where: { AND: [{ companyId: company.id }, await courseScope(auth, company.id)] }, select: { id: true } })).map((c) => c.id) } }
    : {};

  const [certificates, courses] = await Promise.all([
    prisma.courseCertificate.findMany({
      where: {
        companyId: company.id,
        AND: isUnset("revokedAt"),
        ...(isAdminOrInstructor ? mine : { userId: session.user.id }),
      },
      orderBy: { issuedAt: "desc" },
    }),
    isAdminOrInstructor
      ? prisma.course.findMany({
          where: { AND: [{ companyId: company.id }, await courseScope(auth, company.id)] },
          select: { id: true, title: true },
          orderBy: { title: "asc" },
        })
      : Promise.resolve([]),
  ]);

  return (
    <CertificatesClient
      slug={slug}
      companyId={company.id}
      companyName={company.name}
      isAdminOrInstructor={isAdminOrInstructor}
      courses={courses}
      certificates={certificates.map((c) => ({
        id: c.id,
        certificateNo: c.certificateNo,
        courseId: c.courseId,
        courseTitle: c.courseTitle,
        recipientName: c.recipientName,
        issuedAt: c.issuedAt.toISOString(),
      }))}
    />
  );
}
