import React from "react";
import { redirect } from "next/navigation";
import prisma from "@/server/db/prismadb";
import { getAuthSession } from "@/lib/auth";
import { findCompanyCached } from "@/lib/company-fetcher";
import { requireAdminPage } from "@/lib/rbac/adminPageGuard";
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
  await requireAdminPage(company, "certificates");

  const userRole = (session.user as any)?.role?.toUpperCase() || "STUDENT";
  const isAdminOrInstructor = [
    "SUPER_ADMIN",
    "ADMIN",
    "EDUCATOR",
    "TEACHER",
    "TUTOR",
    "LECTURER",
  ].includes(userRole);

  const [certificates, courses] = await Promise.all([
    prisma.courseCertificate.findMany({
      where: {
        companyId: company.id,
        AND: isUnset("revokedAt"),
        ...(isAdminOrInstructor ? {} : { userId: session.user.id }),
      },
      orderBy: { issuedAt: "desc" },
    }),
    isAdminOrInstructor
      ? prisma.course.findMany({
          where: { companyId: company.id },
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
