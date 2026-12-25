import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { staffAccess } from "@/lib/lms/access";
import prisma from "@/server/db/prismadb";
import { generateDocument } from "@/lib/documents/engine";
import { DocumentType } from "@/lib/documents/types";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";
import { schoolDocumentRefusal } from "@/lib/school/documentAccess";

import { isValidObjectId } from "@/lib/auth/tenantScope";

function isValidDocumentResourceId(rawId: string): boolean {
  if (!rawId) return false;
  if (rawId === "sample") return true;
  if (!rawId.includes(":")) return isValidObjectId(rawId);

  const parts = rawId.split(":").filter(Boolean);
  if (parts.length === 0) return false;

  const idParts =
    parts[0] === "class" || parts[0] === "level" || parts[0] === "educator"
      ? parts.slice(1)
      : parts;
  if (idParts.length === 0) return false;
  return idParts.every((part) => isValidObjectId(part));
}
export async function GET(
  req: Request,
  { params }: { params: Promise<{ type: string; id: string }> }
) {
  const _ip = (req.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  try {
    const { type: rawType, id } = await params;
    if (!isValidDocumentResourceId(id)) {
      return NextResponse.json({ success: false, message: "Invalid ID format" }, { status: 400 });
    }
    const { searchParams } = new URL(req.url);
    const templateId = searchParams.get("templateId") || undefined;
    const isDownload = searchParams.get("download") === "true";
    const rawRequestedCompanyId = searchParams.get("companyId");
    const requestedCompanyId =
      rawRequestedCompanyId && rawRequestedCompanyId !== "undefined" && rawRequestedCompanyId !== "null"
        ? rawRequestedCompanyId
        : null;

    const session = await getServerSession(authOptions);

    // Normalize type string to DocumentType enum
    let docType: DocumentType;
    const normalizedType = rawType.toUpperCase().replace(/-/g, "_");

    if (normalizedType === "INVOICE") docType = "INVOICE";
    else if (normalizedType === "QUOTATION" || normalizedType === "QUOTE") docType = "QUOTATION";
    else if (normalizedType === "PURCHASE_ORDER" || normalizedType === "PO") docType = "PURCHASE_ORDER";
    else if (normalizedType === "SALES_RECEIPT" || normalizedType === "RECEIPT") docType = "SALES_RECEIPT";
    else if (normalizedType === "PAYMENT_RECEIPT") docType = "PAYMENT_RECEIPT";
    else if (normalizedType === "STUDENT_REPORT" || normalizedType === "REPORT_CARD") docType = "STUDENT_REPORT";
    else if (normalizedType === "STUDENT_FEE_INVOICE" || normalizedType === "FEE_INVOICE") docType = "STUDENT_FEE_INVOICE";
    else if (normalizedType === "STUDENT_FEE_RECEIPT" || normalizedType === "FEE_RECEIPT") docType = "STUDENT_FEE_RECEIPT";
    else if (normalizedType === "DELIVERY_NOTE") docType = "DELIVERY_NOTE";
    else if (normalizedType === "CREDIT_NOTE") docType = "CREDIT_NOTE";
    else if (normalizedType === "DEBIT_NOTE") docType = "DEBIT_NOTE";
    else if (normalizedType === "PROFORMA_INVOICE" || normalizedType === "PROFORMA") docType = "PROFORMA_INVOICE";
    else if (normalizedType === "STATEMENT" || normalizedType === "STATEMENT_OF_ACCOUNT" || normalizedType === "SOA") {
      docType = "STATEMENT";
    }
    else if (
      normalizedType === "CLASS_BROADSHEET" ||
      normalizedType === "BROADSHEET" ||
      normalizedType === "MERIT_LIST"
    ) docType = "CLASS_BROADSHEET";
    else if (
      normalizedType === "CLASS_TIMETABLE" ||
      normalizedType === "TIMETABLE" ||
      normalizedType === "SCHEDULE" ||
      normalizedType === "CLASS_SCHEDULE"
    ) docType = "CLASS_TIMETABLE";
    else if (normalizedType === "CERTIFICATE" || normalizedType === "PUPIL_CERTIFICATE") {
      docType = "CERTIFICATE";
    }
    else {
      return NextResponse.json({ error: `Invalid document type: ${rawType}` }, { status: 400 });
    }

    const isPreview = id === "sample" || searchParams.get("preview") === "true";

    // Resolve tenant companyId from source entity to enforce multi-tenant isolation
    let resolvedCompanyId: string | null = null;
    // Learners may belong to another business, or to none, and still download what they earned.
    let ownsCertificate = false;

    if (isPreview) {
      resolvedCompanyId = requestedCompanyId || (session?.user as any)?.companyId || "sample-company";
    } else if (docType === "INVOICE" || docType === "DELIVERY_NOTE" || docType === "CREDIT_NOTE" || docType === "DEBIT_NOTE" || docType === "PROFORMA_INVOICE") {
      const inv = await prisma.invoice.findUnique({
        where: { id },
        select: { companyId: true, clientId: true, consumerId: true },
      });
      if (inv) {
        resolvedCompanyId = inv.companyId;
      } else {
        // Fallback 1: Check if an Invoice exists linked by orderId
        const invByOrder = await prisma.invoice.findFirst({
          where: { orderId: id },
          select: { companyId: true, clientId: true, consumerId: true },
        });
        if (invByOrder) {
          resolvedCompanyId = invByOrder.companyId;
        } else {
          // Fallback 2: Check if id is a CustomerOrder id directly
          const order = await prisma.customerOrder.findUnique({
            where: { id },
            select: { companyId: true },
          });
          if (order?.companyId) {
            resolvedCompanyId = order.companyId;
          } else {
            return NextResponse.json({ error: "Invoice not found" }, { status: 404 });
          }
        }
      }
    } else if (docType === "QUOTATION") {
      const quo = await prisma.quotation.findUnique({
        where: { id },
        select: { companyId: true, clientId: true, consumerId: true },
      });
      if (!quo) return NextResponse.json({ error: "Quotation not found" }, { status: 404 });
      resolvedCompanyId = quo.companyId;
    } else if (docType === "PURCHASE_ORDER") {
      const po = await prisma.purchaseOrder.findUnique({
        where: { id },
        select: { companyId: true },
      });
      if (!po) return NextResponse.json({ error: "Purchase order not found" }, { status: 404 });
      resolvedCompanyId = po.companyId;
    } else if (docType === "SALES_RECEIPT" || docType === "PAYMENT_RECEIPT") {
      const payment = await prisma.payment.findUnique({
        where: { id },
        select: { companyId: true },
      });
      if (payment?.companyId) {
        resolvedCompanyId = payment.companyId;
      } else {
        const order = await prisma.customerOrder.findUnique({
          where: { id },
          select: { companyId: true },
        });
        if (order?.companyId) {
          resolvedCompanyId = order.companyId;
        } else {
          const paymentByTxn = await prisma.payment.findFirst({
            where: { OR: [{ transactionId: id }, { orderId: id }] },
            select: { companyId: true },
          });
          if (paymentByTxn?.companyId) resolvedCompanyId = paymentByTxn.companyId;
        }
      }
    } else if (docType === "STUDENT_REPORT") {
      const studentId = id.includes(":") ? id.split(":")[0] : id;
      const student = await prisma.student.findUnique({
        where: { id: studentId },
        select: { companyId: true, parentId: true, userId: true },
      });
      if (!student) return NextResponse.json({ error: "Student record not found" }, { status: 404 });
      resolvedCompanyId = student.companyId;
    } else if (docType === "STUDENT_FEE_INVOICE" || docType === "STUDENT_FEE_RECEIPT") {
      const recordId = id.includes(":") ? id.split(":")[0] : id;
      const feeRec = await prisma.studentFeeRecord.findUnique({
        where: { id: recordId },
        select: { student: { select: { companyId: true } } },
      });
      if (feeRec?.student?.companyId) {
        resolvedCompanyId = feeRec.student.companyId;
      }
    } else if (docType === "CLASS_BROADSHEET") {
      const classroomId = id.split(":")[0];
      const classroom = await prisma.classroom.findUnique({
        where: { id: classroomId },
        select: { companyId: true },
      });
      if (!classroom) return NextResponse.json({ error: "Classroom / stream not found" }, { status: 404 });
      resolvedCompanyId = classroom.companyId;
    } else if (docType === "STATEMENT") {
      if (requestedCompanyId) {
        resolvedCompanyId = requestedCompanyId;
      } else {
        const client = await prisma.client.findFirst({
          where: { id },
          select: { companyId: true },
        });
        resolvedCompanyId = client?.companyId || (session?.user as any)?.companyId || null;
      }
    } else if (docType === "CLASS_TIMETABLE") {
      if (id.startsWith("educator:")) {
        const educatorId = id.replace("educator:", "");
        const educator = await prisma.educator.findUnique({
          where: { id: educatorId },
          select: { companyId: true },
        });
        if (educator?.companyId) resolvedCompanyId = educator.companyId;
      } else if (id.startsWith("level:")) {
        const levelId = id.replace("level:", "");
        const level = await prisma.academicLevel.findUnique({
          where: { id: levelId },
          select: { companyId: true },
        });
        if (level?.companyId) resolvedCompanyId = level.companyId;
      } else {
        const rawClassId = id.includes(":") ? id.replace("class:", "").split(":").pop()! : id;
        const classroom = await prisma.classroom.findUnique({
          where: { id: rawClassId },
          select: { companyId: true },
        });
        if (classroom?.companyId) {
          resolvedCompanyId = classroom.companyId;
        } else {
          const level = await prisma.academicLevel.findUnique({
            where: { id: rawClassId },
            select: { companyId: true },
          });
          if (level?.companyId) resolvedCompanyId = level.companyId;
        }
      }
    } else if (docType === "CERTIFICATE") {
      const courseCert = await prisma.courseCertificate.findUnique({
        where: { id },
        select: { companyId: true, userId: true },
      });
      if (courseCert?.companyId) {
        resolvedCompanyId = courseCert.companyId;
        const viewer = session?.user as any;
        ownsCertificate = Boolean(viewer?.id && courseCert.userId === viewer.id);
        if (!ownsCertificate && !(await staffAccess(viewer, courseCert.companyId))) {
          return NextResponse.json({ error: "Certificate not found" }, { status: 404 });
        }
      } else {
        const studentId = id.includes(":") ? id.split(":")[0] : id;
        const student = await prisma.student.findUnique({
          where: { id: studentId },
          select: { companyId: true },
        });
        if (student?.companyId) resolvedCompanyId = student.companyId;
      }
    }

    if (!resolvedCompanyId) {
      resolvedCompanyId = requestedCompanyId || null;
    }

    if (!resolvedCompanyId && !isPreview) {
      return NextResponse.json({ error: "Unable to verify document company ownership" }, { status: 403 });
    }

    // Server-side Multi-tenant validation
    if (requestedCompanyId && requestedCompanyId !== resolvedCompanyId) {
      return NextResponse.json({ error: "Tenant mismatch verification failure" }, { status: 403 });
    }

    const sessionUser = session?.user as any;
    if (
      !isPreview &&
      !ownsCertificate &&
      sessionUser?.companyId &&
      sessionUser?.role !== "SUPER_ADMIN" &&
      resolvedCompanyId &&
      sessionUser.companyId !== resolvedCompanyId
    ) {
      return NextResponse.json({ error: "Cross-tenant document access denied" }, { status: 403 });
    }

    // Pupils' papers need more than a matching company: the right person, and results the school has released.
    if (!isPreview) {
      const refusal = await schoolDocumentRefusal(docType, id, sessionUser, resolvedCompanyId!);
      if (refusal) return NextResponse.json({ error: refusal.message }, { status: refusal.status });
    }

    const disposition = isDownload ? "attachment" : "inline";
    const forceOriginal = searchParams.get("original") === "true";

    // Check if an edited revision was saved in the shared PDF Editor for this source document
    if (!forceOriginal && !templateId && resolvedCompanyId) {
      try {
        const { pdfProjectStorage } = await import("@/lib/pdf-editor/storage/project-storage");
        const linkedProject = await pdfProjectStorage.findProjectBySource(resolvedCompanyId, docType, id);
        if (linkedProject && linkedProject.exportedPdfKey) {
          const exportedBytes = await pdfProjectStorage.getExportedPdf(linkedProject.id);
          if (exportedBytes && exportedBytes.byteLength > 0) {
            return new NextResponse(Buffer.from(exportedBytes) as any, {
              headers: {
                "Content-Type": "application/pdf",
                "Content-Disposition": `${disposition}; filename="${linkedProject.name}.pdf"`,
                "X-PDF-Source-Mode": "edited-project",
                "X-PDF-Project-Id": linkedProject.id,
                "X-PDF-Editor-Revision": String(linkedProject.revision),
                "Cache-Control": "no-store, must-revalidate",
              },
            });
          }
        }
      } catch (revErr) {
        console.warn("[Document PDF Route] Saved revision lookup warning:", revErr);
      }
    }

    // Merit-list URL alias defaults to the merit-list template
    const effectiveTemplateId =
      templateId || (normalizedType === "MERIT_LIST" ? "broadsheet-merit-list" : undefined);

    // Generate Document
    const result = await generateDocument({
      type: docType,
      companyId: resolvedCompanyId || "sample-company",
      sourceId: id,
      templateId: effectiveTemplateId,
      isPreview,
      userId: sessionUser?.id || undefined,
    });

    return new NextResponse(result.buffer as any, {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `${disposition}; filename="${result.fileName}"`,
        "Cache-Control": "private, max-age=60, stale-while-revalidate=120",
      },
    });
  } catch (error: any) {
    console.error("Document PDF Generation Error:", error);
    return NextResponse.json(
      { error: error?.message || "Failed to generate document PDF" },
      { status: 500 }
    );
  }
}
