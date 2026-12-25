"use client";

import React, { useState, useEffect } from "react";
import Image from "next/image";
import Link from "next/link";
import TimetableScheduleView from "@/components/school/TimetableScheduleView";
import MpesaStkPushModal from "@/components/school/MpesaStkPushModal";
import ParentAIAssistant from "@/components/school/ai/ParentAIAssistant";
import {
  HiAcademicCap,
  HiBanknotes,
  HiCalendarDays,
  HiClipboardDocumentCheck,
  HiCheckCircle,
  HiExclamationCircle,
  HiClock,
  HiArrowTopRightOnSquare,
  HiUserGroup,
  HiShieldCheck,
  HiBuildingOffice2,
  HiPhone,
  HiEnvelope,
  HiPrinter,
  HiSparkles,
  HiMegaphone,
} from "react-icons/hi2";

export interface ParentPortalData {
  school: {
    id: string;
    name: string;
    slug: string;
    logoUrl?: string | null;
    contactPhone?: string | null;
    contactEmail?: string | null;
    logo?: string | null;
    phone?: string | null;
    email?: string | null;
    currency?: string | null;
    address?: string | null;
  };
  parent: {
    id: string;
    phone?: string | null;
    loginCode: string;
  };
  children: Array<{
    id: string;
    name: string;
    firstName: string;
    lastName: string;
    admissionNumber: string;
    currentClass: string;
    academicLevel?: string | null;
    profilePicture?: string | null;
    attendance: {
      rate: number | null;
      totalSessions: number;
      present: number;
      absent: number;
      late: number;
      recent: Array<{
        id: string;
        date: string;
        status: string;
      }>;
    };
    feeSummary?: {
      id: string;
      academicYear: string;
      term: string;
      totalDue: number;
      amountPaid: number;
      balance: number;
      arrears?: number;
      paymentStatus: string;
      dueDate?: string | null;
      invoiceNumber?: string | null;
      items: Array<any>;
      paymentHistory: Array<any>;
      payLinkCode?: string | null;
    } | null;
    grades: Array<{
      id: string;
      subject: string;
      title?: string | null;
      comments?: string | null;
      numericScore?: number | null;
      letterGrade: string;
      cbcRating: string;
      recordedAt: any;
    }>;
    enrolledSubjects: Array<{
      id: string;
      title: string;
      code: string;
    }>;
  }>;
  announcements?: Array<{ id: string; title: string; summary?: string | null; content?: string | null; publishedAt: string }>;
  events?: Array<{ id: string; title: string; summary?: string | null; startDateTime: string; location?: string | null }>;
}

export function ParentPortalClient({ initialData }: { initialData: ParentPortalData }) {
  const { school, children, parent } = initialData;

  const [selectedChildIndex, setSelectedChildIndex] = useState(0);
  const [isMpesaModalOpen, setIsMpesaModalOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<"fees" | "attendance" | "grades" | "subjects" | "timetable" | "notices" | "messages" | "ai-advisor">("fees");
  const [threadMessages, setThreadMessages] = useState<Array<{ id: string; senderName: string; senderRole: string; message: string; createdAt: string }>>([]);
  const [msgInput, setMsgInput] = useState("");
  const [msgSending, setMsgSending] = useState(false);
  const [msgError, setMsgError] = useState<string | null>(null);

  const currentChild = children[selectedChildIndex] || children[0];
  const currency = school.currency || "KES";

  useEffect(() => {
    if (activeTab !== "messages" || !currentChild?.id) return;
    setThreadMessages([]);
    setMsgError(null);
    fetch(`/api/school/parent-messages?companyId=${encodeURIComponent(school.id)}&slug=${encodeURIComponent(school.slug)}&studentId=${encodeURIComponent(currentChild.id)}`)
      .then((r) => r.json())
      .then((j) => {
        if (j.success && Array.isArray(j.data)) setThreadMessages(j.data);
        else setMsgError(j.message || "Messages could not be loaded.");
      })
      .catch(() => setMsgError("Messages could not be loaded."));
  }, [activeTab, currentChild?.id, school.id, school.slug]);

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!msgInput.trim() || !currentChild?.id) return;
    setMsgSending(true);
    setMsgError(null);
    try {
      const res = await fetch("/api/school/parent-messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyId: school.id,
          slug: school.slug,
          studentId: currentChild.id,
          message: msgInput.trim(),
        }),
      });
      const json = await res.json();
      if (json.success && json.data) {
        setThreadMessages((prev) => [json.data, ...prev]);
        setMsgInput("");
      } else {
        setMsgError(json.message || "Your message was not sent. Please try again.");
      }
    } catch {
      setMsgError("Your message was not sent. Check your connection and try again.");
    } finally {
      setMsgSending(false);
    }
  };

  if (!currentChild) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-8 text-center space-y-4">
          <HiUserGroup className="w-12 h-12 text-slate-500 mx-auto" />
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">No Linked Students</h2>
          <p className="text-xs text-slate-600 dark:text-slate-400">
            There are currently no student records linked to your parent profile at {school.name}.
            Please contact the school registry to link your child.
          </p>
        </div>
      </div>
    );
  }

  const fee = currentChild.feeSummary;
  const attendance = currentChild.attendance;

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 pb-16">
      {/* Top Navbar */}
      <header className="bg-white/80 dark:bg-slate-900/80 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 sticky top-0 z-30">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            {school.logoUrl || school.logo ? (
              <div className="relative w-10 h-10 rounded-xl overflow-hidden border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800">
                <Image src={school.logoUrl || school.logo || ""} alt={school.name} fill className="object-cover" />
              </div>
            ) : (
              <div className="w-10 h-10 rounded-xl bg-emerald-500/20 text-emerald-700 dark:text-emerald-400 flex items-center justify-center border border-emerald-500/30">
                <HiBuildingOffice2 className="w-5 h-5" />
              </div>
            )}
            <div>
              <h1 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white tracking-tight leading-tight">
                {school.name}
              </h1>
              <p className="text-[11px] text-slate-600 dark:text-slate-400">Parent & Guardian Portal</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20">
              <HiShieldCheck className="w-3.5 h-3.5" />
              Verified Parent
            </span>
            {school.phone && (
              <a
                href={`tel:${school.phone}`}
                className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 transition text-xs flex items-center gap-1.5"
                title="Call School Bursar"
              >
                <HiPhone className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                <span className="hidden md:inline">Contact School</span>
              </a>
            )}
          </div>
        </div>
      </header>

      {/* Main Container */}
      <main className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 space-y-6">
        {/* Multi-Child Selector */}
        {children.length > 1 && (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-2 flex items-center gap-2 overflow-x-auto">
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-400 pl-3 pr-2 whitespace-nowrap">
              Select Child:
            </span>
            {children.map((child, idx) => (
              <button
                key={child.id}
                onClick={() => setSelectedChildIndex(idx)}
                className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition whitespace-nowrap ${
                  selectedChildIndex === idx
                    ? "bg-emerald-600 text-white shadow-md shadow-emerald-900/30"
                    : "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700"
                }`}
              >
                <HiAcademicCap className="w-4 h-4" />
                <span>{child.name}</span>
                <span className="text-[10px] opacity-75 font-mono">({child.currentClass})</span>
              </button>
            ))}
          </div>
        )}

        {/* Selected Child Hero Header */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 sm:p-8 shadow-xl relative overflow-hidden">
          <div className="absolute top-0 right-0 w-80 h-80 bg-emerald-500/5 rounded-full blur-3xl pointer-events-none" />

          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6 relative z-10">
            <div className="flex items-center gap-4">
              <div className="w-16 h-16 rounded-2xl bg-gradient-to-tr from-emerald-600 to-teal-500 flex items-center justify-center text-white text-2xl font-bold shadow-lg">
                {currentChild.firstName.charAt(0)}
                {currentChild.lastName.charAt(0)}
              </div>
              <div>
                <h2 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
                  {currentChild.name}
                </h2>
                <div className="flex flex-wrap items-center gap-2 mt-1 text-xs text-slate-600 dark:text-slate-400">
                  <span className="font-mono bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded-md text-slate-700 dark:text-slate-300">
                    ADM: {currentChild.admissionNumber}
                  </span>
                  <span>•</span>
                  <span className="text-emerald-700 dark:text-emerald-400 font-medium">{currentChild.currentClass}</span>
                </div>
              </div>
            </div>

            {/* Quick Balance Status Pill */}
            {fee && (
              <div className="bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 text-left sm:text-right min-w-[200px]">
                <span className="text-[11px] font-medium text-slate-600 dark:text-slate-400 uppercase tracking-wider block">
                  Fee Balance Due
                </span>
                <span className={`text-xl font-mono font-bold block mt-0.5 ${
                  fee.balance <= 0 ? "text-emerald-700 dark:text-emerald-400" : "text-amber-700 dark:text-amber-400"
                }`}>
                  {currency} {fee.balance.toLocaleString()}
                </span>
                {fee.payLinkCode && fee.balance > 0 && (
                  <Link
                    href={`/pay/fee/${fee.payLinkCode}`}
                    className="mt-2 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition shadow-md shadow-emerald-900/30"
                  >
                    <span>Pay via M-Pesa</span>
                    <HiArrowTopRightOnSquare className="w-3.5 h-3.5" />
                  </Link>
                )}
              </div>
            )}
          </div>

          {/* Quick Metrics Ribbon */}
          <div className="mt-6 pt-6 border-t border-slate-200 dark:border-slate-800 grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
            <div>
              <span className="text-slate-600 dark:text-slate-400 block">Attendance Rate</span>
              <span className="font-bold text-slate-900 dark:text-white text-base mt-0.5 flex items-center gap-1.5">
                <HiClipboardDocumentCheck className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                {attendance.rate === null ? "No register yet" : `${attendance.rate}%`}
              </span>
            </div>
            <div>
              <span className="text-slate-600 dark:text-slate-400 block">Classes Present</span>
              <span className="font-bold text-slate-900 dark:text-white text-base mt-0.5 font-mono">
                {attendance.present} / {attendance.totalSessions || 0}
              </span>
            </div>
            <div>
              <span className="text-slate-600 dark:text-slate-400 block">Fee Clearance</span>
              <span className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-semibold mt-0.5 ${
                fee?.balance === 0
                  ? "bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30"
                  : "bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/30"
              }`}>
                {fee?.paymentStatus || "Cleared"}
              </span>
            </div>
            <div>
              <span className="text-slate-600 dark:text-slate-400 block">Enrolled Subjects</span>
              <span className="font-bold text-slate-900 dark:text-white text-base mt-0.5 font-mono">
                {currentChild.enrolledSubjects.length}
              </span>
            </div>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex rounded-2xl bg-white dark:bg-slate-900 p-1 border border-slate-200 dark:border-slate-800 overflow-x-auto [&>button]:whitespace-nowrap [&>button]:px-3">
          <button
            onClick={() => setActiveTab("fees")}
            className={`flex-1 flex items-center justify-center gap-2 py-3 rounded-xl text-xs font-semibold transition ${
              activeTab === "fees"
                ? "bg-emerald-600 text-white shadow-md shadow-emerald-900/30"
                : "text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
            }`}
          >
            <HiBanknotes className="w-4 h-4" />
            Fees & M-Pesa
          </button>
          <button
            onClick={() => setActiveTab("attendance")}
            className={`flex-1 flex items-center justify-center gap-2 py-3 rounded-xl text-xs font-semibold transition ${
              activeTab === "attendance"
                ? "bg-emerald-600 text-white shadow-md shadow-emerald-900/30"
                : "text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
            }`}
          >
            <HiCalendarDays className="w-4 h-4" />
            Attendance
          </button>
          <button
            onClick={() => setActiveTab("grades")}
            className={`flex-1 flex items-center justify-center gap-2 py-3 rounded-xl text-xs font-semibold transition ${
              activeTab === "grades"
                ? "bg-emerald-600 text-white shadow-md shadow-emerald-900/30"
                : "text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
            }`}
          >
            <HiClipboardDocumentCheck className="w-4 h-4" />
            CBC Assessment & Grades
          </button>
          <button
            onClick={() => setActiveTab("subjects")}
            className={`flex-1 flex items-center justify-center gap-2 py-3 rounded-xl text-xs font-semibold transition ${
              activeTab === "subjects"
                ? "bg-emerald-600 text-white shadow-md shadow-emerald-900/30"
                : "text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
            }`}
          >
            <HiAcademicCap className="w-4 h-4" />
            Subjects
          </button>
          <button
            onClick={() => setActiveTab("timetable")}
            className={`flex-1 flex items-center justify-center gap-2 py-3 rounded-xl text-xs font-semibold transition ${
              activeTab === "timetable"
                ? "bg-emerald-600 text-white shadow-md shadow-emerald-900/30"
                : "text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
            }`}
          >
            <HiClock className="w-4 h-4" />
            Timetable
          </button>
          <button
            onClick={() => setActiveTab("notices")}
            className={`flex-1 flex items-center justify-center gap-2 py-3 rounded-xl text-xs font-semibold transition ${
              activeTab === "notices"
                ? "bg-emerald-600 text-white shadow-md shadow-emerald-900/30"
                : "text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
            }`}
          >
            <HiMegaphone className="w-4 h-4" />
            Notices
          </button>
          <button
            onClick={() => setActiveTab("messages")}
            className={`flex-1 flex items-center justify-center gap-2 py-3 rounded-xl text-xs font-semibold transition ${
              activeTab === "messages"
                ? "bg-emerald-600 text-white shadow-md shadow-emerald-900/30"
                : "text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
            }`}
          >
            <HiEnvelope className="w-4 h-4" />
            Messages
          </button>
          <button
            onClick={() => setActiveTab("ai-advisor")}
            className={`flex-1 flex items-center justify-center gap-2 py-3 rounded-xl text-xs font-semibold transition ${
              activeTab === "ai-advisor"
                ? "bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-md shadow-emerald-900/30"
                : "text-emerald-700 dark:text-emerald-300 hover:text-slate-900 dark:hover:text-white"
            }`}
          >
            <HiSparkles className="w-4 h-4" />
            AI Parent Advisor
          </button>
        </div>

        {/* AI Parent Advisor Tab */}
        {activeTab === "ai-advisor" && (
          <ParentAIAssistant
            slug={school.slug}
            companyId={school.id}
            parentId={initialData.parent.id}
            loginCode={initialData.parent.loginCode}
            childrenList={children.map((c) => ({
              id: c.id,
              firstName: c.firstName,
              lastName: c.lastName,
              admissionNumber: c.admissionNumber,
              gradeLevel: c.academicLevel || c.currentClass,
            }))}
          />
        )}

        {/* Tab 1: Fees & Direct Pay */}
        {activeTab === "fees" && (
          <div className="space-y-6">
            {fee ? (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                {/* Statement Card (7 Cols) */}
                <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-xl space-y-5">
                  <div className="flex justify-between items-center">
                    <div>
                      <h3 className="text-base font-bold text-slate-900 dark:text-white">Fee Statement</h3>
                      <p className="text-xs text-slate-600 dark:text-slate-400">
                        {fee.academicYear} • {fee.term} • Invoice {fee.invoiceNumber || "N/A"}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => window.print()}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 text-xs font-semibold transition border border-slate-300 dark:border-slate-700"
                        title="Print Official Statement / Receipt"
                      >
                        <HiPrinter className="w-4 h-4" />
                        <span className="hidden sm:inline">Print Statement</span>
                      </button>

                      {fee.payLinkCode && fee.balance > 0 && (
                        <button
                          type="button"
                          onClick={() => setIsMpesaModalOpen(true)}
                          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition shadow-lg shadow-emerald-900/30"
                        >
                          <HiBanknotes className="w-4 h-4" />
                          Pay with M-Pesa
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Itemized Items */}
                  <div className="divide-y divide-slate-200 dark:divide-slate-800 text-xs">
                    {fee.items && fee.items.length > 0 ? (
                      fee.items.map((item: any, idx: number) => (
                        <div key={idx} className="py-2.5 flex justify-between items-center">
                          <div>
                            <span className="font-medium text-slate-800 dark:text-slate-200 block">{item.name}</span>
                            {item.description && (
                              <span className="text-[11px] text-slate-500">{item.description}</span>
                            )}
                          </div>
                          <span className="font-mono text-slate-700 dark:text-slate-300 font-semibold">
                            {currency} {Number(item.amount).toLocaleString()}
                          </span>
                        </div>
                      ))
                    ) : (
                      <div className="py-3 text-slate-600 dark:text-slate-400 italic">Term Tuition and Ancillary Fees</div>
                    )}
                  </div>

                  {Boolean(fee.arrears) && (
                    <p className="text-xs font-medium text-amber-700 dark:text-amber-400">
                      {currency} {Number(fee.arrears).toLocaleString()} is also owed on earlier terms. Ask the bursar for that statement.
                    </p>
                  )}

                  {/* Totals */}
                  <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2 text-xs">
                    <div className="flex justify-between text-slate-600 dark:text-slate-400">
                      <span>Total Term Fees</span>
                      <span className="font-mono font-medium text-slate-700 dark:text-slate-300">
                        {currency} {fee.totalDue.toLocaleString()}
                      </span>
                    </div>
                    <div className="flex justify-between text-emerald-700 dark:text-emerald-400 font-medium">
                      <span>Amount Paid to Date</span>
                      <span className="font-mono">
                        - {currency} {fee.amountPaid.toLocaleString()}
                      </span>
                    </div>
                    <div className="flex justify-between items-center pt-3 border-t border-slate-200 dark:border-slate-800 text-sm font-bold text-slate-900 dark:text-white">
                      <span>Remaining Balance Due</span>
                      <span className={`font-mono text-base ${
                        fee.balance <= 0 ? "text-emerald-700 dark:text-emerald-400" : "text-amber-700 dark:text-amber-400"
                      }`}>
                        {currency} {fee.balance.toLocaleString()}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Payment History Card (5 Cols) */}
                <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-xl space-y-4">
                  <h3 className="text-base font-bold text-slate-900 dark:text-white">Payment Receipts</h3>

                  {fee.paymentHistory && fee.paymentHistory.length > 0 ? (
                    <div className="space-y-3">
                      {fee.paymentHistory.map((p: any, idx: number) => (
                        <div
                          key={idx}
                          className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs flex justify-between items-center"
                        >
                          <div>
                            <div className="flex items-center gap-1.5 font-semibold text-emerald-700 dark:text-emerald-400">
                              <HiCheckCircle className="w-4 h-4" />
                              <span>{p.receiptNumber || p.reference || "Receipt"}</span>
                            </div>
                            <span className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5 block">
                              {p.date} • {p.method || "M-Pesa"}{p.term ? ` • ${p.term}` : ""}
                            </span>
                          </div>
                          <span className="font-mono font-bold text-slate-900 dark:text-white text-sm">
                            {currency} {Number(p.amount).toLocaleString()}
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="py-8 text-center text-xs text-slate-500 space-y-2">
                      <HiClock className="w-8 h-8 mx-auto text-slate-600" />
                      <p>No recorded payments yet.</p>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-10 text-center space-y-3">
                <HiBanknotes className="w-10 h-10 text-slate-600 mx-auto" />
                <h3 className="text-base font-bold text-slate-900 dark:text-white">No Invoices on Record</h3>
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  Fee invoices for the current academic term have not yet been posted by the bursar.
                </p>
              </div>
            )}
          </div>
        )}

        {/* Tab 2: Attendance */}
        {activeTab === "attendance" && (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 sm:p-8 shadow-xl space-y-6">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">Roll Call Attendance Record</h3>
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  Daily classroom attendance tracking verified by teachers.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <span className="px-3 py-1 rounded-full text-xs font-semibold bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20">
                  Overall: {attendance.rate === null ? "No register yet" : `${attendance.rate}%`}
                </span>
              </div>
            </div>

            {/* Attendance Status Grid */}
            <div className="grid grid-cols-3 gap-4 text-center">
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                <span className="text-xs text-slate-600 dark:text-slate-400 block">Present</span>
                <span className="text-xl font-bold text-emerald-700 dark:text-emerald-400 mt-1 block">
                  {attendance.present}
                </span>
              </div>
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                <span className="text-xs text-slate-600 dark:text-slate-400 block">Absent</span>
                <span className="text-xl font-bold text-rose-700 dark:text-rose-400 mt-1 block">
                  {attendance.absent}
                </span>
              </div>
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                <span className="text-xs text-slate-600 dark:text-slate-400 block">Late</span>
                <span className="text-xl font-bold text-amber-700 dark:text-amber-400 mt-1 block">
                  {attendance.late}
                </span>
              </div>
            </div>

            {/* Recent Roll Call List */}
            <div className="space-y-2">
              <h4 className="text-xs font-semibold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                Recent Daily Check-ins
              </h4>
              {attendance.recent && attendance.recent.length > 0 ? (
                <div className="divide-y divide-slate-200 dark:divide-slate-800 text-xs">
                  {attendance.recent.map((rec) => (
                    <div key={rec.id} className="py-3 flex justify-between items-center">
                      <span className="text-slate-700 dark:text-slate-300 font-medium">{rec.date}</span>
                      <span
                        className={`px-3 py-0.5 rounded-full text-xs font-semibold ${
                          rec.status === "PRESENT"
                            ? "bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30"
                            : rec.status === "LATE"
                            ? "bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/30"
                            : "bg-rose-500/20 text-rose-700 dark:text-rose-300 border border-rose-500/30"
                        }`}
                      >
                        {rec.status}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="py-6 text-center text-xs text-slate-500">
                  No attendance records recorded this term.
                </div>
              )}
            </div>
          </div>
        )}

        {/* Tab 3: CBC Assessment & Grades */}
        {activeTab === "grades" && (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 sm:p-8 shadow-xl space-y-6">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">CBC Continuous Assessment & Report Card</h3>
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  Performance evaluated under the 4-level Competency-Based Education framework.
                </p>
              </div>
              <Link
                href={`/school/${school.slug}/report-card/${currentChild.id}`}
                target="_blank"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold transition shadow-md shadow-indigo-900/30"
              >
                <HiAcademicCap className="w-4 h-4" />
                <span>Official CBC Report Card</span>
              </Link>
            </div>

            {/* CBC Rating Legend */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
              <div className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-700 dark:text-emerald-300">
                <span className="font-bold">EE (80-100%)</span>
                <span className="block text-[11px] opacity-80">Exceeding Expectation</span>
              </div>
              <div className="p-2.5 rounded-xl bg-blue-500/10 border border-blue-500/20 text-blue-700 dark:text-blue-300">
                <span className="font-bold">ME (65-79%)</span>
                <span className="block text-[11px] opacity-80">Meeting Expectation</span>
              </div>
              <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-700 dark:text-amber-300">
                <span className="font-bold">AE (50-64%)</span>
                <span className="block text-[11px] opacity-80">Approaching Expectation</span>
              </div>
              <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-700 dark:text-rose-300">
                <span className="font-bold">BE (0-49%)</span>
                <span className="block text-[11px] opacity-80">Below Expectation</span>
              </div>
            </div>

            {/* Assessment Records Table */}
            {currentChild.grades && currentChild.grades.length > 0 ? (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400">
                      <th className="py-3 font-semibold">Subject / Learning Area</th>
                      <th className="py-3 font-semibold">Score</th>
                      <th className="py-3 font-semibold">CBC Performance Rating</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                    {currentChild.grades.map((g) => (
                      <tr key={g.id}>
                        <td className="py-3 font-medium text-slate-900 dark:text-white">
                          {g.subject}
                          {g.title && <span className="block text-[11px] font-normal text-slate-600 dark:text-slate-400">{g.title}</span>}
                          {g.comments && <span className="block text-[11px] font-normal italic text-slate-600 dark:text-slate-400">{g.comments}</span>}
                        </td>
                        <td className="py-3 font-mono text-slate-700 dark:text-slate-300">
                          {g.numericScore !== null ? `${g.numericScore}%` : g.letterGrade}
                        </td>
                        <td className="py-3">
                          <span
                            className={`px-3 py-1 rounded-full text-xs font-bold ${
                              g.cbcRating === "EE"
                                ? "bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30"
                                : g.cbcRating === "ME"
                                ? "bg-blue-500/20 text-blue-700 dark:text-blue-300 border border-blue-500/30"
                                : g.cbcRating === "AE"
                                ? "bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/30"
                                : "bg-rose-500/20 text-rose-700 dark:text-rose-300 border border-rose-500/30"
                            }`}
                          >
                            {g.cbcRating}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="py-8 text-center text-xs text-slate-500">
                No exam or CBC continuous assessment scores published yet.
              </div>
            )}
          </div>
        )}

        {/* Tab 4: Subjects */}
        {activeTab === "subjects" && (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 sm:p-8 shadow-xl space-y-4">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">Enrolled Learning Areas</h3>
            {currentChild.enrolledSubjects && currentChild.enrolledSubjects.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {currentChild.enrolledSubjects.map((sub) => (
                  <div
                    key={sub.id}
                    className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs space-y-1"
                  >
                    <span className="font-semibold text-slate-900 dark:text-white text-sm block">{sub.title}</span>
                    <span className="text-[11px] font-mono text-emerald-700 dark:text-emerald-400">Code: {sub.code}</span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="py-8 text-center text-xs text-slate-500">
                No subjects have been recorded for {currentChild.firstName} yet.
              </div>
            )}
          </div>
        )}

        {/* Tab 5: Weekly Timetable & Schedule */}
        {activeTab === "timetable" && (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 sm:p-8 shadow-xl">
            <TimetableScheduleView
              companyId={school.id}
              currentClass={currentChild.currentClass}
              schoolName={school.name}
            />
          </div>
        )}

        {/* School notices and coming events */}
        {activeTab === "notices" && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 sm:p-8 shadow-xl space-y-4">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">School Notices</h3>
              {(initialData.announcements || []).length === 0 ? (
                <p className="py-6 text-center text-xs text-slate-500">There are no notices from the school.</p>
              ) : (
                <ul className="divide-y divide-slate-200 dark:divide-slate-800">
                  {(initialData.announcements || []).map((a) => (
                    <li key={a.id} className="py-3 space-y-1">
                      <div className="flex items-start justify-between gap-3">
                        <span className="text-sm font-semibold text-slate-900 dark:text-white">{a.title}</span>
                        <span className="text-[11px] text-slate-600 dark:text-slate-400 whitespace-nowrap">{new Date(a.publishedAt).toLocaleDateString("en-GB")}</span>
                      </div>
                      {(a.content || a.summary) && <p className="text-xs text-slate-700 dark:text-slate-300 whitespace-pre-line">{a.content || a.summary}</p>}
                    </li>
                  ))}
                </ul>
              )}
            </section>
            <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 sm:p-8 shadow-xl space-y-4">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">Coming Events</h3>
              {(initialData.events || []).length === 0 ? (
                <p className="py-6 text-center text-xs text-slate-500">No events are planned.</p>
              ) : (
                <ul className="divide-y divide-slate-200 dark:divide-slate-800">
                  {(initialData.events || []).map((e) => (
                    <li key={e.id} className="py-3 space-y-1">
                      <span className="text-sm font-semibold text-slate-900 dark:text-white">{e.title}</span>
                      <p className="text-xs text-slate-600 dark:text-slate-400">
                        {new Date(e.startDateTime).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })}
                        {e.location ? ` • ${e.location}` : ""}
                      </p>
                      {e.summary && <p className="text-xs text-slate-700 dark:text-slate-300">{e.summary}</p>}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        )}

        {/* Tab 6: Parent-Teacher Messages */}
        {activeTab === "messages" && (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 sm:p-8 shadow-xl space-y-4">
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Teacher Communication — {currentChild.name}
            </h3>
            <form onSubmit={handleSendMessage} className="flex gap-2">
              <input
                type="text"
                value={msgInput}
                onChange={(e) => setMsgInput(e.target.value)}
                placeholder="Write a message to your child's class teacher..."
                className="flex-1 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-2xl px-4 py-3 text-xs text-slate-900 dark:text-white placeholder-slate-500"
              />
              <button
                type="submit"
                disabled={msgSending}
                className="px-5 py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold disabled:opacity-50"
              >
                {msgSending ? "Sending..." : "Send"}
              </button>
            </form>
            {msgError && <p role="alert" className="text-xs font-medium text-rose-700 dark:text-rose-400">{msgError}</p>}
            <div className="space-y-2.5 max-h-80 overflow-y-auto">
              {threadMessages.length === 0 ? (
                <p className="text-xs text-slate-500 py-4 text-center">No messages yet for {currentChild.name}.</p>
              ) : (
                threadMessages.map((m) => (
                  <div key={m.id} className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1">
                    <div className="flex justify-between text-[10px] text-slate-600 dark:text-slate-400 font-bold">
                      <span>{m.senderName} ({m.senderRole})</span>
                      <span>{new Date(m.createdAt).toLocaleString()}</span>
                    </div>
                    <p className="text-xs text-slate-800 dark:text-slate-200">{m.message}</p>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      
      {fee?.payLinkCode && (
        <MpesaStkPushModal
          isOpen={isMpesaModalOpen}
          onClose={() => setIsMpesaModalOpen(false)}
          payLinkCode={fee.payLinkCode}
          studentName={currentChild.name}
          defaultPhone={parent.phone || ""}
          defaultAmount={fee.balance > 0 ? fee.balance : fee.totalDue}
          currency={currency}
          onPaymentSuccess={() => window.location.reload()}
        />
      )}
    </main>
    </div>
  );
}

