import React from "react";
import { redirect } from "next/navigation";
import prisma from "@/server/db/prismadb";
import { getAuthSession } from "@/lib/auth";
import { findCompanyCached } from "@/lib/company-fetcher";
import CertificatesClient from "./CertificatesClient";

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

  const userRole = (session.user as any)?.role?.toUpperCase() || "STUDENT";
  const isAdminOrInstructor = [
    "SUPER_ADMIN",
    "ADMIN",
    "EDUCATOR",
    "TEACHER",
    "TUTOR",
    "LECTURER",
  ].includes(userRole);

  const certificates = await prisma.courseCertificate.findMany({
    where: {
      companyId: company.id,
      revokedAt: null,
      ...(isAdminOrInstructor ? {} : { userId: session.user.id }),
    },
    orderBy: { issuedAt: "desc" },
  });

  return (
    <CertificatesClient
      slug={slug}
      companyName={company.name}
      isAdminOrInstructor={isAdminOrInstructor}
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
