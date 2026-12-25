import { sendSchoolSms } from "@/lib/school/schoolSmsService";
/**
 * lib/school/whatsappSchoolService.ts
 *
 * WhatsApp School Notification Service for parent & student communication:
 * - Student daily attendance alerts (ABSENT / LATE) to parents
 * - Fee balance payment reminders with embedded Direct Pay Links
 * - Report card publication announcements
 * - Generates 1-click WhatsApp Web / App URLs (wa.me) for bursars and teachers
 */

import prisma from "@/server/db/prismadb";
import { MetaWhatsAppClient } from "@/lib/whatsapp/metaClient";
import { decryptWhatsAppAccessToken } from "@/lib/whatsapp/credentials";
import { generateCbcReportCard } from "@/lib/school/cbcEngine";

export interface SchoolNotificationResult {
  recipient: string;
  phone: string;
  sent: boolean;
  method: "API" | "DIRECT_LINK" | "SMS_FALLBACK";
  smsProvider?: string;
  directUrl: string;
  payUrl?: string;
  message: string;
  error?: string;
}

/**
 * Dispatches via Meta Cloud API if configured for the school,
 * or provides a 1-click WhatsApp wa.me direct URL.
 */
async function dispatchSchoolWhatsApp(
  companyId: string | null | undefined,
  rawPhone: string,
  message: string,
  payUrl?: string
): Promise<SchoolNotificationResult> {
  // Normalize phone for international wa.me standard
  let cleanPhone = rawPhone.replace(/[\s\-\+\(\)]/g, "");
  if (cleanPhone.startsWith("0")) {
    cleanPhone = `254${cleanPhone.slice(1)}`; // Default to Kenya code if local format
  }
  const directUrl = `https://wa.me/${cleanPhone}?text=${encodeURIComponent(message)}`;

  if (!companyId) {
    return {
      recipient: "Parent/Guardian",
      phone: cleanPhone,
      sent: false,
      method: "DIRECT_LINK",
      directUrl,
      payUrl,
      message,
    };
  }

  // Attempt Meta Cloud API if connected
  try {
    const account = await prisma.whatsAppAccount.findFirst({
      where: { companyId },
    });

    if (account?.phoneNumberId) {
      const accessToken = decryptWhatsAppAccessToken(account);
      if (accessToken) {
        const client = new MetaWhatsAppClient({
          accessToken,
          phoneNumberId: account.phoneNumberId,
        });

        await client.sendTextMessage({
          to: cleanPhone,
          body: message,
        });

        return {
          recipient: "Parent/Guardian",
          phone: cleanPhone,
          sent: true,
          method: "API",
          directUrl,
          payUrl,
          message,
        };
      }
    }
  } catch (err: any) {
    console.warn("[WhatsAppSchoolService] Cloud API dispatch skipped:", err?.message || err);
    return {
      recipient: "Parent/Guardian",
      phone: cleanPhone,
      sent: false,
      method: "DIRECT_LINK",
      directUrl,
      payUrl,
      message,
      error: err?.message,
    };
  }

  // 2. Automated SMS Fallback (Africa's Talking / TextSMS / Twilio)
  try {
    const smsRes = await sendSchoolSms({ phone: cleanPhone, message });
    if (smsRes.success && smsRes.provider !== "MOCK") {
      return {
        recipient: "Parent/Guardian",
        phone: cleanPhone,
        sent: true,
        method: "SMS_FALLBACK",
        smsProvider: smsRes.provider,
        directUrl,
        payUrl,
        message,
      };
    }
  } catch (smsErr) {
    console.warn("[WhatsAppSchoolService] SMS fallback attempt skipped:", smsErr);
  }

  return {
    recipient: "Parent/Guardian",
    phone: cleanPhone,
    sent: false,
    method: "DIRECT_LINK",
    directUrl,
    payUrl,
    message,
  };
}

/**
 * Send an immediate attendance alert to a student's parent.
 */
export async function sendStudentAttendanceAlert(
  studentId: string,
  status: "ABSENT" | "LATE" | "TARDY",
  date: Date = new Date()
): Promise<SchoolNotificationResult> {
  const student = await prisma.student.findUnique({
    where: { id: studentId },
    include: {
      user: { select: { name: true } },
      Company: { select: { id: true, name: true, contactPhone: true } },
      parent: {
        include: {
          user: { select: { name: true, phone: true } },
        },
      },
    },
  });

  if (!student) {
    return {
      recipient: "Unknown",
      phone: "",
      sent: false,
      method: "DIRECT_LINK",
      directUrl: "",
      message: "",
      error: "Student not found",
    };
  }

  const parentPhone =
    student.parent?.phone ||
    student.parent?.user?.phone ||
    student.phone ||
    student.contactPhone;
  const parentName = student.parent?.user?.name || "Parent/Guardian";
  const studentName =
    student.user?.name ||
    `${student.firstName} ${student.lastName}`.trim() ||
    "Your child";
  const schoolName = student.Company?.name || "the School";
  const formattedDate = date.toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
  });

  if (!parentPhone) {
    return {
      recipient: parentName,
      phone: "",
      sent: false,
      method: "DIRECT_LINK",
      directUrl: "",
      message: "",
      error: "No contact phone number on record",
    };
  }

  const statusText = status === "ABSENT" ? "ABSENT" : "ARRIVED LATE";
  const message = `🔔 *${schoolName} - Attendance Notice*\n\nDear ${parentName},\n\nPlease be informed that *${studentName}* (Adm: ${student.admissionNumber}) was marked *${statusText}* on ${formattedDate}.\n\nIf this was pre-arranged or if you have any questions, please contact the school administration.\n\nThank you,\n${schoolName} Administration`;

  const result = await dispatchSchoolWhatsApp(
    student.Company?.id,
    parentPhone,
    message
  );
  result.recipient = parentName;
  return result;
}

/**
 * Send fee reminder to parent with an embedded active Direct Pay Link.
 */
export async function sendStudentFeeReminder(
  studentId: string,
  termName?: string
): Promise<SchoolNotificationResult> {
  const student = await prisma.student.findUnique({
    where: { id: studentId },
    include: {
      user: { select: { name: true } },
      Company: { select: { id: true, name: true, currency: true, slug: true } },
      parent: {
        include: {
          user: { select: { name: true, phone: true } },
        },
      },
      feeRecords: {
        orderBy: { id: "desc" },
      },
    },
  });

  if (!student) {
    return {
      recipient: "Unknown",
      phone: "",
      sent: false,
      method: "DIRECT_LINK",
      directUrl: "",
      message: "",
      error: "Student not found",
    };
  }

  const parentPhone =
    student.parent?.phone ||
    student.parent?.user?.phone ||
    student.phone ||
    student.contactPhone;
  const parentName = student.parent?.user?.name || "Parent/Guardian";
  const studentName =
    student.user?.name ||
    `${student.firstName} ${student.lastName}`.trim() ||
    "Your child";
  const schoolName = student.Company?.name || "the School";
  const currency = student.Company?.currency || "KES";

  if (!parentPhone) {
    return {
      recipient: parentName,
      phone: "",
      sent: false,
      method: "DIRECT_LINK",
      directUrl: "",
      message: "",
      error: "No contact phone on file",
    };
  }

  let outstandingTotal = 0;
  for (const record of student.feeRecords) {
    const items = (record.appliedFeeItems as any[]) || [];
    const totalDue = items.reduce(
      (sum: number, it: any) => sum + (Number(it?.amount) || 0),
      0
    );
    const balance = Math.max(0, totalDue - (record.amountPaid || 0));
    outstandingTotal += balance;
  }

  if (outstandingTotal <= 0) {
    return {
      recipient: parentName,
      phone: parentPhone,
      sent: false,
      method: "DIRECT_LINK",
      directUrl: "",
      message: "",
      error: "No outstanding balance for this learner.",
    };
  }

  // Find or generate active Direct Pay Link
  const latestFeeRecord = student.feeRecords[0];
  let payLink = null;
  if (latestFeeRecord) {
    payLink = await (prisma as any).schoolFeePaymentLink.findFirst({
      where: {
        studentFeeRecordId: latestFeeRecord.id,
        status: { in: ["ACTIVE", "PARTIALLY_PAID"] },
      },
    });

    if (!payLink && outstandingTotal > 0 && student.companyId) {
      const code = `fee_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;
      payLink = await (prisma as any).schoolFeePaymentLink.create({
        data: {
          code,
          companyId: student.companyId,
          studentFeeRecordId: latestFeeRecord.id,
          studentId: student.id,
          academicYear: latestFeeRecord.academicYear,
          term: latestFeeRecord.term,
          title: `${latestFeeRecord.academicYear} ${latestFeeRecord.term} School Fees`,
          amountDue: outstandingTotal,
          allowPartial: true,
          currency,
          status: "ACTIVE",
        },
      });
    }
  }

  const appBaseUrl =
    process.env.NEXTAUTH_URL ||
    process.env.APP_URL ||
    "https://salesmanpro.store";
  const payUrl = payLink?.code ? `${appBaseUrl}/pay/fee/${payLink.code}` : undefined;

  const termText = termName ? ` for ${termName}` : "";
  const message = `💳 *${schoolName} - Fee Payment Reminder*\n\nDear ${parentName},\n\nThis is a friendly reminder that the outstanding school fees${termText} for *${studentName}* (Adm: ${student.admissionNumber}) is *${currency} ${outstandingTotal.toLocaleString(undefined, { minimumFractionDigits: 2 })}*.\n\n${
    payUrl
      ? `👉 *Pay Instantly via M-Pesa / Card:* ${payUrl}\n\n`
      : ""
  }If you have already completed this payment, please disregard this notice.\n\nThank you for your partnership,\n${schoolName} Accounts Office`;

  const result = await dispatchSchoolWhatsApp(
    student.Company?.id,
    parentPhone,
    message,
    payUrl
  );
  result.recipient = parentName;
  return result;
}

/**
 * Send report card publication notification to parent.
 */
export async function sendReportCardAlert(
  studentId: string,
  termName: string,
  overallGrade: string,
  gpa: number
): Promise<SchoolNotificationResult> {
  const student = await prisma.student.findUnique({
    where: { id: studentId },
    include: {
      user: { select: { name: true } },
      Company: { select: { id: true, name: true, slug: true } },
      parent: {
        include: {
          user: { select: { name: true, phone: true } },
        },
      },
    },
  });

  if (!student) {
    return {
      recipient: "Unknown",
      phone: "",
      sent: false,
      method: "DIRECT_LINK",
      directUrl: "",
      message: "",
      error: "Student not found",
    };
  }

  const parentPhone =
    student.parent?.phone ||
    student.parent?.user?.phone ||
    student.phone ||
    student.contactPhone;
  const parentName = student.parent?.user?.name || "Parent/Guardian";
  const studentName =
    student.user?.name ||
    `${student.firstName} ${student.lastName}`.trim() ||
    "Your child";
  const schoolName = student.Company?.name || "the School";

  if (!parentPhone) {
    return {
      recipient: parentName,
      phone: "",
      sent: false,
      method: "DIRECT_LINK",
      directUrl: "",
      message: "",
      error: "No phone on file",
    };
  }

  const appBaseUrl =
    process.env.NEXTAUTH_URL ||
    process.env.APP_URL ||
    "https://salesmanpro.store";
  const reportCardUrl = student.Company?.slug
    ? `${appBaseUrl}/school/${student.Company.slug}/report-card/${student.id}`
    : `${appBaseUrl}/school/parent`;

  const message = `🎓 *${schoolName} - Report Card Published*\n\nDear ${parentName},\n\nWe are pleased to announce that *${studentName}*'s academic report card for *${termName}* is now available!\n\n• *Overall Assessment:* ${overallGrade}\n• *Term GPA / Score:* ${gpa.toFixed(1)}\n\n👉 *View & Download Official CBE Report Card:*\n${reportCardUrl}\n\nWarm regards,\n${schoolName} Academic Office`;

  const result = await dispatchSchoolWhatsApp(
    student.Company?.id,
    parentPhone,
    message
  );
  result.recipient = parentName;
  return result;
}

/**
 * Dispatches an official Kenyan CBC Report Card alert to parent via WhatsApp,
 * embedding the learner's overall CBC rating, attendance rate, and verified report card link.
 */
export async function sendStudentCbcReportCardNotification(
  studentId: string,
  options?: {
    companyId?: string;
    termId?: string;
  }
): Promise<SchoolNotificationResult> {
  const student = await prisma.student.findUnique({
    where: { id: studentId },
    include: {
      user: { select: { name: true } },
      Company: { select: { id: true, name: true, slug: true } },
      parent: {
        include: {
          user: { select: { name: true, phone: true } },
        },
      },
    },
  });

  if (!student) {
    return {
      recipient: "Unknown",
      phone: "",
      sent: false,
      method: "DIRECT_LINK",
      directUrl: "",
      message: "",
      error: "Student not found",
    };
  }

  const companyId = options?.companyId || student.companyId;
  const parentPhone =
    student.parent?.phone ||
    student.parent?.user?.phone ||
    student.phone ||
    student.contactPhone;
  const parentName = student.parent?.user?.name || "Parent/Guardian";
  const studentName =
    student.user?.name ||
    `${student.firstName} ${student.lastName}`.trim() ||
    "Your child";
  const schoolName = student.Company?.name || "the School";

  if (!parentPhone) {
    return {
      recipient: parentName,
      phone: "",
      sent: false,
      method: "DIRECT_LINK",
      directUrl: "",
      message: "",
      error: "No contact phone on file for parent/guardian",
    };
  }

  let reportData;
  if (companyId) {
    try {
      reportData = await generateCbcReportCard(studentId, {
        companyId,
        termId: options?.termId,
        releasedOnly: true,
      });
    } catch (err: any) {
      console.warn("Could not generate live report card for WhatsApp alert, falling back to defaults:", err?.message);
    }
  }

  const academicYear = reportData?.termInfo?.academicYear || "";
  const termName = reportData?.termInfo?.term || "term";
  const overallRating = reportData?.overallRating;
  const attendanceRate = reportData?.attendanceSummary?.attendanceRate ?? null;

  const appBaseUrl =
    process.env.NEXTAUTH_URL ||
    process.env.APP_URL ||
    "https://salesmanpro.store";
  const reportCardUrl = student.Company?.slug
    ? `${appBaseUrl}/school/${student.Company.slug}/report-card/${student.id}`
    : `${appBaseUrl}/school/parent`;

  const ratingDesc = overallRating
    ? `${overallRating.descriptor} (${overallRating.code})`
    : "Not yet assessed";

  const feeNotice =
    reportData?.payLinkUrl && !reportData?.feeClearanceStatus?.isCleared
      ? `\n\n💳 *Fees Status:* ${reportData.feeClearanceStatus.statusText}\n👉 *Pay Balance Online (M-Pesa):*\n${reportData.payLinkUrl}`
      : "";

  const message = `🎓 *${schoolName} - CBC Report Card Published*\n\nDear Parent/Guardian,\n\n*${studentName}*'s ${academicYear} ${termName} CBC Report Card is ready!\n\n• *Overall Assessment:* ${ratingDesc}\n• *Attendance Rate:* ${attendanceRate === null ? "No register yet" : `${attendanceRate}%`}${feeNotice}\n\n👉 *View & Print the Official Sealed Report Card:*\n${reportCardUrl}\n\nWarm regards,\n${schoolName} Academic Office`;

  const result = await dispatchSchoolWhatsApp(
    companyId,
    parentPhone,
    message
  );
  result.recipient = parentName;
  return result;
}
