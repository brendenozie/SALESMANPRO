"use client";

import React, { useState } from "react";
import {
  HiXMark,
  HiArrowDownTray,
  HiArrowUpTray,
  HiCheckCircle,
  HiExclamationTriangle,
  HiUserGroup,
  HiDocumentText,
} from "react-icons/hi2";

interface StudentBulkImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  companyId: string;
  onSuccess: () => void;
}

interface ParsedStudentRow {
  admissionNumber: string;
  firstName: string;
  lastName: string;
  gender: string;
  currentClass: string;
  nemisNumber: string;
  assessmentNumber: string;
  birthCertificateNumber: string;
  specialNeeds: string;
  parentPhone: string;
  parentName: string;
}

export default function StudentBulkImportModal({
  isOpen,
  onClose,
  companyId,
  onSuccess,
}: StudentBulkImportModalProps) {
  const [file, setFile] = useState<File | null>(null);
  const [parsedRows, setParsedRows] = useState<ParsedStudentRow[]>([]);
  const [parseError, setParseError] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadResult, setUploadResult] = useState<any | null>(null);

  if (!isOpen) return null;

  // Simple and robust CSV line splitter handling quoted commas
  const parseCSVLine = (text: string): string[] => {
    const result: string[] = [];
    let current = "";
    let inQuotes = false;

    for (let i = 0; i < text.length; i++) {
      const char = text[i];
      if (char === '"') {
        inQuotes = !inQuotes;
      } else if (char === "," && !inQuotes) {
        result.push(current.trim());
        current = "";
      } else {
        current += char;
      }
    }
    result.push(current.trim());
    return result.map((col) => col.replace(/^"(.*)"$/, "$1").trim());
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFile = e.target.files?.[0];
    if (!selectedFile) return;

    setFile(selectedFile);
    setParseError(null);
    setUploadResult(null);

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const text = event.target?.result as string;
        if (!text) throw new Error("Empty file.");

        const lines = text
          .split(/\r?\n/)
          .map((l) => l.trim())
          .filter((l) => l.length > 0);

        if (lines.length < 2) {
          throw new Error("File must contain at least a header row and 1 student data row.");
        }

        // Header mapping
        const rows: ParsedStudentRow[] = [];
        for (let i = 1; i < lines.length; i++) {
          const cols = parseCSVLine(lines[i]);
          if (cols.length < 3) continue; // skip blank / malformed lines

          rows.push({
            admissionNumber: cols[0] || "",
            firstName: cols[1] || "",
            lastName: cols[2] || "",
            gender: cols[3] || "Unspecified",
            currentClass: cols[4] || "",
            nemisNumber: cols[5] || "",
            assessmentNumber: cols[6] || "",
            birthCertificateNumber: cols[7] || "",
            specialNeeds: cols[8] || "NONE",
            parentPhone: cols[9] || "",
            parentName: cols[10] || "",
          });
        }

        if (rows.length === 0) {
          throw new Error("No valid student rows could be parsed from the file.");
        }

        setParsedRows(rows);
      } catch (err: any) {
        setParseError(err?.message || "Failed to parse CSV file.");
        setParsedRows([]);
      }
    };
    reader.readAsText(selectedFile);
  };

  const handleUpload = async () => {
    if (parsedRows.length === 0) return;
    setIsUploading(true);
    setParseError(null);

    try {
      const res = await fetch("/api/admin/students/bulk-import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyId,
          students: parsedRows,
        }),
      });

      const data = await res.json();
      if (data.success) {
        setUploadResult(data.data);
        onSuccess();
      } else {
        setParseError(data.message || "Bulk upload failed.");
      }
    } catch (err: any) {
      setParseError(err?.message || "Network error submitting bulk import.");
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl w-full max-w-3xl max-h-[90vh] flex flex-col shadow-2xl text-slate-900 dark:text-white">
        {/* Modal Header */}
        <div className="p-6 border-b border-slate-200 dark:border-slate-800 flex justify-between items-center">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-indigo-500/10 text-indigo-700 dark:text-indigo-400 rounded-2xl border border-indigo-500/20">
              <HiUserGroup className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">Bulk Student CSV Import</h2>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Enroll entire classes and streams with Ministry of Education NEMIS & Assessment validation.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-xl text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition"
          >
            <HiXMark className="w-6 h-6" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 overflow-y-auto space-y-6 flex-1">
          {/* Action Row: Download Template & File Input */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* 1. Download Template */}
            <div className="p-4 bg-slate-50/60 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 rounded-2xl flex flex-col justify-between">
              <div>
                <span className="text-xs font-bold uppercase text-indigo-700 dark:text-indigo-400 tracking-wider">Step 1</span>
                <h4 className="text-sm font-semibold text-slate-900 dark:text-white mt-1">Download CSV Template</h4>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                  Includes required columns for NEMIS UPI, KNEC Assessment No, SNE, and parent phone.
                </p>
              </div>
              <a
                href="/api/admin/students/bulk-import"
                download="MoE_Student_Bulk_Import_Template.csv"
                className="mt-4 inline-flex items-center justify-center gap-2 px-4 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 text-xs font-semibold rounded-xl border border-slate-300 dark:border-slate-700 transition"
              >
                <HiArrowDownTray className="w-4 h-4 text-indigo-700 dark:text-indigo-400" />
                Download Template (.csv)
              </a>
            </div>

            {/* 2. Choose File */}
            <div className="p-4 bg-slate-50/60 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 rounded-2xl flex flex-col justify-between">
              <div>
                <span className="text-xs font-bold uppercase text-emerald-700 dark:text-emerald-400 tracking-wider">Step 2</span>
                <h4 className="text-sm font-semibold text-slate-900 dark:text-white mt-1">Select Completed CSV</h4>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                  Upload your prepared spreadsheet containing the student roster.
                </p>
              </div>
              <label className="mt-4 inline-flex items-center justify-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold rounded-xl cursor-pointer transition shadow-md shadow-indigo-900/30">
                <HiArrowUpTray className="w-4 h-4" />
                {file ? file.name : "Choose CSV File"}
                <input
                  type="file"
                  accept=".csv,text/csv"
                  onChange={handleFileChange}
                  className="hidden"
                />
              </label>
            </div>
          </div>

          {/* Errors or Notices */}
          {parseError && (
            <div className="p-4 bg-rose-50 dark:bg-rose-950/50 border border-rose-800/80 rounded-2xl flex items-start gap-3 text-rose-700 dark:text-rose-300 text-xs">
              <HiExclamationTriangle className="w-5 h-5 flex-shrink-0 text-rose-700 dark:text-rose-400" />
              <span>{parseError}</span>
            </div>
          )}

          {/* Upload Success Report */}
          {uploadResult && (
            <div className="p-4 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-800/80 rounded-2xl space-y-2 text-emerald-700 dark:text-emerald-300 text-xs">
              <div className="flex items-center gap-2 font-bold text-sm text-emerald-700 dark:text-emerald-400">
                <HiCheckCircle className="w-5 h-5" />
                <span>Import Operation Completed!</span>
              </div>
              <p>
                Successfully registered <strong>{uploadResult.imported}</strong> new students, updated{" "}
                <strong>{uploadResult.updated}</strong> existing records. (Skipped: {uploadResult.skipped})
              </p>
              {uploadResult.errors?.length > 0 && (
                <div className="mt-2 text-rose-700 dark:text-rose-300 text-[11px] max-h-24 overflow-y-auto">
                  {uploadResult.errors.map((err: any, idx: number) => (
                    <div key={idx}>
                      Row {err.row} ({err.admissionNumber || "N/A"}): {err.reason}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Parsed Rows Preview Table */}
          {parsedRows.length > 0 && (
            <div className="space-y-2">
              <div className="flex justify-between items-center text-xs text-slate-600 dark:text-slate-400">
                <span>
                  Parsed <strong>{parsedRows.length}</strong> learner records ready for submission:
                </span>
                <span className="text-slate-500 text-[11px]">Showing first 5 rows preview</span>
              </div>
              <div className="border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden bg-slate-50 dark:bg-slate-950/40">
                <table className="w-full text-left text-xs text-slate-700 dark:text-slate-300">
                  <thead className="bg-slate-100/60 dark:bg-slate-800/60 text-slate-600 dark:text-slate-400 font-semibold text-[11px] uppercase">
                    <tr>
                      <th className="py-2.5 px-3">Adm No</th>
                      <th className="py-2.5 px-3">Name</th>
                      <th className="py-2.5 px-3">Class</th>
                      <th className="py-2.5 px-3">UPI / NEMIS</th>
                      <th className="py-2.5 px-3">Parent Phone</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800 font-mono text-[11px]">
                    {parsedRows.slice(0, 5).map((r, idx) => (
                      <tr key={idx} className="hover:bg-slate-100 dark:hover:bg-slate-800/20">
                        <td className="py-2 px-3 text-slate-900 dark:text-white font-bold">{r.admissionNumber || "AUTO"}</td>
                        <td className="py-2 px-3 font-sans text-slate-800 dark:text-slate-200">
                          {r.firstName} {r.lastName}
                        </td>
                        <td className="py-2 px-3 text-slate-600 dark:text-slate-400">{r.currentClass || "—"}</td>
                        <td className="py-2 px-3 text-indigo-700 dark:text-indigo-400">{r.nemisNumber || "Pending"}</td>
                        <td className="py-2 px-3 text-emerald-700 dark:text-emerald-400">{r.parentPhone || "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="p-6 border-t border-slate-200 dark:border-slate-800 flex justify-end items-center gap-3">
          <button
            onClick={onClose}
            className="px-4 py-2.5 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition"
          >
            Close
          </button>
          {parsedRows.length > 0 && !uploadResult && (
            <button
              onClick={handleUpload}
              disabled={isUploading}
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-xs font-bold shadow-lg shadow-indigo-900/30 transition"
            >
              {isUploading ? "Importing Roster..." : `Enroll ${parsedRows.length} Students`}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

