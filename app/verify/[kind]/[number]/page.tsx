/**
 * Public Document Verification Page
 * Target of the QR codes embedded in every generated PDF:
 *   https://salesmanpro.store/verify/<kind>/<documentNumber>
 * Looks up the GeneratedDocumentLog audit trail and confirms authenticity
 * without exposing financial details.
 */
import prisma from "@/server/db/prismadb";

export const dynamic = "force-dynamic";

const KIND_LABELS: Record<string, string> = {
  invoice: "Invoice",
  creative: "Invoice",
  pos: "Sales Document",
  quote: "Quotation",
  proposal: "Quotation",
  "creative-proposal": "Quotation",
  receipt: "Receipt",
  voucher: "Payment Voucher",
  po: "Purchase Order",
  report: "Report Card",
  fee: "School Fee Document",
  statement: "Statement of Account",
  soa: "Statement of Account",
};

const TYPE_LABELS: Record<string, string> = {
  INVOICE: "Invoice",
  PROFORMA_INVOICE: "Proforma Invoice",
  CREDIT_NOTE: "Credit Note",
  DEBIT_NOTE: "Debit Note",
  DELIVERY_NOTE: "Delivery Note",
  QUOTATION: "Quotation",
  PURCHASE_ORDER: "Purchase Order",
  SALES_RECEIPT: "Sales Receipt",
  PAYMENT_RECEIPT: "Payment Receipt",
  STUDENT_REPORT: "Student Report Card",
  STUDENT_FEE_INVOICE: "Student Fee Invoice",
  STUDENT_FEE_RECEIPT: "Student Fee Receipt",
  CLASS_BROADSHEET: "Class Broadsheet",
  CLASS_TIMETABLE: "Class Timetable",
  STATEMENT: "Statement of Account",
};

export default async function VerifyDocumentPage({
  params,
}: {
  params: Promise<{ kind: string; number: string }>;
}) {
  const { kind, number } = await params;
  const documentNumber = decodeURIComponent(number);

  let record: {
    documentType: string;
    documentNumber: string;
    createdAt: Date;
    company: { name: string | null } | null;
  } | null = null;

  try {
    record = (await prisma.generatedDocumentLog.findFirst({
      where: { documentNumber },
      orderBy: { createdAt: "asc" },
      select: {
        documentType: true,
        documentNumber: true,
        createdAt: true,
        company: { select: { name: true } },
      },
    })) as any;
  } catch {
    record = null;
  }

  const verified = !!record;
  const label = record
    ? TYPE_LABELS[record.documentType] || record.documentType
    : KIND_LABELS[kind] || "Document";

  return (
    <main className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
      <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl shadow-sm p-8">
        <p className="text-[10px] font-semibold uppercase tracking-widest text-slate-500">
          SalesmanPro Document Verification
        </p>

        <div
          className={`mt-4 inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-semibold ${
            verified
              ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
              : "bg-amber-50 text-amber-700 border border-amber-200"
          }`}
        >
          <span>{verified ? "✓ Verified authentic" : "⚠ Not found"}</span>
        </div>

        <h1 className="mt-4 text-xl font-bold text-slate-900">{label}</h1>
        <p className="mt-1 font-mono text-sm text-slate-700 break-all">{documentNumber}</p>

        {verified && record ? (
          <dl className="mt-6 space-y-3 text-sm">
            <div className="flex justify-between border-b border-slate-100 pb-2">
              <dt className="text-slate-500">Issued by</dt>
              <dd className="font-medium text-slate-900 text-right">{record.company?.name || "—"}</dd>
            </div>
            <div className="flex justify-between border-b border-slate-100 pb-2">
              <dt className="text-slate-500">First generated</dt>
              <dd className="font-medium text-slate-900">
                {new Date(record.createdAt).toLocaleDateString("en-GB", {
                  day: "2-digit",
                  month: "short",
                  year: "numeric",
                })}
              </dd>
            </div>
          </dl>
        ) : (
          <p className="mt-6 text-sm text-slate-600">
            We could not find a document with this reference in the SalesmanPro registry. It may be a
            preview/sample, or it may not have been issued through SalesmanPro. Please confirm directly
            with the issuing business.
          </p>
        )}

        <p className="mt-8 text-[11px] text-slate-400">
          For your security, amounts and customer details are not shown on this page.
        </p>
      </div>
    </main>
  );
}

