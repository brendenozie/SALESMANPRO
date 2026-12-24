import React from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import prisma from "@/server/db/prismadb";
import { getAuthSession } from "@/lib/auth";
import { findCompanyCached } from "@/lib/company-fetcher";
import { requireAdminPage } from "@/lib/rbac/adminPageGuard";
import { resolveVerticalTaxonomy } from "@/lib/vertical-dashboard-resolver";
import EnrollmentsClient, { EnrollmentRow } from "./EnrollmentsClient";

interface PageProps {
  params: Promise<{ slug: string }>;
}

export default async function EnrollmentsPage({ params }: PageProps) {
  const { slug } = await params;
  const session = await getAuthSession();
  if (!session?.user?.id) {
    redirect(`/signin?callbackUrl=/admin/${slug}/enrollments`);
  }

  const company = await findCompanyCached(slug, "page");
  if (!company) {
    return <div className="p-8 text-slate-500">Academy not found.</div>;
  }
  await requireAdminPage(company, "enrollments");

  const userRole = (session.user as any)?.role?.toUpperCase() || "";
  const taxonomy = resolveVerticalTaxonomy(company, slug, userRole);
  if (taxonomy.educationModel === "SCHOOL" && userRole !== "SUPER_ADMIN") {
    return (
      <div className="p-8 max-w-xl mx-auto mt-10 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-4">
        <h1 className="text-xl font-bold text-slate-900 dark:text-white">
          Online Course Enrolments Not Enabled
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          This workspace is configured as a School Management (SMS) institution.
        </p>
        <Link
          href={`/admin/${slug}`}
          className="inline-block px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold"
        >
          Return to Dashboard
        </Link>
      </div>
    );
  }

  const [enrollments, courses] = await Promise.all([
    prisma.courseEnrollment.findMany({
      where: { course: { companyId: company.id } },
      orderBy: { enrolledAt: "desc" },
      take: 300,
      select: {
        id: true,
        courseId: true,
        userId: true,
        orderId: true,
        progress: true,
        lessonsCompleted: true,
        status: true,
        enrolledAt: true,
        course: { select: { id: true, title: true, code: true, price: true } },
        student: {
          select: {
            firstName: true,
            lastName: true,
            contactEmail: true,
            user: { select: { id: true, name: true, email: true } },
          },
        },
      },
    }),
    prisma.course.findMany({
      where: { companyId: company.id },
      select: { id: true, title: true, code: true, price: true },
      orderBy: { title: "asc" },
    }),
  ]);

  const orderIds = Array.from(new Set(enrollments.map((e) => e.orderId).filter(Boolean))) as string[];
  const userIds = Array.from(new Set(enrollments.map((e) => e.userId).filter(Boolean))) as string[];

  const [orders, users] = await Promise.all([
    orderIds.length > 0
      ? prisma.customerOrder.findMany({
          where: { companyId: company.id, id: { in: orderIds } },
          select: { id: true, paymentStatus: true, totalFinalPrice: true, totalPrice: true },
        })
      : Promise.resolve([]),
    userIds.length > 0
      ? prisma.user.findMany({
          where: { id: { in: userIds } },
          select: { id: true, name: true, email: true },
        })
      : Promise.resolve([]),
  ]);

  const orderById = new Map(orders.map((o) => [o.id, o]));
  const userById = new Map(users.map((u) => [u.id, u]));

  const initialRows: EnrollmentRow[] = enrollments.map((e) => {
    const linkedUser = e.userId ? userById.get(e.userId) : null;
    const learnerName =
      e.student?.user?.name ||
      `${e.student?.firstName || ""} ${e.student?.lastName || ""}`.trim() ||
      linkedUser?.name ||
      "Online Learner";
    const learnerEmail =
      e.student?.user?.email ||
      e.student?.contactEmail ||
      linkedUser?.email ||
      "";
    const order = e.orderId ? orderById.get(e.orderId) : null;

    return {
      id: e.id,
      courseId: e.courseId,
      courseTitle: e.course?.title || "Course",
      courseCode: e.course?.code || "",
      coursePrice: Number(e.course?.price || 0),
      userId: e.userId || e.student?.user?.id || null,
      learnerName,
      learnerEmail,
      progress: Number(e.progress || 0),
      lessonsCompleted: Number(e.lessonsCompleted || 0),
      status: e.status,
      enrolledAt: e.enrolledAt.toISOString(),
      orderId: e.orderId || null,
      paymentStatus: order?.paymentStatus || (Number(e.course?.price || 0) === 0 ? "FREE" : "MANUAL"),
      orderAmount: order ? Number(order.totalFinalPrice ?? order.totalPrice ?? 0) : 0,
    };
  });

  return (
    <EnrollmentsClient
      slug={slug}
      companyId={company.id}
      companyName={company.name || ""}
      currency={company.currency || "KES"}
      initialEnrollments={initialRows}
      courses={courses.map((c) => ({ id: c.id, title: c.title, code: c.code || "" }))}
    />
  );
}
