/**
 * Unified Document Architecture — Data Mappers
 * Maps live Prisma models into normalized document data structures.
 */

import { learnerUrl } from "@/lib/lms/notifications";
import prisma from "../../server/db/prismadb";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import {
  CompanyBranding,
  InvoiceDocumentData,
  QuotationDocumentData,
  PurchaseOrderDocumentData,
  ReceiptDocumentData,
  StudentReportDocumentData,
  ClassBroadsheetDocumentData,
  ClassBroadsheetSubject,
  ClassBroadsheetStudentRow,
  ClassTimetableDocumentData,
  ClassTimetableEntry,
  StatementDocumentData,
  StatementTransaction,
  StatementAgingBuckets,
  CertificateDocumentData,
} from "./types";
import {
  generateReportCard,
  bulkGenerateReportCards,
  scoreToLetterGrade,
} from "@/lib/school/schoolService";
import { isUnset } from "@/lib/isUnset";

/**
 * Extracts normalized company branding from Company and settings
 */
export async function extractCompanyBranding(companyId: string): Promise<CompanyBranding> {
  if (!isValidObjectId(companyId)) {
    throw new Error(`Invalid company ID: ${companyId}`);
  }
  const company = await prisma.company.findUnique({
    where: { id: companyId },
    include: {
      settings: true,
      addresses: true,
      PaymentSettings: true,
    },
  });

  if (!company) {
    throw new Error(`Company not found with ID ${companyId}`);
  }

  // Lookup authoritative KRA PIN from KraConfiguration if available
  let kraPin: string | undefined = undefined;
  try {
    const kraConfig = await prisma.kraConfiguration.findUnique({
      where: { companyId },
      select: { kraPin: true },
    });
    if (kraConfig?.kraPin) {
      kraPin = kraConfig.kraPin;
    }
  } catch (err) {
    // Non-blocking lookup fallback
  }

  const theme = (company.themeSettings as any) || {};
  const settings = company.settings as any;
  const addresses = (company as any).addresses || [];
  const primaryAddr = addresses[0];

  const streetAddress = company.address || settings?.address || primaryAddr?.street || undefined;
  const city = settings?.city || primaryAddr?.city || undefined;
  const state = settings?.state || primaryAddr?.state || undefined;
  const country = settings?.country || primaryAddr?.country || "Kenya";
  const postalAddress = settings?.zipCode || primaryAddr?.postalCode || undefined;

  // Build verified payment instructions without exposing API keys/secrets
  const paymentParts: string[] = [];
  const paymentSettings = (company as any).PaymentSettings;
  if (paymentSettings?.isMpesaEnabled && paymentSettings?.mpesaShortcode) {
    paymentParts.push(`M-PESA: Paybill / Till: ${paymentSettings.mpesaShortcode}`);
  }
  if (paymentSettings?.whatsappPaymentInstructions) {
    paymentParts.push(paymentSettings.whatsappPaymentInstructions);
  }
  if (settings?.bankAccountDetails) {
    const bank = typeof settings.bankAccountDetails === "string" 
      ? settings.bankAccountDetails 
      : JSON.stringify(settings.bankAccountDetails);
    paymentParts.push(`Bank: ${bank}`);
  }

  const paymentInstructions = paymentParts.length > 0 ? paymentParts.join(" • ") : undefined;

  return {
    name: company.name,
    tagline: company.tagline ?? undefined,
    logoUrl: company.logoUrl ?? company.settings?.logoUrl ?? undefined,
    address: streetAddress,
    city,
    state,
    country,
    postalAddress,
    contactEmail: company.contactEmail ?? company.settings?.contactEmail ?? undefined,
    contactPhone: company.contactPhone ?? company.settings?.contactPhone ?? undefined,
    website: company.domain 
      ? (company.domain.startsWith("http") ? company.domain : `https://${company.domain}`)
      : (company.hasWebsite ? `https://${company.slug}.${process.env.PLATFORM_BASE_DOMAIN || "salesmanpro.store"}` : undefined),
    taxPin: kraPin || settings?.taxPin || undefined,
    registrationNumber: settings?.registrationNumber || undefined,
    currency: company.currency || settings?.currency || "KES",
    primaryColor: theme.primaryColor || "#1E3A8A",
    accentColor: theme.accentColor || "#3B82F6",
    paymentInstructions,
    mpesaShortcode: paymentSettings?.mpesaShortcode || undefined,
  };
}

/**
 * Map live Invoice to normalized InvoiceDocumentData
 */
export async function mapInvoiceToDocumentData(
  invoiceId: string,
  companyId: string,
  templateId: string = "invoice-classic"
): Promise<InvoiceDocumentData> {
  let invoice = await prisma.invoice.findFirst({
    where: { id: invoiceId, companyId },
    include: {
      items: true,
      consumer: { include: { user: true } },
      client: { include: { user: true } },
      order: true,
      company: { include: { settings: true } },
    },
  });

  if (!invoice) {
    // Fallback 1: check if an Invoice exists linked by orderId
    invoice = await prisma.invoice.findFirst({
      where: { orderId: invoiceId, companyId },
      include: {
        items: true,
        consumer: { include: { user: true } },
        client: { include: { user: true } },
        order: true,
        company: { include: { settings: true } },
      },
    });
  }

  const branding = await extractCompanyBranding(companyId);

  // If no formal Invoice record exists, dynamically map CustomerOrder to InvoiceDocumentData
  if (!invoice) {
    const order = await prisma.customerOrder.findFirst({
      where: {
        id: invoiceId,
        OR: [
          { companyId },
          { items: { some: { marketplaceListing: { companyId } } } },
        ],
      },
      include: {
        items: {
          include: {
            marketplaceListing: true,
          },
        },
        Payment: true,
      },
    });

    if (!order) {
      throw new Error(`Invoice or CustomerOrder not found: ${invoiceId}`);
    }

    const isPaid =
      order.paymentStatus === "COMPLETED" ||
      (order.status as string) === "COMPLETED" ||
      (order.status as string) === "PAID";
    const grandTotal = Number(order.totalFinalPrice || order.totalPrice || 0);
    const completedPaymentsTotal = (order.Payment || [])
      .filter((p) => p.status === "COMPLETED")
      .reduce((acc, p) => acc + (p.amount || 0), 0);
    const amountPaid = isPaid ? grandTotal : completedPaymentsTotal;
    const amountDue = Math.max(0, grandTotal - amountPaid);

    const items = (order.items || []).map((it: any) => ({
      sku: it.productId ? `PROD-${it.productId.slice(-6)}` : undefined,
      description: it.marketplaceListing?.name || it.serviceNotes || "Product Line Item",
      quantity: it.quantity || 1,
      unitPrice: it.price || 0,
      discount: 0,
      taxRate: order.totalTax ? Math.round(((order.totalTax || 0) / (order.totalPrice || 1)) * 100) : 0,
      lineTotal: it.totalPrice || (it.quantity || 1) * (it.price || 0),
    }));

    const shippingAddr = order.shippingAddress
      ? typeof order.shippingAddress === "string"
        ? order.shippingAddress
        : Object.values(order.shippingAddress).filter(Boolean).join(", ")
      : undefined;

    const billingAddr = order.billingAddress
      ? typeof order.billingAddress === "string"
        ? order.billingAddress
        : Object.values(order.billingAddress).filter(Boolean).join(", ")
      : shippingAddr;

    return {
      documentType: "INVOICE",
      templateId,
      company: branding,
      invoiceNumber: `INV-${order.id.slice(-8).toUpperCase()}`,
      issueDate: order.createdAt.toISOString(),
      dueDate: (order.deliveryDate || order.createdAt).toISOString(),
      status: isPaid ? "PAID" : amountPaid > 0 ? "PARTIALLY_PAID" : "PENDING",
      orderReference: `ORD-${order.id.slice(-6).toUpperCase()}`,
      customer: {
        name: order.name || "Valued Customer",
        email: order.email || undefined,
        phone: order.phone || undefined,
        billingAddress: billingAddr,
        shippingAddress: shippingAddr,
      },
      items,
      subtotal: Number(order.totalPrice || grandTotal),
      discountTotal: Number(order.totalDiscount || 0),
      taxTotal: Number(order.totalTax || 0),
      grandTotal: grandTotal,
      amountPaid,
      amountDue,
      notes: order.notes || order.specialInstructions || undefined,
      terms: "Payment due upon order receipt. Thank you for your business.",
      footerText: `Authorized Commercial Invoice — ${branding.name}`,
    };
  }

  const orderData = invoice.order as any;

  const customerName =
    invoice.customerName ||
    invoice.consumer?.user?.name ||
    invoice.client?.user?.name ||
    orderData?.name ||
    "Valued Customer";

  const customerEmail =
    invoice.customerEmail ||
    invoice.consumer?.user?.email ||
    invoice.client?.user?.email ||
    orderData?.email ||
    undefined;

  const customerPhone =
    invoice.customerPhone ||
    invoice.consumer?.user?.phone ||
    invoice.client?.user?.phone ||
    orderData?.phone ||
    undefined;

  const billingAddr = orderData?.billingAddress
    ? typeof orderData.billingAddress === "string"
      ? orderData.billingAddress
      : Object.values(orderData.billingAddress).join(", ")
    : undefined;

  const shippingAddr = orderData?.shippingAddress
    ? typeof orderData.shippingAddress === "string"
      ? orderData.shippingAddress
      : Object.values(orderData.shippingAddress).join(", ")
    : undefined;

  const items = invoice.items.map((it: any) => ({
    sku: it.productId ? `PROD-${it.productId.slice(-6)}` : undefined,
    description: it.description,
    quantity: it.quantity,
    unitPrice: it.unitPrice,
    discount: it.discount,
    taxRate: it.taxRate,
    lineTotal: it.totalPrice,
  }));

  const invoiceStatusMap: Record<string, "DRAFT" | "PENDING" | "PAID" | "PARTIALLY_PAID" | "OVERDUE" | "CANCELLED"> = {
    DRAFT: "DRAFT",
    PENDING: "PENDING",
    SENT: "PENDING",
    PAID: "PAID",
    PARTIALLY_PAID: "PARTIALLY_PAID",
    OVERDUE: "OVERDUE",
    CANCELLED: "CANCELLED",
  };

  const normalizedStatus = invoiceStatusMap[invoice.status] || "PENDING";

  return {
    documentType: "INVOICE",
    templateId,
    company: branding,
    invoiceNumber: invoice.invoiceNumber,
    issueDate: invoice.issueDate.toISOString(),
    dueDate: invoice.dueDate.toISOString(),
    status: normalizedStatus,
    orderReference: invoice.orderId ? `ORD-${invoice.orderId.slice(-6)}` : undefined,
    customer: {
      name: customerName,
      email: customerEmail,
      phone: customerPhone,
      billingAddress: billingAddr,
      shippingAddress: shippingAddr,
    },
    items,
    subtotal: invoice.subtotal || invoice.amount,
    discountTotal: invoice.discountAmount || 0,
    taxTotal: invoice.taxAmount || 0,
    grandTotal: invoice.amount,
    amountPaid: invoice.amountPaid || 0,
    amountDue: invoice.amountDue !== undefined ? invoice.amountDue : Math.max(0, invoice.amount - (invoice.amountPaid || 0)),
    notes: invoice.notes ?? undefined,
    paymentInstructions: (invoice as any).paymentInstructions || branding.paymentInstructions,
    terms: invoice.terms ?? "Payment due within 30 days of invoice date.",
    footerText: `Official Tax Invoice — ${branding.name}`,
  };
}

/**
 * Map live Quotation to normalized QuotationDocumentData
 */
export async function mapQuotationToDocumentData(
  quotationId: string,
  companyId: string,
  templateId: string = "quotation-classic"
): Promise<QuotationDocumentData> {
  const quotation = await prisma.quotation.findFirst({
    where: { id: quotationId, companyId },
    include: {
      items: true,
      consumer: { include: { user: true } },
      client: { include: { user: true } },
    },
  });

  if (!quotation) {
    throw new Error(`Quotation not found: ${quotationId}`);
  }

  const branding = await extractCompanyBranding(companyId);

  const customerName =
    quotation.customerName ||
    quotation.consumer?.user?.name ||
    quotation.client?.user?.name ||
    "Client / Prospective Partner";

  const customerEmail =
    quotation.customerEmail ||
    quotation.consumer?.user?.email ||
    quotation.client?.user?.email ||
    undefined;

  const customerPhone =
    quotation.customerPhone ||
    quotation.consumer?.user?.phone ||
    quotation.client?.user?.phone ||
    undefined;

  const items = quotation.items.map((it) => ({
    sku: it.productId ? `SKU-${it.productId.slice(-6)}` : undefined,
    description: it.description,
    quantity: it.quantity,
    unitPrice: it.unitPrice,
    discount: it.discount,
    taxRate: it.taxRate,
    lineTotal: it.totalPrice,
  }));

  return {
    documentType: "QUOTATION",
    templateId,
    company: branding,
    quotationNumber: quotation.quotationNumber,
    issueDate: quotation.issueDate.toISOString(),
    expiryDate: quotation.expiryDate.toISOString(),
    status: quotation.status,
    customer: {
      name: customerName,
      email: customerEmail,
      phone: customerPhone,
    },
    items,
    subtotal: quotation.subtotal,
    discountTotal: quotation.discountAmount,
    taxTotal: quotation.taxAmount,
    grandTotal: quotation.totalAmount,
    validityPeriod: "30 Days from date of issue",
    notes: quotation.notes ?? undefined,
    terms: quotation.terms ?? "Standard delivery and mobilization terms apply.",
    acceptanceSection: {
      clientSignatureName: customerName,
    },
    footerText: `Authorized Quotation — ${branding.name}`,
  };
}

/**
 * Map live PurchaseOrder to normalized PurchaseOrderDocumentData
 */
export async function mapPurchaseOrderToDocumentData(
  poId: string,
  companyId: string,
  templateId: string = "po-standard"
): Promise<PurchaseOrderDocumentData> {
  const po = await prisma.purchaseOrder.findFirst({
    where: { id: poId, companyId },
    include: {
      items: true,
      supplier: true,
    },
  });

  if (!po) {
    throw new Error(`Purchase order not found: ${poId}`);
  }

  const branding = await extractCompanyBranding(companyId);

  const items = po.items.map((it) => ({
    sku: it.productId ? `SKU-${it.productId.slice(-6)}` : undefined,
    description: it.description,
    quantityOrdered: it.quantityOrdered,
    quantityReceived: it.quantityReceived,
    unitCost: it.unitCost,
    lineTotal: it.totalCost,
  }));

  return {
    documentType: "PURCHASE_ORDER",
    templateId,
    company: branding,
    poNumber: po.poNumber,
    issueDate: po.issueDate.toISOString(),
    expectedDate: po.expectedDate ? po.expectedDate.toISOString() : undefined,
    status: po.status,
    supplier: {
      name: po.supplier.name,
      contactPerson: po.supplier.contactPerson ?? undefined,
      email: po.supplier.email ?? undefined,
      phone: po.supplier.phone ?? undefined,
      address: po.supplier.address ?? undefined,
    },
    deliveryAddress: branding.address || "Main Receiving Warehouse",
    items,
    subtotal: po.subtotal,
    taxAmount: po.taxAmount,
    shippingCost: po.shippingCost,
    totalAmount: po.totalAmount,
    notes: po.notes ?? undefined,
    terms: "Net 30 payment terms upon physical receipt and verification.",
    authorizedBy: po.approvedBy || "Authorized Purchasing Officer",
    footerText: `Official Purchase Order — ${branding.name}`,
  };
}

/**
 * Map live Payment or CustomerOrder to normalized ReceiptDocumentData
 */
export async function mapReceiptToDocumentData(
  sourceId: string,
  sourceKind: "PAYMENT" | "ORDER" | "INVOICE",
  companyId: string,
  templateId: string = "receipt-standard"
): Promise<ReceiptDocumentData> {
  const branding = await extractCompanyBranding(companyId);

  if (sourceKind === "PAYMENT") {
    let payment = await prisma.payment.findFirst({
      where: { id: sourceId, companyId },
      include: {
        order: { include: { items: { include: { marketplaceListing: true } } } },
      },
    });

    if (!payment) {
      payment = await prisma.payment.findFirst({
        where: { orderId: sourceId, companyId },
        include: {
          order: { include: { items: { include: { marketplaceListing: true } } } },
        },
      });
    }

    if (!payment) {
      // Fallback: Check if sourceId directly matches a CustomerOrder
      return mapReceiptToDocumentData(sourceId, "ORDER", companyId, templateId);
    }

    const items = payment.order?.items?.map((it: any) => ({
      description: it.marketplaceListing?.name || it.serviceNotes || (it.productId ? `Product Item (${it.productId.slice(-6)})` : "Order Line Item"),
      quantity: it.quantity || 1,
      unitPrice: it.price || 0,
      lineTotal: (it.quantity || 1) * (it.price || 0),
    }));

    return {
      documentType: "PAYMENT_RECEIPT",
      templateId,
      company: branding,
      receiptNumber: `REC-${payment.transactionId.slice(-8)}`,
      paymentDate: payment.paidAt?.toISOString() || payment.createdAt?.toISOString() || new Date().toISOString(),
      paymentMethod: payment.provider || "CASH",
      transactionReference: payment.transactionId,
      orderReference: `ORD-${payment.orderId.slice(-6)}`,
      customer: {
        name: payment.order?.name ?? undefined,
        phone: payment.order?.phone ?? undefined,
        email: payment.order?.email ?? undefined,
      },
      items,
      amountPaid: payment.amount,
      outstandingBalance: 0,
      footerText: `Thank you for your payment — ${branding.name}`,
    };
  }

  if (sourceKind === "ORDER") {
    const order = await prisma.customerOrder.findFirst({
      where: {
        id: sourceId,
        OR: [
          { companyId },
          { items: { some: { marketplaceListing: { companyId } } } },
        ],
      },
      include: {
        items: { include: { marketplaceListing: true } },
        Payment: true,
      },
    });

    if (!order) {
      throw new Error(`Customer order not found: ${sourceId}`);
    }

    const isPaid =
      order.paymentStatus === "COMPLETED" ||
      (order.status as string) === "COMPLETED" ||
      (order.status as string) === "PAID";
    const grandTotal = Number(order.totalFinalPrice || order.totalPrice || 0);
    const completedPaymentsTotal = (order.Payment || [])
      .filter((p) => p.status === "COMPLETED")
      .reduce((acc, p) => acc + (p.amount || 0), 0);
    const totalPaid = isPaid ? grandTotal : completedPaymentsTotal;
    const balance = Math.max(0, grandTotal - totalPaid);

    const items = order.items.map((it: any) => ({
      sku: it.productId ? `PROD-${it.productId.slice(-6)}` : undefined,
      description: it.marketplaceListing?.name || it.serviceNotes || (it.productId ? `Product Item (${it.productId.slice(-6)})` : "Product"),
      quantity: it.quantity || 1,
      unitPrice: it.price || 0,
      lineTotal: it.totalPrice || (it.quantity || 1) * (it.price || 0),
    }));

    return {
      documentType: "SALES_RECEIPT",
      templateId,
      company: branding,
      receiptNumber: `REC-${order.id.slice(-8).toUpperCase()}`,
      paymentDate: order.createdAt.toISOString(),
      paymentMethod: order.paymentOption || order.paymentMethod || "CARD/CASH",
      transactionReference: order.transactionReference || order.transactionId || order.id.slice(-8).toUpperCase(),
      orderReference: `ORD-${order.id.slice(-6).toUpperCase()}`,
      customer: {
        name: order.name ?? undefined,
        phone: order.phone ?? undefined,
        email: order.email ?? undefined,
      },
      items,
      subtotal: Number(order.totalPrice || grandTotal),
      taxAmount: Number(order.totalTax || 0),
      discountAmount: Number(order.totalDiscount || 0),
      amountPaid: totalPaid > 0 ? totalPaid : grandTotal,
      outstandingBalance: balance,
      cashierName: (order as any).cashierName ?? undefined,
      footerText: `Thank you for shopping with ${branding.name}!`,
    };
  }

  // Fallback to INVOICE
  const invoice = await prisma.invoice.findFirst({
    where: { id: sourceId, companyId },
    include: { items: true },
  });

  if (!invoice) {
    throw new Error(`Invoice not found: ${sourceId}`);
  }

  return {
    documentType: "PAYMENT_RECEIPT",
    templateId,
    company: branding,
    receiptNumber: `REC-${invoice.invoiceNumber}`,
    paymentDate: invoice.updatedAt.toISOString(),
    paymentMethod: "REMITTANCE",
    transactionReference: invoice.invoiceNumber,
    invoiceReference: invoice.invoiceNumber,
    customer: {
      name: invoice.customerName ?? undefined,
      phone: invoice.customerPhone ?? undefined,
      email: invoice.customerEmail ?? undefined,
    },
    items: invoice.items.map((it) => ({
      description: it.description,
      quantity: it.quantity,
      unitPrice: it.unitPrice,
      lineTotal: it.totalPrice,
    })),
    amountPaid: invoice.amountPaid || 0,
    outstandingBalance: invoice.amountDue || 0,
    footerText: `Payment acknowledgment for ${invoice.invoiceNumber} — ${branding.name}`,
  };
}

/**
 * Map live School Report Card data to normalized StudentReportDocumentData
 */
export async function mapStudentReportToDocumentData(
  studentId: string,
  termId: string,
  companyId: string,
  templateId: string = "student-report-classic"
): Promise<StudentReportDocumentData> {
  const reportData = await generateReportCard(studentId, termId, companyId);
  const branding = await extractCompanyBranding(companyId);

  const headTeacher = isValidObjectId(companyId)
    ? await prisma.headTeacher.findFirst({
        where: { companyId },
        include: { user: true },
      })
    : null;

  const studentRecord = await prisma.student.findUnique({
    where: { id: studentId },
    select: {
      gender: true,
      dateOfBirth: true,
      profilePicture: true,
      academicLevel: true,
    },
  });

  const results = reportData.subjects.map((sub, idx) => ({
    subject: sub.courseName,
    code: `SUB-0${idx + 1}`,
    assignmentsScore: sub.assignments,
    examScore: sub.exams,
    totalScore: sub.averageScore,
    grade: sub.letterGrade,
    description: sub.averageScore >= 80 ? "Excellent" : sub.averageScore >= 65 ? "Good" : "Satisfactory",
    teacherRemarks: sub.teacherComment || "Consistent engagement in coursework.",
  }));

  const maxMarks = (reportData.subjects.length || 1) * 100;
  const totalScoreMarks = reportData.subjects.reduce((sum, s) => sum + s.averageScore, 0);

  return {
    documentType: "STUDENT_REPORT",
    templateId,
    school: {
      ...branding,
      motto: branding.tagline || "Excellence in Education and Integrity",
      principalName: headTeacher?.user?.name || "The Principal",
    },
    student: {
      id: reportData.student.id,
      admissionNumber: reportData.student.admissionNumber,
      name: `${reportData.student.firstName} ${reportData.student.lastName}`,
      currentClass: reportData.student.currentClass,
      academicLevel: studentRecord?.academicLevel,
      gender: studentRecord?.gender ?? undefined,
      dob: studentRecord?.dateOfBirth ?? undefined,
      photoUrl: studentRecord?.profilePicture ?? undefined,
    },
    term: {
      id: reportData.term.id,
      name: reportData.term.name,
      year: reportData.term.year,
    },
    results,
    summary: {
      totalMarks: Math.round(totalScoreMarks),
      maxPossibleMarks: maxMarks,
      average: reportData.overallAverage,
      overallGrade: reportData.overallLetterGrade,
      classRank: reportData.classRank,
      attendance: {
        presentDays: reportData.attendance.present,
        absentDays: reportData.attendance.absent,
        totalDays: reportData.attendance.total,
        attendanceRate: reportData.attendance.total ? Math.round((reportData.attendance.present / reportData.attendance.total) * 100) : 0,
      },
      classTeacherComment: "Shows keen intellect and active academic participation.",
      principalComment: reportData.principalComment || "Commendable term result. Recommended to maintain this standard.",
    },
    signatures: {
      classTeacherSignature: "Class Teacher",
      principalSignature: headTeacher?.user?.name || "Headteacher / Principal",
      showGuardianAck: true,
    },
    footerText: `Official Academic Transcript — ${branding.name}`,
  };
}

/**
 * Map live StudentFeeRecord to InvoiceDocumentData
 */
export async function mapStudentFeeRecordToInvoiceData(
  recordId: string,
  companyId: string,
  templateId: string = "invoice-corporate"
): Promise<InvoiceDocumentData> {
  const record = await prisma.studentFeeRecord.findUnique({
    where: { id: recordId },
    include: {
      student: {
        include: {
          user: { select: { name: true, email: true, phone: true } },
          parent: { include: { user: { select: { name: true, email: true, phone: true } } } },
          StudentAcademicLevel: {
            include: {
              classRoom: true,
              academicLevel: true,
            },
          },
        },
      },
    },
  });

  if (!record) {
    throw new Error(`Student fee record not found: ${recordId}`);
  }

  const resolvedCompanyId = companyId || record.student.companyId || "default";
  const branding = await extractCompanyBranding(resolvedCompanyId);
  const student = record.student;

  const academicLevel =
    student.StudentAcademicLevel.find(
      (l) => l.year === record.academicYear && l.term === record.term
    ) ?? student.StudentAcademicLevel[0];

  const classroom = academicLevel?.classRoom?.name ?? student.currentClass ?? "General Class";

  const appliedItems = (record.appliedFeeItems || []) as Array<{
    name: string;
    description?: string;
    amount: number;
  }>;

  const items = appliedItems.length > 0
    ? appliedItems.map((item) => ({
        description: item.name + (item.description ? ` (${item.description})` : ""),
        quantity: 1,
        unitPrice: Number(item.amount) || 0,
        lineTotal: Number(item.amount) || 0,
      }))
    : [
        {
          description: `Tuition & School Levies (${record.term} - ${record.academicYear})`,
          quantity: 1,
          unitPrice: Number(record.amountPaid) || 0,
          lineTotal: Number(record.amountPaid) || 0,
        },
      ];

  const grandTotal = items.reduce((sum, item) => sum + item.lineTotal, 0);
  const amountPaid = Number(record.amountPaid) || 0;
  const amountDue = grandTotal - amountPaid;

  const studentFullName = `${student.firstName} ${student.lastName}`.trim() || student.user?.name || "Student";
  const parentName = student.parent?.user?.name;

  return {
    documentType: "INVOICE",
    templateId,
    company: branding,
    invoiceNumber: record.invoiceNumber || `FEE-${record.id.slice(-6).toUpperCase()}`,
    issueDate: new Date().toISOString().slice(0, 10),
    dueDate: record.dueDate || new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
    status:
      amountDue <= 0
        ? "PAID"
        : amountPaid > 0
        ? "PARTIALLY_PAID"
        : "PENDING",
    orderReference: `${record.term} (${record.academicYear})`,
    customer: {
      name: studentFullName,
      email: student.user?.email || student.parent?.user?.email || student.contactEmail || undefined,
      phone: student.user?.phone || student.parent?.user?.phone || student.contactPhone || undefined,
      billingAddress: `Admission No: ${student.admissionNumber} • Class: ${classroom}${parentName ? ` • Guardian: ${parentName}` : ""}`,
    },
    items,
    subtotal: grandTotal,
    discountTotal: 0,
    taxTotal: 0,
    grandTotal,
    amountPaid,
    amountDue,
    notes: `Official School Fee Statement for ${record.term} (${record.academicYear}). All fees are payable according to institutional terms.`,
    terms: `Please ensure fees are settled before the due date. Quote Admission No. "${student.admissionNumber}" as your payment reference.`,
    footerText: `Official School Fee Assessment — ${branding.name}`,
  };
}

/**
 * Map live StudentFeeRecord payment transaction to ReceiptDocumentData
 */
export async function mapStudentFeePaymentToReceiptData(
  recordId: string,
  paymentId?: string,
  companyId?: string,
  templateId: string = "receipt-standard",
  isThermal: boolean = false,
  paperWidth: "58mm" | "80mm" = "80mm"
): Promise<ReceiptDocumentData> {
  const record = await prisma.studentFeeRecord.findUnique({
    where: { id: recordId },
    include: {
      student: {
        include: {
          user: { select: { name: true, email: true, phone: true } },
          parent: { include: { user: { select: { name: true, email: true, phone: true } } } },
        },
      },
    },
  });

  if (!record) {
    throw new Error(`Student fee record not found: ${recordId}`);
  }

  const resolvedCompanyId = companyId || record.student.companyId || "default";
  const branding = await extractCompanyBranding(resolvedCompanyId);
  const student = record.student;

  const payments = (record.payments || []) as any[];
  const payment = paymentId
    ? payments.find((p) => p.paymentId === paymentId)
    : payments[payments.length - 1];

  const appliedItems = (record.appliedFeeItems || []) as any[];
  const totalFeesDue = appliedItems.reduce((sum, item) => sum + (Number(item.amount) || 0), 0);
  const amountPaidForThisTransaction = payment ? Number(payment.amount) || 0 : Number(record.amountPaid) || 0;
  const balanceRemaining = totalFeesDue - (Number(record.amountPaid) || 0);

  const studentFullName = `${student.firstName} ${student.lastName}`.trim() || student.user?.name || "Student";

  return {
    documentType: "PAYMENT_RECEIPT",
    templateId,
    company: branding,
    receiptNumber: payment?.receiptNumber || payment?.paymentId || `RCP-${record.id.slice(-6).toUpperCase()}`,
    paymentDate: payment?.date || record.lastPaymentDate || new Date().toISOString().slice(0, 10),
    paymentMethod: payment?.method || "M-Pesa / Bank",
    transactionReference: payment?.receiptNumber || payment?.paymentId || "FEE-TRANS",
    invoiceReference: record.invoiceNumber || `FEE-${record.id.slice(-6).toUpperCase()}`,
    customer: {
      name: `${studentFullName} (Adm: ${student.admissionNumber})`,
      phone: student.user?.phone || student.contactPhone || undefined,
      email: student.user?.email || student.contactEmail || undefined,
    },
    items: [
      {
        description: `School Fee Payment (${record.term} - ${record.academicYear})`,
        quantity: 1,
        unitPrice: amountPaidForThisTransaction,
        lineTotal: amountPaidForThisTransaction,
      },
    ],
    amountPaid: amountPaidForThisTransaction,
    subtotal: amountPaidForThisTransaction,
    outstandingBalance: Math.max(0, balanceRemaining),
    cashierName: "School Bursar Desk",
    notes: `Fee payment credited for student ${studentFullName} (Adm: ${student.admissionNumber}). Term: ${record.term} ${record.academicYear}.`,
    isThermal,
    paperWidth,
    footerText: `Official School Fee Payment Receipt — ${branding.name}`,
  };
}

/**
 * Map a classroom/stream + term into a ranked Class Broadsheet / Merit List.
 * sourceId format handled by the engine: "<classroomId>:<termId>"
 */
export async function mapClassBroadsheetToDocumentData(
  classroomId: string,
  termId: string,
  companyId: string,
  templateId: string = "broadsheet-matrix"
): Promise<ClassBroadsheetDocumentData> {
  const [branding, classroom, term, headTeacher, cards] = await Promise.all([
    extractCompanyBranding(companyId),
    prisma.classroom.findFirst({
      where: { id: classroomId, companyId },
      select: {
        id: true,
        name: true,
        academicLevel: { select: { name: true } },
      },
    }),
    prisma.term.findFirst({
      where: { id: termId, companyId },
      select: { id: true, name: true, academicYear: { select: { name: true } } },
    }),
    isValidObjectId(companyId)
      ? prisma.headTeacher.findFirst({
          where: { companyId },
          include: { user: true },
        })
      : Promise.resolve(null),
    bulkGenerateReportCards(classroomId, termId, companyId),
  ]);

  if (!classroom) {
    throw new Error("Classroom / stream not found for this school");
  }
  if (!term) {
    throw new Error("Academic term not found for this school");
  }

  // Build stable subject columns (union of all subjects across students, alphabetical)
  const subjectNames = Array.from(
    new Set(cards.flatMap((c) => c.subjects.map((s) => s.courseName)))
  ).sort((a, b) => a.localeCompare(b));

  const usedCodes = new Set<string>();
  const subjectCodeByName = new Map<string, string>();
  subjectNames.forEach((name) => {
    // Short column header code, e.g. "Mathematics" -> "MAT", "Social Studies" -> "SOC"
    const base = name.replace(/[^A-Za-z]/g, "").slice(0, 3).toUpperCase() || "SUB";
    let code = base;
    let n = 2;
    while (usedCodes.has(code)) {
      code = `${base.slice(0, 2)}${n++}`;
    }
    usedCodes.add(code);
    subjectCodeByName.set(name, code);
  });

  const students: ClassBroadsheetStudentRow[] = cards.map((card) => {
    const scores: Record<string, number | null> = {};
    subjectNames.forEach((name) => {
      scores[subjectCodeByName.get(name)!] = null;
    });
    card.subjects.forEach((s) => {
      const code = subjectCodeByName.get(s.courseName);
      if (code) scores[code] = s.averageScore;
    });

    return {
      rank: card.classRank,
      studentId: card.student.id,
      admissionNumber: card.student.admissionNumber || "—",
      name: `${card.student.firstName} ${card.student.lastName}`.trim(),
      scores,
      totalMarks: Math.round(card.subjects.reduce((sum, s) => sum + (s.averageScore || 0), 0)),
      average: card.overallAverage,
      grade: card.overallLetterGrade,
      absences: card.totalAbsences || 0,
    };
  });

  const subjects: ClassBroadsheetSubject[] = subjectNames.map((name) => {
    const code = subjectCodeByName.get(name)!;
    const vals = students
      .map((s) => s.scores[code])
      .filter((v): v is number => typeof v === "number");
    const mean = vals.length ? Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 10) / 10 : 0;
    return {
      name,
      code,
      classMean: mean,
      highest: vals.length ? Math.max(...vals) : 0,
      lowest: vals.length ? Math.min(...vals) : 0,
      meanGrade: scoreToLetterGrade(mean),
    };
  });

  const averages = students.map((s) => s.average);
  const classMean = averages.length
    ? Math.round((averages.reduce((a, b) => a + b, 0) / averages.length) * 10) / 10
    : 0;

  const gradeOrder = ["A+", "A", "A-", "B+", "B", "B-", "C+", "C", "C-", "D+", "D", "E"];
  const gradeDistribution = gradeOrder.map((grade) => ({
    grade,
    count: students.filter((s) => s.grade === grade).length,
  }));

  return {
    documentType: "CLASS_BROADSHEET",
    templateId,
    school: {
      ...branding,
      motto: branding.tagline || "Excellence in Education and Integrity",
      principalName: headTeacher?.user?.name || "The Principal",
    },
    classroom: {
      id: classroom.id,
      name: classroom.name,
      academicLevel: classroom.academicLevel?.name,
    },
    term: {
      id: term.id,
      name: term.name,
      year: term.academicYear?.name ?? "—",
    },
    subjects,
    students,
    summary: {
      totalStudents: students.length,
      classMean,
      meanGrade: scoreToLetterGrade(classMean),
      highestAverage: averages.length ? Math.max(...averages) : 0,
      lowestAverage: averages.length ? Math.min(...averages) : 0,
      gradeDistribution,
    },
    generatedAt: new Date().toISOString(),
    footerText: `Official Academic Broadsheet — ${branding.name}`,
  };
}

/**
 * Format a Date object or ISO string to HH:MM (UTC)
 */
function formatUtcHHMM(dateVal: Date | string | null | undefined): string {
  if (!dateVal) return "08:00";
  try {
    const d = new Date(dateVal);
    if (isNaN(d.getTime())) return String(dateVal);
    const h = d.getUTCHours().toString().padStart(2, "0");
    const m = d.getUTCMinutes().toString().padStart(2, "0");
    return `${h}:${m}`;
  } catch {
    return "08:00";
  }
}

/**
 * Map Class/Educator/Level schedule into normalized ClassTimetableDocumentData
 * sourceId formats:
 *   - "class:<classroomId>" or simply "<classroomId>"
 *   - "level:<academicLevelId>"
 *   - "educator:<educatorId>"
 *   - "<academicLevelId>:<classroomId>"
 */
export async function mapClassTimetableToDocumentData(
  sourceId: string,
  companyId: string,
  templateId: string = "timetable-grid"
): Promise<ClassTimetableDocumentData> {
  const [branding, headTeacher] = await Promise.all([
    extractCompanyBranding(companyId),
    isValidObjectId(companyId)
      ? prisma.headTeacher.findFirst({
          where: { companyId },
          include: { user: true },
        })
      : Promise.resolve(null),
  ]);

  let targetType: "CLASSROOM" | "ACADEMIC_LEVEL" | "EDUCATOR" | "GENERAL" = "GENERAL";
  let targetName = "School Academic Schedule";
  let academicLevelName: string | undefined;
  let roomName: string | undefined;
  let educatorName: string | undefined;

  let whereFilter: Record<string, any> = { companyId };

  if (sourceId.startsWith("educator:")) {
    const educatorId = sourceId.replace("educator:", "");
    whereFilter = { companyId, educatorId };
    targetType = "EDUCATOR";
    const edu = await prisma.educator.findUnique({
      where: { id: educatorId },
      include: { user: true },
    });
    if (edu) {
      targetName = edu.user?.name ? `${edu.user.name}'s Schedule` : "Educator Schedule";
      educatorName = edu.user?.name ?? undefined;
    }
  } else if (sourceId.startsWith("level:")) {
    const academicLevelId = sourceId.replace("level:", "");
    whereFilter = { companyId, academicLevelId };
    targetType = "ACADEMIC_LEVEL";
    const level = await prisma.academicLevel.findUnique({ where: { id: academicLevelId } });
    if (level) {
      targetName = level.name;
      academicLevelName = level.name;
    }
  } else {
    // Classroom / Stream identifier (can be "class:<id>", "<levelId>:<classId>", or pure "<classId>")
    const rawClassId = sourceId.includes(":")
      ? sourceId.replace("class:", "").split(":").pop()!
      : sourceId;

    const classroom = await prisma.classroom.findFirst({
      where: { id: rawClassId, companyId },
      include: { academicLevel: true },
    });

    if (classroom) {
      whereFilter = { companyId, classroomId: classroom.id };
      targetType = "CLASSROOM";
      targetName = classroom.name;
      roomName = classroom.name;
      academicLevelName = classroom.academicLevel?.name;
    } else {
      // Fallback: check if rawClassId is an academic level
      const level = await prisma.academicLevel.findFirst({
        where: { id: rawClassId, companyId },
      });
      if (level) {
        whereFilter = { companyId, academicLevelId: level.id };
        targetType = "ACADEMIC_LEVEL";
        targetName = level.name;
        academicLevelName = level.name;
      }
    }
  }

  const rawSchedules = await prisma.classSchedule.findMany({
    where: whereFilter,
    select: {
      id: true,
      dayOfWeek: true,
      startTime: true,
      endTime: true,
      topic: true,
      meetingLink: true,
      course: { select: { id: true, title: true, code: true } },
      classroom: { select: { id: true, name: true } },
      academicLevel: { select: { id: true, name: true } },
      educator: { select: { id: true, user: { select: { name: true } } } },
    },
    orderBy: { startTime: "asc" },
  });

  const DAY_ORDER: Record<string, number> = {
    Monday: 1, Tuesday: 2, Wednesday: 3, Thursday: 4, Friday: 5, Saturday: 6, Sunday: 7,
  };

  const sorted = [...rawSchedules].sort((a, b) => {
    const dayDiff = (DAY_ORDER[a.dayOfWeek] || 99) - (DAY_ORDER[b.dayOfWeek] || 99);
    if (dayDiff !== 0) return dayDiff;
    return new Date(a.startTime).getTime() - new Date(b.startTime).getTime();
  });

  const entries: ClassTimetableEntry[] = sorted.map((s) => ({
    id: s.id,
    dayOfWeek: s.dayOfWeek,
    startTime: formatUtcHHMM(s.startTime),
    endTime: formatUtcHHMM(s.endTime),
    courseTitle: s.course.title,
    courseCode: s.course.code || undefined,
    educatorName: s.educator?.user?.name || undefined,
    roomName: s.classroom?.name || undefined,
    topic: s.topic || undefined,
    meetingLink: s.meetingLink || undefined,
  }));

  const distinctDays = Array.from(new Set(entries.map((e) => e.dayOfWeek)));
  const distinctSlots = Array.from(new Set(entries.map((e) => `${e.startTime} - ${e.endTime}`)));
  distinctSlots.sort((a, b) => a.localeCompare(b));

  const startTimes = entries.map((e) => e.startTime).sort();
  const endTimes = entries.map((e) => e.endTime).sort();
  const uniqueSubjects = new Set(entries.map((e) => e.courseTitle)).size;

  return {
    documentType: "CLASS_TIMETABLE",
    templateId,
    school: {
      ...branding,
      motto: branding.tagline || "Excellence in Education and Integrity",
      principalName: headTeacher?.user?.name || "The Principal",
    },
    scheduleFor: {
      type: targetType,
      name: targetName,
      academicLevel: academicLevelName,
      roomName,
      educatorName,
    },
    days: distinctDays.length > 0 ? distinctDays : ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"],
    timeSlots: distinctSlots,
    entries,
    summary: {
      totalLessons: entries.length,
      activeDays: distinctDays.length,
      uniqueSubjects,
      earliestStart: startTimes[0] || "08:00",
      latestEnd: endTimes[endTimes.length - 1] || "16:30",
    },
    generatedAt: new Date().toISOString(),
    footerText: `Official Academic Timetable — ${branding.name}`,
  };
}

/**
 * Maps Customer Ledger, Invoices, and Payments into a Statement of Account Document
 */
export async function mapCustomerStatementToDocumentData(
  customerId: string,
  companyId: string,
  templateId = "statement-standard",
  startDateStr?: string,
  endDateStr?: string
): Promise<StatementDocumentData> {
  const branding = await extractCompanyBranding(companyId);

  // 1. Resolve Customer Information (from Client or Consumer or Invoice)
  let customerName = "Valued Customer";
  let customerEmail: string | undefined;
  let customerPhone: string | undefined;
  let billingAddress: string | undefined;
  let accountId: string | undefined = customerId;
  let taxId: string | undefined;

  // Try Client lookup
  const client = await prisma.client.findFirst({
    where: { id: customerId },
    include: { user: true },
  });

  if (client?.user) {
    customerName = client.user.name || "Client";
    customerEmail = client.user.email || undefined;
    customerPhone = client.user.phone || undefined;
    accountId = `ACC-CL-${client.id.slice(-6).toUpperCase()}`;
  } else {
    // Try Consumer lookup
    const consumer = await prisma.consumer.findFirst({
      where: { id: customerId },
      include: { user: true },
    });
    if (consumer) {
      customerName = consumer.user?.name || (consumer as any).name || "Consumer";
      customerEmail = consumer.user?.email || (consumer as any).email || undefined;
      customerPhone = consumer.user?.phone || (consumer as any).phone || undefined;
      accountId = `ACC-CN-${consumer.id.slice(-6).toUpperCase()}`;
    }
  }

  // 2. Resolve Invoices for this customer
  const invoices = await prisma.invoice.findMany({
    where: {
      companyId,
      OR: [{ clientId: customerId }, { consumerId: customerId }, { id: customerId }],
    },
    orderBy: { issueDate: "asc" },
  });

  // Fallback customer details from invoice if client profile was sparse
  if (invoices.length > 0 && customerName === "Valued Customer") {
    const firstInv = invoices[0];
    customerName = firstInv.customerName || customerName;
    customerEmail = firstInv.customerEmail || customerEmail;
    customerPhone = firstInv.customerPhone || customerPhone;
  }

  // 3. Date Window Handling
  const now = new Date();
  const defaultStart = new Date(now.getFullYear(), now.getMonth() - 3, 1); // 3 months ago
  const startDate = startDateStr ? new Date(startDateStr) : defaultStart;
  const endDate = endDateStr ? new Date(endDateStr) : now;

  let openingBalance = 0;
  const rawTransactions: {
    date: Date;
    type: "INVOICE" | "PAYMENT" | "CREDIT_NOTE" | "DEBIT_NOTE" | "OPENING_BALANCE";
    reference: string;
    description: string;
    dueDate?: string;
    amount: number;
    payment: number;
  }[] = [];

  let invoicedTotal = 0;
  let paidTotal = 0;

  // 4. Aging Buckets accumulator
  const aging: StatementAgingBuckets = {
    current: 0,
    days30: 0,
    days60: 0,
    days90: 0,
    days90Plus: 0,
    totalDue: 0,
  };

  for (const inv of invoices) {
    const invDate = new Date(inv.issueDate);
    const dueDate = new Date(inv.dueDate);
    const invTotal = Number(inv.amount || 0);
    const invAmountDue = Number(inv.amountDue ?? invTotal);
    const invPaidAmount = Math.max(0, invTotal - invAmountDue);

    // If invoice is before statement start period, compute prior opening balance
    if (invDate < startDate) {
      openingBalance += Math.max(0, invAmountDue);
    } else if (invDate <= endDate) {
      invoicedTotal += invTotal;
      rawTransactions.push({
        date: invDate,
        type: "INVOICE",
        reference: inv.invoiceNumber,
        description: inv.notes || `Invoice ${inv.invoiceNumber}`,
        dueDate: dueDate.toISOString(),
        amount: invTotal,
        payment: 0,
      });

      if (invPaidAmount > 0) {
        paidTotal += invPaidAmount;
        rawTransactions.push({
          date: new Date(inv.updatedAt || invDate),
          type: "PAYMENT",
          reference: `PAY-${inv.invoiceNumber}`,
          description: `Payment credited against ${inv.invoiceNumber}`,
          amount: 0,
          payment: invPaidAmount,
        });
      }
    }

    // Aging analysis based on outstanding balance as of statement date
    const unpaidBalance = Number(inv.amountDue || 0);
    if (unpaidBalance > 0 && inv.status !== "PAID" && inv.status !== "CANCELLED") {
      const daysOverdue = Math.floor((endDate.getTime() - dueDate.getTime()) / (1000 * 60 * 60 * 24));
      aging.totalDue += unpaidBalance;

      if (daysOverdue <= 0) {
        aging.current += unpaidBalance;
      } else if (daysOverdue <= 30) {
        aging.days30 += unpaidBalance;
      } else if (daysOverdue <= 60) {
        aging.days60 += unpaidBalance;
      } else if (daysOverdue <= 90) {
        aging.days90 += unpaidBalance;
      } else {
        aging.days90Plus += unpaidBalance;
      }
    }
  }

  // Sort transactions chronologically
  rawTransactions.sort((a, b) => a.date.getTime() - b.date.getTime());

  // Compute running balance
  let currentRunningBalance = openingBalance;
  const transactions: StatementTransaction[] = [];

  if (openingBalance > 0 || rawTransactions.length === 0) {
    transactions.push({
      date: startDate.toISOString().split("T")[0],
      type: "OPENING_BALANCE",
      reference: "BAL-FWD",
      description: "Balance brought forward",
      amount: openingBalance,
      payment: 0,
      balance: openingBalance,
    });
  }

  for (const t of rawTransactions) {
    currentRunningBalance = currentRunningBalance + t.amount - t.payment;
    transactions.push({
      date: t.date.toISOString().split("T")[0],
      type: t.type,
      reference: t.reference,
      description: t.description,
      dueDate: t.dueDate ? t.dueDate.split("T")[0] : undefined,
      amount: t.amount,
      payment: t.payment,
      balance: currentRunningBalance,
    });
  }

  const closingBalance = currentRunningBalance;
  const statementNumber = `SOA-${new Date().getFullYear()}-${customerId.slice(-6).toUpperCase()}`;

  return {
    documentType: "STATEMENT",
    templateId,
    company: branding,
    statementNumber,
    statementDate: endDate.toISOString().split("T")[0],
    startDate: startDate.toISOString().split("T")[0],
    endDate: endDate.toISOString().split("T")[0],
    customer: {
      name: customerName,
      email: customerEmail,
      phone: customerPhone,
      billingAddress,
      accountId,
      taxId,
    },
    openingBalance,
    invoicedTotal,
    paidTotal,
    closingBalance,
    aging,
    transactions,
    paymentInstructions: `Please quote reference ${statementNumber} or Account ${accountId || ""} for all bank wire or M-Pesa remittances.`,
    footerText: `Official Statement of Account — ${branding.name}`,
  };
}

/**
 * Maps Student record into a normalized CertificateDocumentData
 */
export async function mapCertificateToDocumentData(
  studentId: string,
  companyId: string,
  templateId = "certificate-classic"
): Promise<CertificateDocumentData> {
  // Check Online Course Certificate first
  const courseCert = await prisma.courseCertificate
    .findFirst({
      where: { id: studentId, companyId, AND: isUnset("revokedAt") },
    })
    .catch(() => null);

  if (courseCert) {
    const [branding, course] = await Promise.all([
      extractCompanyBranding(companyId),
      prisma.course.findFirst({
        where: { id: courseCert.courseId, companyId },
        include: {
          CourseEducatorAssignment: {
            include: { educator: { include: { user: { select: { name: true } } } } },
            take: 1,
          },
        },
      }),
    ]);

    const instructorName =
      course?.CourseEducatorAssignment?.[0]?.educator?.user?.name || "Course Instructor";
    const yearStr = String(courseCert.issuedAt.getFullYear());

    return {
      documentType: "CERTIFICATE",
      templateId,
      school: {
        ...branding,
        motto: branding.tagline || "Excellence in Online Learning",
        principalName: instructorName,
      },
      certificateNumber: courseCert.certificateNo,
      issueDate: courseCert.issuedAt.toISOString().split("T")[0],
      recipient: {
        id: courseCert.userId || courseCert.id,
        name: courseCert.recipientName,
        admissionNumber: courseCert.certificateNo,
        className: courseCert.courseTitle,
        academicYear: yearStr,
      },
      awardTitle: "CERTIFICATE OF COURSE COMPLETION",
      achievementCitation: `For successfully completing all curriculum requirements of "${courseCert.courseTitle}" at ${branding.name}.`,
      category: "Online Course Completion",
      signatoryLeft: {
        name: instructorName,
        title: "Lead Course Instructor",
      },
      signatoryRight: {
        name: branding.name,
        title: "Academy Director",
      },
      verificationUrl: await learnerUrl(companyId, `/courses/verify?number=${courseCert.certificateNo}`),
      footerText: `Official Digital Credential — ${branding.name}`,
    };
  }

  const [branding, student, headTeacher] = await Promise.all([
    extractCompanyBranding(companyId),
    prisma.student.findFirst({
      where: { id: studentId },
      include: {
        user: true,
        StudentAcademicLevel: {
          include: {
            classRoom: true,
            academicLevel: true,
          },
        },
      },
    }),
    isValidObjectId(companyId)
      ? prisma.headTeacher.findFirst({
          where: { companyId },
          include: { user: true },
        })
      : Promise.resolve(null),
  ]);

  const studentFullName = student
    ? `${student.firstName || ""} ${student.lastName || ""}`.trim() || student.user?.name || "Honoured Student"
    : "Honoured Student";
  const admissionNo = student?.admissionNumber || `ADM-${studentId.slice(-5).toUpperCase()}`;
  const latestLevel = student?.StudentAcademicLevel?.[0];
  const className =
    latestLevel?.classRoom?.name ||
    latestLevel?.academicLevel?.name ||
    student?.currentClass ||
    "Senior Class";
  const yearStr = new Date().getFullYear().toString();
  const certNum = `CERT-${yearStr}-${admissionNo.replace(/[^A-Za-z0-9]/g, "").slice(-6).toUpperCase()}`;

  return {
    documentType: "CERTIFICATE",
    templateId,
    school: {
      ...branding,
      motto: branding.tagline || "Excellence, Virtue & Leadership",
      principalName: headTeacher?.user?.name || "Principal",
    },
    certificateNumber: certNum,
    issueDate: new Date().toISOString().split("T")[0],
    recipient: {
      id: studentId,
      name: studentFullName,
      admissionNumber: admissionNo,
      className,
      academicYear: yearStr,
    },
    awardTitle: "CERTIFICATE OF ACADEMIC EXCELLENCE",
    achievementCitation:
      "For demonstrating exemplary scholastic distinction, intellectual curiosity, and outstanding character throughout the academic session.",
    category: "Academic Honours",
    signatoryLeft: {
      name: "Class Facilitator",
      title: "Dean of Studies / Class Teacher",
    },
    signatoryRight: {
      name: headTeacher?.user?.name || "The Principal",
      title: "Principal / Head of Institution",
    },
    verificationUrl: `https://salesmanpro.com/verify/certificate/${certNum}`,
    footerText: `Official Institutional Award — ${branding.name}`,
  };
}


