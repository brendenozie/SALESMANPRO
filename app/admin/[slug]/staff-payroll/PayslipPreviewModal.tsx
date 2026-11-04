"use client";

import React, { useRef } from "react";
import {
  XMarkIcon,
  PrinterIcon,
  ArrowDownTrayIcon,
  BuildingOffice2Icon,
  ShieldCheckIcon,
} from "@heroicons/react/24/outline";

interface PayslipData {
  staff: string;
  id: string;
  base: number;
  bonus?: number;
  tax: number;
  net: number;
  status?: string;
  bankAccount?: string;
  bankCode?: string;
  department?: string;
  designation?: string;
  kraPin?: string;
  nssfNumber?: string;
  nhifNumber?: string;
  payPeriod?: string;
  companyName?: string;
}

interface PayslipPreviewProps {
  isOpen: boolean;
  onClose: () => void;
  data: PayslipData | null;
  companyName?: string;
}

export default function PayslipPreviewModal({
  isOpen,
  onClose,
  data,
  companyName = "SalesmanPro Enterprise",
}: PayslipPreviewProps) {
  const printRef = useRef<HTMLDivElement>(null);

  if (!isOpen || !data) return null;

  const currency = "KES";
  const baseSalary = Number(data.base) || 0;
  const bonus = Number(data.bonus) || 0;
  const grossPay = baseSalary + bonus;
  const payeTax = Number(data.tax) || Math.round(grossPay * 0.15);

  // Standard statutory computations (Kenyan Employment Act & Tax Schedule compliant)
  const nssf = Math.min(Math.round(grossPay * 0.06), 2160); // NSSF Tier I & II cap
  const shif = Math.round(grossPay * 0.0275); // Social Health Insurance Fund (2.75%)
  const housingLevy = Math.round(grossPay * 0.015); // Affordable Housing Levy (1.5%)
  const totalDeductions = payeTax + nssf + shif + housingLevy;
  const netPay = Math.max(grossPay - totalDeductions, Number(data.net) || 0);

  const currentDate = new Date();
  const payPeriod =
    data.payPeriod ||
    currentDate.toLocaleDateString("en-GB", { month: "long", year: "numeric" });
  const formattedDate = currentDate.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });

  const handlePrint = () => {
    window.print();
  };

  const handleDownload = () => {
    if (!printRef.current) return;
    const contents = printRef.current.innerHTML;
    const fullHtml = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>Payslip_${data.id}_${payPeriod.replace(/\s+/g, "_")}</title>
  <style>
    @page { size: A4 portrait; margin: 15mm; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif;
      color: #0f172a;
      background: #ffffff;
      padding: 24px;
      margin: 0;
      font-size: 12px;
      line-height: 1.4;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    table { width: 100%; border-collapse: collapse; }
    hr { border: none; border-top: 1px solid #e2e8f0; margin: 16px 0; }
  </style>
</head>
<body>
  ${contents}
</body>
</html>`;

    const blob = new Blob([fullHtml], { type: "text/html" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `Payslip_${data.id}_${payPeriod.replace(/\s+/g, "_")}.html`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div
      className="fixed inset-0 z-[110] flex items-center justify-center p-3 sm:p-4 bg-slate-950/80 backdrop-blur-sm animate-in fade-in duration-200"
      onClick={onClose}
    >
      {/* Exact Print Stylesheet */}
      <style jsx global>{`
        @media print {
          body * {
            visibility: hidden !important;
          }
          #active-printable-payslip,
          #active-printable-payslip * {
            visibility: visible !important;
          }
          #active-printable-payslip {
            position: fixed !important;
            left: 0 !important;
            top: 0 !important;
            width: 100% !important;
            margin: 0 auto !important;
            padding: 12mm !important;
            background: #ffffff !important;
            color: #0f172a !important;
            box-shadow: none !important;
            border: none !important;
            border-radius: 0 !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          @page {
            size: A4 portrait;
            margin: 10mm;
          }
        }
      `}</style>

      <div
        className="relative w-full max-w-3xl max-h-[92vh] flex flex-col bg-white rounded-xl shadow-2xl border border-slate-200 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Control Bar */}
        <div className="flex items-center justify-between px-5 py-3 border-b border-slate-200 bg-slate-50 shrink-0">
          <div className="flex items-center gap-2">
            <span className="p-1.5 rounded-lg bg-slate-200 text-slate-800">
              <BuildingOffice2Icon className="w-4 h-4" />
            </span>
            <div>
              <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                Official Staff Earnings Statement
              </h3>
              <p className="text-[11px] font-mono text-slate-500">
                Period: {payPeriod} &bull; Ref: {data.id}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition"
            >
              <PrinterIcon className="w-4 h-4" />
              <span>Print A4</span>
            </button>
            <button
              onClick={handleDownload}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 hover:bg-slate-100 text-slate-700 text-xs font-semibold transition"
            >
              <ArrowDownTrayIcon className="w-4 h-4" />
              <span>Export HTML</span>
            </button>
            <button
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-slate-800 rounded-lg transition ml-2"
              title="Close"
            >
              <XMarkIcon className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Printable Document Canvas */}
        <div className="overflow-y-auto p-4 sm:p-6 bg-slate-100/70 flex justify-center">
          <div
            id="active-printable-payslip"
            ref={printRef}
            className="w-full max-w-[700px] bg-white p-8 rounded-lg shadow-sm border border-slate-200 text-xs leading-relaxed text-slate-900"
          >
            {/* Header: Company Letterhead */}
            <div className="flex justify-between items-start pb-5 border-b-2 border-slate-900">
              <div>
                <h1 className="text-xl font-bold uppercase tracking-tight text-slate-900">
                  {companyName}
                </h1>
                <p className="text-xs text-slate-600 mt-0.5">
                  Human Resources & Staff Payroll Administration
                </p>
                <div className="mt-2 inline-block px-3 py-0.5 rounded-full bg-slate-100 text-slate-800 text-[10px] font-bold uppercase tracking-wider border border-slate-200">
                  Confidential Pay Advice & Remittance Slip
                </div>
              </div>

              <div className="text-right">
                <div className="text-2xl font-black uppercase text-slate-900">PAYSLIP</div>
                <div className="text-xs font-bold text-slate-600 mt-1">Period: {payPeriod}</div>
                <div className="text-[11px] text-slate-500 mt-0.5">Issue Date: {formattedDate}</div>
              </div>
            </div>

            {/* Employee Information: 4-Column Grid (Reference Benchmark Layout) */}
            <div className="my-5 grid grid-cols-2 sm:grid-cols-4 gap-3 p-4 rounded-lg bg-slate-50 border border-slate-200 text-xs">
              <div>
                <span className="text-[10px] uppercase font-bold text-slate-500 block">
                  Employee Name
                </span>
                <span className="font-bold text-slate-900 text-sm mt-0.5 block">{data.staff}</span>
              </div>
              <div>
                <span className="text-[10px] uppercase font-bold text-slate-500 block">
                  Staff / Payroll No
                </span>
                <span className="font-mono font-bold text-slate-900 text-sm mt-0.5 block">
                  {data.id}
                </span>
              </div>
              <div>
                <span className="text-[10px] uppercase font-bold text-slate-500 block">
                  Designation / Role
                </span>
                <span className="font-semibold text-slate-900 mt-0.5 block">
                  {data.designation || "Teaching / Support Staff"}
                </span>
              </div>
              <div>
                <span className="text-[10px] uppercase font-bold text-slate-500 block">
                  Bank Settlement
                </span>
                <span className="font-mono text-[11px] text-slate-800 mt-0.5 block">
                  {data.bankAccount && data.bankCode
                    ? `${data.bankCode} • ${data.bankAccount}`
                    : "EFT / Direct Transfer"}
                </span>
              </div>
            </div>

            {/* Dual Column: Earnings vs Statutory Deductions */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-5">
              {/* Earnings Table */}
              <div className="border border-slate-200 rounded-lg overflow-hidden flex flex-col justify-between">
                <div>
                  <div className="bg-slate-100 px-3 py-2 border-b border-slate-200 font-bold text-slate-800 uppercase tracking-wider text-[11px] flex justify-between">
                    <span>Gross Earnings</span>
                    <span>Amount ({currency})</span>
                  </div>
                  <table className="w-full text-xs">
                    <tbody className="divide-y divide-slate-100">
                      <tr>
                        <td className="py-2 px-3 text-slate-700">Basic Monthly Salary</td>
                        <td className="py-2 px-3 text-right font-mono font-semibold text-slate-900">
                          {baseSalary.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                        </td>
                      </tr>
                      {bonus > 0 && (
                        <tr>
                          <td className="py-2 px-3 text-slate-700">Performance Allowance / Bonus</td>
                          <td className="py-2 px-3 text-right font-mono font-semibold text-emerald-700">
                            +{bonus.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                          </td>
                        </tr>
                      )}
                      <tr>
                        <td className="py-2 px-3 text-slate-500 italic">House & Commuter Relief</td>
                        <td className="py-2 px-3 text-right font-mono text-slate-500">Included</td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                <div className="bg-slate-50 px-3 py-2.5 border-t border-slate-200 flex justify-between font-bold text-slate-900 text-xs">
                  <span>Gross Taxable Earnings</span>
                  <span className="font-mono">
                    {currency} {grossPay.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                  </span>
                </div>
              </div>

              {/* Deductions Table */}
              <div className="border border-slate-200 rounded-lg overflow-hidden flex flex-col justify-between">
                <div>
                  <div className="bg-slate-100 px-3 py-2 border-b border-slate-200 font-bold text-slate-800 uppercase tracking-wider text-[11px] flex justify-between">
                    <span>Statutory Deductions</span>
                    <span>Amount ({currency})</span>
                  </div>
                  <table className="w-full text-xs">
                    <tbody className="divide-y divide-slate-100">
                      <tr>
                        <td className="py-2 px-3 text-slate-700">PAYE Income Tax Withholding</td>
                        <td className="py-2 px-3 text-right font-mono font-medium text-slate-900">
                          {payeTax.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                        </td>
                      </tr>
                      <tr>
                        <td className="py-2 px-3 text-slate-700">NSSF Pension (Tier I & II)</td>
                        <td className="py-2 px-3 text-right font-mono font-medium text-slate-900">
                          {nssf.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                        </td>
                      </tr>
                      <tr>
                        <td className="py-2 px-3 text-slate-700">SHIF / NHIF Healthcare (2.75%)</td>
                        <td className="py-2 px-3 text-right font-mono font-medium text-slate-900">
                          {shif.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                        </td>
                      </tr>
                      <tr>
                        <td className="py-2 px-3 text-slate-700">Affordable Housing Levy (1.5%)</td>
                        <td className="py-2 px-3 text-right font-mono font-medium text-slate-900">
                          {housingLevy.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                <div className="bg-slate-50 px-3 py-2.5 border-t border-slate-200 flex justify-between font-bold text-rose-700 text-xs">
                  <span>Total Deductions</span>
                  <span className="font-mono">
                    -{currency} {totalDeductions.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                  </span>
                </div>
              </div>
            </div>

            {/* Net Pay Card (Professional & Restrained) */}
            <div className="p-4 rounded-lg bg-slate-900 text-white flex flex-col sm:flex-row justify-between items-center gap-3 mb-6">
              <div>
                <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider block">
                  Net Take-Home Pay
                </span>
                <span className="text-xs text-slate-300">
                  Electronic transfer authorized to nominated employee bank account.
                </span>
              </div>
              <div className="text-right">
                <span className="text-2xl font-black font-mono tracking-tight">
                  {currency} {netPay.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                </span>
              </div>
            </div>

            {/* Dual Authorization Signatures & Official Stamp */}
            <div className="pt-4 border-t border-slate-200">
              <div className="grid grid-cols-3 gap-6 text-center text-slate-500 text-[11px]">
                <div>
                  <div className="border-b border-slate-400 pb-8 mb-1"></div>
                  <span className="font-semibold text-slate-700 block">Prepared By</span>
                  <span className="text-[10px] text-slate-500">Payroll Officer</span>
                </div>
                <div>
                  <div className="border-b border-slate-400 pb-8 mb-1"></div>
                  <span className="font-semibold text-slate-700 block">Authorized By</span>
                  <span className="text-[10px] text-slate-500">Finance Controller / Bursar</span>
                </div>
                <div>
                  <div className="border-b border-slate-400 pb-8 mb-1"></div>
                  <span className="font-semibold text-slate-700 block">Official Stamp & Seal</span>
                  <span className="text-[10px] text-slate-500">Institution Seal</span>
                </div>
              </div>
            </div>

            {/* Footer Disclaimer */}
            <div className="pt-6 mt-6 border-t border-slate-200 text-center text-[10px] text-slate-400">
              This is an official payroll advice document generated by {companyName}. Inquiries
              regarding tax relief or deductions should be directed to the Finance & Accounts office.
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
