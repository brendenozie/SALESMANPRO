import React from "react";
import FeesClient from "./FeesClient";
import { getAuthSession } from "@/lib/auth";
import { findCompanyCached } from "@/lib/company-fetcher";
import { requireAdminPage } from "@/lib/rbac/adminPageGuard";
import prisma from "@/server/db/prismadb";

export default async function FeesPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const session = await getAuthSession();

  // Safely resolve identifier
  const identifier = slug || session?.user?.id || "";

  // Retrieve company data
  const company = await findCompanyCached(identifier, "page");

  if (!company) {
    return <div>Company not found</div>;
  }
  await requireAdminPage(company, "fee");

  const companyId = company.id;

  const [initialFeeRecords, initialStudents, initialFeeItems, allAcademicLevels, allClassrooms] = 
    await Promise.all([
      prisma.studentFeeRecord.findMany({
        where: { student: { companyId } },
        include: {
          student: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
              admissionNumber: true,
              currentClass: true,
              academicLevel: true,
              phone: true,
              contactEmail: true,
              contactPhone: true,
              user: {
                select: {
                  name: true,
                  email: true,
                },
              },
            },
          },
        },
      }),
      prisma.student.findMany({
        where: { companyId },
        select: {
          id: true,
          firstName: true,
          lastName: true,
          admissionNumber: true,
          currentClass: true,
          academicLevel: true,
          phone: true,
          user: {
            select: {
              name: true,
              email: true,
            },
          },
        },
        orderBy: { firstName: "asc" },
      }),
      prisma.feeItem.findMany({
        where: { companyId },
        orderBy: { name: "asc" },
      }),
      prisma.academicLevel.findMany({
        where: { companyId },
        orderBy: { sortOrder: "asc" },
      }),
      prisma.classroom.findMany({
        where: { companyId },
        orderBy: { name: "asc" },
      }),
    ]);

  return (
    <FeesClient
      initialFeeRecordsData={JSON.parse(JSON.stringify(initialFeeRecords))}
      initialStudentsData={JSON.parse(JSON.stringify(initialStudents))}
      initialFeeItemsData={JSON.parse(JSON.stringify(initialFeeItems))}
      allAcademicLevels={JSON.parse(JSON.stringify(allAcademicLevels))}
      allClassrooms={JSON.parse(JSON.stringify(allClassrooms))}
      schoolId={companyId}
      schoolSlug={slug}
    />
  );
}
