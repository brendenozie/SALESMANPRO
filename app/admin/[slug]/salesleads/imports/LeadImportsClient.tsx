"use client";

import React, { useState, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Toaster, toast } from "react-hot-toast";
import {
  ArrowUpTrayIcon,
  DocumentArrowDownIcon,
  DocumentTextIcon,
  CheckCircleIcon,
  XCircleIcon,
  ExclamationTriangleIcon,
  ArrowPathIcon,
  UserGroupIcon,
  ChevronLeftIcon,
  SparklesIcon,
  ShieldCheckIcon,
  TableCellsIcon,
} from "@heroicons/react/24/outline";

interface Props {
  companyId: string;
  storeSlug: string;
  storeName: string;
}

interface ParsedPreviewRow {
  name: string;
  phone: string;
  email: string;
  city: string;
  businessType: string;
  channel: string;
  isValid: boolean;
  validationError?: string;
}

export default function LeadImportsClient({ companyId, storeSlug, storeName }: Props) {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [dragActive, setDragActive] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewRows, setPreviewRows] = useState<ParsedPreviewRow[]>([]);
  const [totalRowsCount, setTotalRowsCount] = useState<number>(0);
  const [isImporting, setIsImporting] = useState<boolean>(false);
  const [importResult, setImportResult] = useState<{
    total: number;
    created: number;
    updated: number;
    skipped: number;
    errors?: string[];
  } | null>(null);

  // 1. Download Sample CSV Template
  const handleDownloadTemplate = () => {
    const csvContent =
      "Name,Phone,Email,City,BusinessType,PreferredChannel,Stage,Tag\n" +
      "John Kamau,+254712345678,john.kamau@example.com,Nairobi,Retail Electronics,WHATSAPP,cold,VIP\n" +
      "Grace Wanjiku,0722000111,grace@boutique.co.ke,Mombasa,Fashion Boutique,SMS,warm,PromoLead\n" +
      "David Omondi,254733444555,david.omondi@tech.com,Kisumu,AgriTech Supplies,OMNICHANNEL,hot,Referral\n";

    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", `salesmanpro_leads_template_${storeSlug}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.success("Sample template downloaded!");
  };

  // 2. Parse file locally for instant pre-upload preview
  const handleFileChange = async (file: File) => {
    setSelectedFile(file);
    setImportResult(null);

    try {
      const text = await file.text();
      const parsed: ParsedPreviewRow[] = [];

      if (file.name.endsWith(".json")) {
        const json = JSON.parse(text);
        const arr = Array.isArray(json) ? json : [json];
        setTotalRowsCount(arr.length);
        arr.slice(0, 10).forEach((r: any) => {
          const rawPhone = r.phone || r.phoneNumber || r.mobile || "";
          const isValid = Boolean(rawPhone && rawPhone.length >= 9);
          parsed.push({
            name: r.name || `${r.firstName || ""} ${r.lastName || ""}`.trim() || "—",
            phone: rawPhone,
            email: r.email || "—",
            city: r.city || r.location || "—",
            businessType: r.businessType || r.category || "—",
            channel: (r.preferredChannel || r.channel || "WHATSAPP").toUpperCase(),
            isValid,
            validationError: isValid ? undefined : "Invalid or missing phone",
          });
        });
      } else {
        // Parse CSV/TSV
        const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
        if (lines.length < 2) {
          toast.error("File is empty or missing headers");
          return;
        }

        const delimiter = lines[0].includes("\t") ? "\t" : lines[0].includes(";") ? ";" : ",";
        const headers = lines[0].split(delimiter).map((h) => h.trim().toLowerCase().replace(/[^a-z0-9]/g, ""));

        setTotalRowsCount(lines.length - 1);

        for (let i = 1; i < Math.min(lines.length, 11); i++) {
          const cells = lines[i].split(delimiter).map((c) => c.replace(/^"|"$/g, "").trim());
          if (cells.length === 0 || (cells.length === 1 && !cells[0])) continue;

          let name = "—";
          let phone = "";
          let email = "—";
          let city = "—";
          let businessType = "—";
          let channel = "WHATSAPP";

          headers.forEach((h, idx) => {
            const val = cells[idx] || "";
            if (h.includes("name")) name = val;
            if (h.includes("phone") || h.includes("mobile") || h.includes("tel") || h.includes("contact")) phone = val;
            if (h.includes("mail")) email = val;
            if (h.includes("city") || h.includes("town") || h.includes("loc")) city = val;
            if (h.includes("business") || h.includes("category")) businessType = val;
            if (h.includes("channel")) channel = val.toUpperCase();
          });

          const isValid = Boolean(phone && phone.replace(/\D/g, "").length >= 8);

          parsed.push({
            name,
            phone,
            email,
            city,
            businessType,
            channel: channel || "WHATSAPP",
            isValid,
            validationError: isValid ? undefined : "Phone number missing or too short",
          });
        }
      }

      setPreviewRows(parsed);
      toast.success(`Loaded ${file.name} successfully! Review preview below.`);
    } catch (err: any) {
      toast.error("Failed to parse file: " + err.message);
    }
  };

  // Drag and drop handlers
  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setDragActive(true);
    } else if (e.type === "dragleave") {
      setDragActive(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleFileChange(e.dataTransfer.files[0]);
    }
  };

  // 3. Execute Server Import
  const handleExecuteImport = async () => {
    if (!selectedFile) {
      toast.error("Please select a file to import");
      return;
    }

    setIsImporting(true);
    try {
      const formData = new FormData();
      formData.append("file", selectedFile);
      formData.append("companyId", companyId);

      const res = await fetch("/api/admin/leads/import", {
        method: "POST",
        body: formData,
      });

      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || json.message || "Bulk import failed");
      }

      setImportResult(json.data);
      toast.success(
        `Import completed! Created ${json.data.created} new leads, updated ${json.data.updated}.`
      );
    } catch (err: any) {
      toast.error(err.message || "Error executing import");
    } finally {
      setIsImporting(false);
    }
  };

  return (
    <main className="min-h-screen bg-slate-50 dark:bg-[#07090e] text-slate-900 dark:text-slate-100 p-4 md:p-8 font-sans">
      <Toaster position="top-right" />

      <div className="max-w-5xl mx-auto space-y-8">
        {/* Navigation & Header */}
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
          <div>
            <div className="flex items-center gap-2 mb-1 text-xs">
              <Link
                href={`/admin/${storeSlug}/salesleads`}
                className="font-bold text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1"
              >
                <ChevronLeftIcon className="w-3.5 h-3.5" />
                Back to Leads CRM
              </Link>
              <span className="text-slate-400">/</span>
              <span className="text-slate-500 font-semibold">Bulk Lead Import</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-slate-900 dark:text-white flex items-center gap-3">
              <ArrowUpTrayIcon className="w-7 h-7 text-indigo-600 dark:text-indigo-400" />
              Import Customer Leads
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
              Upload existing customer databases from CSV, Excel, or JSON. All records will be securely scoped to{" "}
              <strong className="text-slate-900 dark:text-white">{storeName}</strong>.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handleDownloadTemplate}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-850 transition shadow-sm"
            >
              <DocumentArrowDownIcon className="w-4 h-4 text-indigo-500" />
              <span>Download CSV Template</span>
            </button>
          </div>
        </div>

        {/* Store Isolation Guarantee Badge */}
        <div className="p-4 rounded-2xl bg-indigo-50/60 dark:bg-indigo-950/40 border border-indigo-200/80 dark:border-indigo-800 flex items-start gap-3">
          <div className="p-2 rounded-xl bg-indigo-600 text-white shrink-0 mt-0.5">
            <ShieldCheckIcon className="w-5 h-5" />
          </div>
          <div className="text-xs leading-relaxed">
            <span className="font-bold text-indigo-950 dark:text-indigo-200 block">
              Multi-Tenant Isolation Enforced
            </span>
            <span className="text-indigo-900/80 dark:text-indigo-300">
              Leads imported on this screen will be attached directly to{" "}
              <strong>{storeName}</strong> (<code className="font-mono text-[11px]">{companyId}</code>).
              Your customer data remains private and will never be shared with other stores or merchants.
            </span>
          </div>
        </div>

        {/* Upload Zone */}
        <div
          onDragEnter={handleDrag}
          onDragLeave={handleDrag}
          onDragOver={handleDrag}
          onDrop={handleDrop}
          onClick={() => fileInputRef.current?.click()}
          className={`border-2 border-dashed rounded-3xl p-8 sm:p-12 text-center cursor-pointer transition-all flex flex-col items-center justify-center ${
            dragActive
              ? "border-indigo-600 bg-indigo-50/50 dark:bg-indigo-950/30 scale-[1.01]"
              : "border-slate-300 dark:border-slate-800 hover:border-indigo-500/80 bg-white dark:bg-slate-900/40"
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,.tsv,.json,.txt"
            onChange={(e) => {
              if (e.target.files && e.target.files[0]) {
                handleFileChange(e.target.files[0]);
              }
            }}
            className="hidden"
          />

          <div className="w-14 h-14 rounded-2xl bg-indigo-50 dark:bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center mb-4">
            <ArrowUpTrayIcon className="w-7 h-7" />
          </div>

          <h3 className="text-base font-bold text-slate-900 dark:text-white mb-1">
            {selectedFile ? selectedFile.name : "Choose a CSV or JSON file to upload"}
          </h3>
          <p className="text-xs text-slate-500 max-w-sm">
            Drag and drop your spreadsheet here or click to browse. Supports UTF-8 CSV, TSV, and JSON formats up to 25MB.
          </p>

          {selectedFile && (
            <div className="mt-4 inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-semibold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
              <CheckCircleIcon className="w-4 h-4" />
              <span>Ready: {(selectedFile.size / 1024).toFixed(1)} KB ({totalRowsCount} rows)</span>
            </div>
          )}
        </div>

        {/* Results Card if Completed */}
        {importResult && (
          <div className="p-6 rounded-3xl bg-emerald-50/60 dark:bg-emerald-950/30 border border-emerald-500/30 space-y-4">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-emerald-500 text-white">
                <CheckCircleIcon className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">Import Completed Successfully</h3>
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  Customer records have been committed to your store CRM database.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-3 rounded-2xl bg-white dark:bg-slate-900 border border-emerald-500/20 text-center">
                <span className="text-[10px] uppercase font-bold text-slate-500 block">Total In File</span>
                <span className="text-xl font-black text-slate-900 dark:text-white">{importResult.total}</span>
              </div>
              <div className="p-3 rounded-2xl bg-white dark:bg-slate-900 border border-emerald-500/20 text-center">
                <span className="text-[10px] uppercase font-bold text-emerald-600 block">Newly Created</span>
                <span className="text-xl font-black text-emerald-600">{importResult.created}</span>
              </div>
              <div className="p-3 rounded-2xl bg-white dark:bg-slate-900 border border-emerald-500/20 text-center">
                <span className="text-[10px] uppercase font-bold text-indigo-600 block">Updated Existing</span>
                <span className="text-xl font-black text-indigo-600">{importResult.updated}</span>
              </div>
              <div className="p-3 rounded-2xl bg-white dark:bg-slate-900 border border-emerald-500/20 text-center">
                <span className="text-[10px] uppercase font-bold text-amber-600 block">Skipped / Invalid</span>
                <span className="text-xl font-black text-amber-600">{importResult.skipped}</span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <Link
                href={`/admin/${storeSlug}/salesleads`}
                className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold shadow-md transition"
              >
                View Leads in CRM →
              </Link>
              <button
                onClick={() => {
                  setSelectedFile(null);
                  setPreviewRows([]);
                  setImportResult(null);
                }}
                className="px-4 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 text-xs font-bold hover:bg-slate-50 dark:hover:bg-slate-800 transition"
              >
                Import Another File
              </button>
            </div>
          </div>
        )}

        {/* Live File Preview Table */}
        {previewRows.length > 0 && !importResult && (
          <div className="bg-white dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-sm space-y-4">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <TableCellsIcon className="w-4 h-4 text-indigo-500" />
                  File Preview (First {previewRows.length} of {totalRowsCount} rows)
                </h3>
                <p className="text-xs text-slate-500">
                  Verify column mapping and formatting before committing to the database.
                </p>
              </div>

              <button
                onClick={handleExecuteImport}
                disabled={isImporting}
                className="w-full sm:w-auto px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs shadow-md transition-all flex items-center justify-center gap-2 disabled:opacity-50"
              >
                {isImporting ? (
                  <>
                    <ArrowPathIcon className="w-4 h-4 animate-spin" />
                    <span>Importing {totalRowsCount} Leads...</span>
                  </>
                ) : (
                  <>
                    <CheckCircleIcon className="w-4 h-4" />
                    <span>Commit & Import {totalRowsCount} Leads</span>
                  </>
                )}
              </button>
            </div>

            <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-2xl">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-800 text-slate-500 font-bold uppercase tracking-wider">
                    <th className="py-2.5 px-3">#</th>
                    <th className="py-2.5 px-3">Name</th>
                    <th className="py-2.5 px-3">Phone</th>
                    <th className="py-2.5 px-3">Email</th>
                    <th className="py-2.5 px-3">City</th>
                    <th className="py-2.5 px-3">Business</th>
                    <th className="py-2.5 px-3">Channel</th>
                    <th className="py-2.5 px-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                  {previewRows.map((row, idx) => (
                    <tr key={idx} className="hover:bg-slate-50 dark:hover:bg-slate-850/40">
                      <td className="py-2.5 px-3 text-slate-400">{idx + 1}</td>
                      <td className="py-2.5 px-3 font-bold text-slate-900 dark:text-white">{row.name}</td>
                      <td className="py-2.5 px-3 font-mono font-medium text-slate-800 dark:text-slate-200">
                        {row.phone}
                      </td>
                      <td className="py-2.5 px-3 text-slate-500">{row.email}</td>
                      <td className="py-2.5 px-3 text-slate-500">{row.city}</td>
                      <td className="py-2.5 px-3 text-slate-500">{row.businessType}</td>
                      <td className="py-2.5 px-3">
                        <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300">
                          {row.channel}
                        </span>
                      </td>
                      <td className="py-2.5 px-3">
                        {row.isValid ? (
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
                            <CheckCircleIcon className="w-3.5 h-3.5" />
                            Valid
                          </span>
                        ) : (
                          <span
                            className="inline-flex items-center gap-1 text-[10px] font-bold text-rose-500"
                            title={row.validationError}
                          >
                            <XCircleIcon className="w-3.5 h-3.5" />
                            Invalid
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}

