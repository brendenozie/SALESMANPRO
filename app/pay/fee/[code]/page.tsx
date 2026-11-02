import React from "react";
import { Metadata } from "next";
import Link from "next/link";
import prisma from "@/server/db/prismadb";
import { SchoolFeeCheckoutClient } from "./SchoolFeeCheckoutClient";
import { HiExclamationTriangle } from "react-icons/hi2";

interface PageProps {
  params: Promise<{ code: string }> | { code: string };
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const resolvedParams = await Promise.resolve(params);
  const code = resolvedParams.code;

  const paymentLink = await prisma.schoolFeePaymentLink.findUnique({
    where: { code },
  });

  if (!paymentLink) {
    return {
      title: "School Fee Payment | SalesmanPro",
      description: "Direct fee payment checkout link.",
    };
  }

  const [student, company] = await Promise.all([
    prisma.student.findUnique({
      where: { id: paymentLink.studentId },
      select: { firstName: true, lastName: true },
    }),
    prisma.company.findUnique({
      where: { id: paymentLink.companyId },
      select: { name: true, logoUrl: true },
    }),
  ]);

  const studentName = student ? `${student.firstName} ${student.lastName}` : "Student";
  const schoolName = company?.name || "School";
  const title = `Pay School Fees - ${studentName} | ${schoolName}`;
  const description = `Direct M-Pesa & Card fee payment for ${studentName} at ${schoolName}. Term: ${paymentLink.term}, Year: ${paymentLink.academicYear}.`;

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      images: company?.logoUrl ? [{ url: company.logoUrl }] : [],
      type: "website",
    },
  };
}

export default async function SchoolFeePayPage({ params }: PageProps) {
  const resolvedParams = await Promise.resolve(params);
  const code = resolvedParams.code;

  if (!code) {
    return <ErrorScreen message="Payment link code is missing." />;
  }

  const paymentLink = await prisma.schoolFeePaymentLink.findUnique({
    where: { code },
  });

  if (!paymentLink) {
    return (
      <ErrorScreen
        message="This school fee payment link does not exist or has been revoked by administration."
      />
    );
  }

  if (paymentLink.status === "REVOKED") {
    return (
      <ErrorScreen
        message="This payment link has been deactivated. Please contact the school accounts office for an updated link."
      />
    );
  }

  if (paymentLink.expiresAt && new Date() > new Date(paymentLink.expiresAt)) {
    return (
      <ErrorScreen
        message="This payment link has expired. Please contact the school for a refreshed link."
      />
    );
  }

  // Increment visit count asynchronously
  prisma.schoolFeePaymentLink
    .update({
      where: { id: paymentLink.id },
      data: { visitCount: { increment: 1 } },
    })
    .catch(() => {});

  // Fetch related records
  const [feeRecord, student, company, paymentSettings] = await Promise.all([
    prisma.studentFeeRecord.findUnique({
      where: { id: paymentLink.studentFeeRecordId },
    }),
    prisma.student.findUnique({
      where: { id: paymentLink.studentId },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        admissionNumber: true,
        currentClass: true,
        academicLevel: true,
      },
    }),
    prisma.company.findUnique({
      where: { id: paymentLink.companyId },
      select: {
        id: true,
        name: true,
        logoUrl: true,
        contactEmail: true,
        contactPhone: true,
        address: true,
        currency: true,
      },
    }),
    prisma.paymentSettings.findFirst({
      where: { company: { id: paymentLink.companyId } },
      select: {
        isMpesaEnabled: true,
        isPaystackEnabled: true,
        isStripeEnabled: true,
        mpesaShortcode: true,
      },
    }),
  ]);

  if (!feeRecord || !student || !company) {
    return (
      <ErrorScreen
        message="The student or school fee record associated with this link could not be loaded."
      />
    );
  }

  const appliedItems = (feeRecord.appliedFeeItems as any[]) || [];
  const totalDue = appliedItems.reduce(
    (sum, item) => sum + (Number(item.amount) || 0),
    0,
  );
  const amountPaid = feeRecord.amountPaid || 0;
  const balance = Math.max(0, totalDue - amountPaid);

  const paybillNumber =
    paymentSettings?.mpesaShortcode ||
    process.env.MPESA_SHORTCODE ||
    "882910";
  const accountReference =
    student.admissionNumber ||
    `ADM-${student.id.slice(-6).toUpperCase()}`;

  const studentFullName = `${student.firstName} ${student.lastName}`.trim();

  const checkoutData = {
    linkId: paymentLink.id,
    code: paymentLink.code,
    status: balance <= 0 ? "PAID" : paymentLink.status,
    allowPartial: paymentLink.allowPartial,
    minimumAmount: paymentLink.minimumAmount || 100,
    currency: paymentLink.currency || company.currency || "KES",
    academicYear: paymentLink.academicYear,
    term: paymentLink.term,
    title: paymentLink.title,
    school: {
      id: company.id,
      name: company.name,
      logo: company.logoUrl,
      phone: company.contactPhone,
      email: company.contactEmail,
      address: company.address,
    },
    student: {
      id: student.id,
      name: studentFullName,
      admissionNumber: student.admissionNumber,
      currentClass: student.currentClass || "Standard",
    },
    invoice: {
      id: feeRecord.id,
      invoiceNumber:
        feeRecord.invoiceNumber ||
        `INV-${feeRecord.academicYear}-${student.admissionNumber}`,
      dueDate: feeRecord.dueDate,
      totalDue,
      amountPaid,
      balance,
      items: appliedItems.map((item) => ({
        name: item.name,
        amount: Number(item.amount) || 0,
        description: item.description || null,
      })),
    },
    paymentGateways: {
      mpesa: {
        enabled: true,
        paybillNumber,
        accountReference,
      },
      paystack: {
        enabled: Boolean(paymentSettings?.isPaystackEnabled),
      },
      card: {
        enabled: Boolean(
          paymentSettings?.isStripeEnabled || paymentSettings?.isPaystackEnabled,
        ),
      },
    },
  };

  return <SchoolFeeCheckoutClient initialData={checkoutData} />;
}

function ErrorScreen({ message }: { message: string }) {
  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-4">
      <div className="max-w-md w-full bg-slate-900 border border-slate-800 rounded-3xl p-8 text-center space-y-4 shadow-2xl">
        <div className="w-16 h-16 bg-amber-500/10 text-amber-400 rounded-full flex items-center justify-center mx-auto">
          <HiExclamationTriangle className="w-8 h-8" />
        </div>
        <h1 className="text-xl font-bold text-white">Payment Link Notice</h1>
        <p className="text-xs text-slate-400 leading-relaxed">{message}</p>
        <div className="pt-4">
          <Link
            href="/"
            className="inline-block px-5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold transition"
          >
            Return to Homepage
          </Link>
        </div>
      </div>
    </div>
  );
}

