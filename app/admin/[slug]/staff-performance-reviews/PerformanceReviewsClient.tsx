"use client";

import React, { useState, useEffect } from "react";
import { 
  StarIcon, 
  UserGroupIcon, 
  AcademicCapIcon, 
  ArrowTrendingUpIcon,
  ChatBubbleBottomCenterTextIcon,
  SparklesIcon,
  AdjustmentsVerticalIcon,
  ShieldCheckIcon,
  SunIcon,
  MoonIcon,
  DocumentArrowDownIcon,
  ArrowPathIcon,
  XMarkIcon
} from "@heroicons/react/24/outline";
import { StarIcon as StarSolid } from "@heroicons/react/24/solid";
import ScoringRubricModal from "./ScoringRubricModal";
import toast, { Toaster } from "react-hot-toast";

interface PerformanceReview {
  id: string;
  staff: string;
  role: string;
  score: number;
  rating?: string;
  reviewPeriod?: string;
  studentFeedback: number;
  peerScore: number;
  growth: string;
  strengths?: string;
  weaknesses?: string;
  comments?: string;
  goals?: string;
  reviewer?: string;
  date?: string;
}

interface PerformanceReviewsClientProps {
  companyId: string;
  staffList?: Array<{ id: string; name: string; email: string; role: string }>;
  reviewerId?: string;
}

const PerformanceReviewsClient = ({ companyId, staffList = [], reviewerId }: PerformanceReviewsClientProps) => {
  const [reviews, setReviews] = useState<PerformanceReview[]>([]);
  const [isRubricOpen, setIsRubricOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [darkMode, setDarkMode] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);

  // Modals
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [selectedDossier, setSelectedDossier] = useState<PerformanceReview | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // New review form
  const [formData, setFormData] = useState({
    employeeId: "",
    rating: "VERY_GOOD",
    reviewPeriod: "2025/2026 Academic Term",
    strengths: "",
    weaknesses: "",
    comments: "",
    goals: "",
  });

  // Sync systemic theme wrapper with document standard
  useEffect(() => {
    const root = window.document.documentElement;
    if (darkMode) {
      root.classList.add("dark");
    } else {
      root.classList.remove("dark");
    }
  }, [darkMode]);

  const fetchPerformance = async () => {
    setIsSyncing(true);
    try {
      const res = await fetch(`/api/admin/performance?companyId=${companyId}`);
      const json = await res.json();
      setReviews(json.data || []);
    } catch (err) {
      console.error("Performance sync failed", err);
      toast.error("Failed to synchronize appraisal metrics");
    } finally {
      setIsLoading(false);
      setIsSyncing(false);
    }
  };

  useEffect(() => {
    fetchPerformance();
  }, [companyId]);

  const handleInitiateCycle = () => {
    setIsCreateModalOpen(true);
  };

  const handleDownloadSummary = () => {
    if (reviews.length === 0) {
      toast.error("No reviews available to export");
      return;
    }
    const headers = ["Staff Member", "Role", "Overall Score", "Rating", "Student Feedback %", "Peer Score", "Growth", "Review Period", "Strengths", "Weaknesses", "Reviewer"];
    const rows = reviews.map(r => [
      `"${r.staff || ""}"`,
      `"${r.role || ""}"`,
      r.score,
      `"${r.rating || ""}"`,
      r.studentFeedback,
      r.peerScore,
      `"${r.growth || ""}"`,
      `"${r.reviewPeriod || ""}"`,
      `"${(r.strengths || "").replace(/"/g, '""')}"`,
      `"${(r.weaknesses || "").replace(/"/g, '""')}"`,
      `"${r.reviewer || ""}"`
    ]);
    const csvContent = "data:text/csv;charset=utf-8," + [headers.join(","), ...rows.map(e => e.join(","))].join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `Performance_Executive_Dossier_${new Date().toISOString().split("T")[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.success("Executive performance briefing exported successfully");
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetEmpId = formData.employeeId || staffList[0]?.id;
    if (!targetEmpId) {
      toast.error("Please select a staff member");
      return;
    }
    setIsSubmitting(true);
    try {
      const res = await fetch("/api/admin/staff/performance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyId,
          employeeId: targetEmpId,
          reviewerId,
          rating: formData.rating,
          reviewPeriod: formData.reviewPeriod,
          strengths: formData.strengths,
          weaknesses: formData.weaknesses,
          comments: formData.comments,
          goals: formData.goals,
        }),
      });
      if (res.ok) {
        toast.success("Appraisal review saved successfully");
        setIsCreateModalOpen(false);
        setFormData({
          employeeId: "",
          rating: "VERY_GOOD",
          reviewPeriod: "2025/2026 Academic Term",
          strengths: "",
          weaknesses: "",
          comments: "",
          goals: "",
        });
        fetchPerformance();
      } else {
        const err = await res.json();
        toast.error(err.message || "Failed to save review");
      }
    } catch {
      toast.error("Network error submitting review");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <main className="min-h-screen bg-slate-50 dark:bg-[#07090e] text-slate-800 dark:text-slate-200 p-4 md:p-8 lg:p-12 font-sans transition-colors duration-200">
      <Toaster 
        position="top-right"
        toastOptions={{
          style: {
            background: darkMode ? "#0f172a" : "#ffffff",
            color: darkMode ? "#f1f5f9" : "#0f172a",
            border: darkMode ? "1px solid #1e293b" : "1px solid #e2e8f0",
            borderRadius: "1rem",
            fontSize: "12px",
            fontWeight: "bold"
          }
        }}
      />

      <div className="max-w-7xl mx-auto space-y-8">
        
        {/* Top Control Rail */}
        <div className="flex justify-between items-center border-b border-slate-200 dark:border-slate-850 pb-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-2 w-2 relative">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-purple-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2 w-2 bg-purple-500"></span>
            </span>
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-550 dark:text-slate-400">
              Institutional Evaluation & Growth Benchmarks
            </span>
          </div>
          
          <div className="flex items-center gap-2">
            <button
              onClick={fetchPerformance}
              disabled={isSyncing}
              className="p-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-880 text-slate-500 hover:text-slate-800 dark:hover:text-white transition-all shadow-sm"
              title="Refresh appraisal ledger"
            >
              <ArrowPathIcon className={`h-4 w-4 ${isSyncing ? "animate-spin text-purple-500" : ""}`} />
            </button>
            {/* <button
              onClick={() => setDarkMode(!darkMode)}
              className="p-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-880 text-slate-500 hover:text-purple-600 dark:hover:text-purple-400 transition-all shadow-sm"
              aria-label="Toggle visual theme state"
            >
              {darkMode ? <SunIcon className="h-4 w-4" /> : <MoonIcon className="h-4 w-4" />}
            </button> */}
          </div>
        </div>

        {/* Header Hero Section */}
        <header className="flex flex-col xl:flex-row justify-between items-start xl:items-center gap-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 md:p-8 shadow-sm">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2">
              <span className="text-purple-600 dark:text-purple-400 text-[10px] font-black uppercase tracking-[0.2em]">Institutional Merit</span>
            </div>
            <h1 className="text-3xl md:text-4xl font-black text-slate-950 dark:text-white tracking-tight">
              Talent Benchmarks
            </h1>
            <p className="text-xs text-slate-450 dark:text-slate-500 max-w-md font-medium">
              Analyze organizational growth, track dynamic satisfaction structures, and conduct secure, compliance-ready annual reviews.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row gap-3 w-full xl:w-auto shrink-0">
            <button 
              onClick={() => setIsRubricOpen(true)} 
              className="flex items-center justify-center gap-2 px-5 py-3.5 bg-white dark:bg-slate-950 hover:bg-slate-50 dark:hover:bg-slate-900 border border-slate-200 dark:border-slate-850 text-slate-700 dark:text-slate-300 rounded-xl font-bold text-xs uppercase tracking-wider transition-all shadow-sm"
            >
              <AdjustmentsVerticalIcon className="h-4 w-4 text-purple-600 dark:text-purple-400" /> Scoring Rubric
            </button>
            <button 
              onClick={handleInitiateCycle}
              className="flex items-center justify-center gap-2 px-6 py-3.5 bg-purple-600 hover:bg-purple-500 text-white border border-transparent rounded-xl font-bold text-xs uppercase tracking-wider transition-all shadow-sm"
            >
              <SparklesIcon className="h-4 w-4 stroke-[2]" /> Initiate Review Cycle
            </button>
          </div>
        </header>

        {/* Statistics Panels */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 md:gap-6">
          
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 rounded-3xl shadow-sm flex flex-col justify-between min-h-[9rem]">
            <div>
              <p className="text-[10px] font-black uppercase text-slate-400 dark:text-slate-550 tracking-wider">Avg School Score</p>
              <h3 className="text-3xl font-black text-slate-950 dark:text-white mt-1">4.2 / 5.0</h3>
            </div>
            <span className="inline-flex items-center gap-1 text-[9px] text-purple-750 dark:text-purple-400 font-bold uppercase tracking-wide bg-purple-50 dark:bg-purple-950/25 px-2.5 py-0.5 rounded-full border border-purple-100 dark:border-purple-900/30 w-fit">
              <ArrowTrendingUpIcon className="h-3 w-3" /> Top 5% in Region
            </span>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 rounded-3xl shadow-sm flex flex-col justify-between min-h-[9rem]">
            <div>
              <p className="text-[10px] font-black uppercase text-slate-400 dark:text-slate-550 tracking-wider">Student Satisfaction</p>
              <h3 className="text-3xl font-black text-slate-950 dark:text-white mt-1">89%</h3>
            </div>
            <div className="space-y-1.5">
              <div className="h-2 w-full bg-slate-100 dark:bg-slate-950 rounded-full overflow-hidden border border-slate-200/40 dark:border-slate-850">
                <div className="h-full bg-purple-600 dark:bg-purple-500 rounded-full" style={{ width: "89%" }} />
              </div>
              <p className="text-[9px] text-slate-400 dark:text-slate-550 font-bold uppercase">Dynamic institutional consensus</p>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 rounded-3xl border-b-4 border-b-purple-600 dark:border-b-purple-500 shadow-sm flex flex-col justify-between min-h-[9rem]">
            <div>
              <p className="text-[10px] font-black uppercase text-slate-400 dark:text-slate-550 tracking-wider">Review Participation</p>
              <h3 className="text-3xl font-black text-slate-950 dark:text-white mt-1">94%</h3>
            </div>
            <span className="inline-flex items-center gap-1 text-[9px] text-slate-500 dark:text-slate-400 font-bold uppercase tracking-wide">
              342 Peer Evaluations Securely Logged
            </span>
          </div>

        </div>

        {/* Ledger Panel */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl overflow-hidden shadow-sm">
          <div className="p-6 border-b border-slate-200 dark:border-slate-850 flex flex-col sm:flex-row gap-4 justify-between items-start sm:items-center bg-slate-50/50 dark:bg-slate-950/40">
            <div>
              <h3 className="text-xs font-black text-slate-950 dark:text-white uppercase tracking-widest">Annual Staff Appraisals</h3>
              <p className="text-[10px] text-slate-400 dark:text-slate-550 font-medium">Consolidated metrics from staff, peer, and student evaluations</p>
            </div>
            <button 
              onClick={handleDownloadSummary}
              className="flex items-center gap-1.5 text-xs text-purple-600 dark:text-purple-400 hover:text-purple-750 dark:hover:text-purple-300 font-bold uppercase tracking-wider transition-all"
            >
              <DocumentArrowDownIcon className="h-4 w-4" /> Export Executive Dossier
            </button>
          </div>

          <div className="overflow-x-auto">
            {isLoading ? (
              <div className="p-24 text-center text-slate-400 dark:text-slate-500 flex flex-col items-center justify-center gap-3">
                <ArrowPathIcon className="h-6 w-6 animate-spin text-purple-600 dark:text-purple-400" />
                <span className="text-xs font-bold uppercase tracking-widest animate-pulse">Calculating institutional metrics...</span>
              </div>
            ) : reviews.length === 0 ? (
              <div className="p-24 text-center text-slate-400 dark:text-slate-500 italic text-xs">
                No active performance reports mapped under this organization.
              </div>
            ) : (
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="text-[10px] font-black uppercase text-slate-400 dark:text-slate-550 tracking-widest border-b border-slate-200 dark:border-slate-850 bg-slate-50/30 dark:bg-slate-950/20">
                    <th className="py-5 px-6">Staff Member</th>
                    <th className="py-5 px-6">Overall Rating</th>
                    <th className="py-5 px-6">Student Feedback</th>
                    <th className="py-5 px-6">Peer Evaluation</th>
                    <th className="py-5 px-6">Annual Growth</th>
                    <th className="py-5 px-6 text-right">Appraisal</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-850">
                  {reviews.map((row) => (
                    <tr key={row.id} className="group hover:bg-slate-50/60 dark:hover:bg-slate-950/20 transition-colors">
                      <td className="py-5 px-6">
                        <div>
                          <p className="text-sm font-black text-slate-950 dark:text-white leading-tight">{row.staff}</p>
                          <p className="text-[10px] font-bold text-slate-400 dark:text-slate-550 mt-0.5 uppercase tracking-wide">{row.role}</p>
                        </div>
                      </td>
                      
                      <td className="py-5 px-6">
                        <div className="flex items-center gap-1 text-amber-500 dark:text-amber-400">
                          <StarSolid className="h-4.5 w-4.5" />
                          <span className="text-sm font-black text-slate-950 dark:text-white">{row.score.toFixed(1)}</span>
                        </div>
                      </td>
                      
                      <td className="py-5 px-6">
                        <div className="flex items-center gap-3">
                          <div className="w-20 h-2 bg-slate-100 dark:bg-slate-950 rounded-full overflow-hidden border border-slate-200/50 dark:border-slate-850 shrink-0">
                            <div 
                              className="h-full bg-purple-600 dark:bg-purple-500 rounded-full" 
                              style={{ width: `${row.studentFeedback}%` }} 
                            />
                          </div>
                          <span className="text-xs font-bold text-slate-600 dark:text-slate-400">{row.studentFeedback}%</span>
                        </div>
                      </td>
                      
                      <td className="py-5 px-6">
                        <div className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-400 font-bold">
                          <UserGroupIcon className="h-4 w-4 text-slate-400 dark:text-slate-500" />
                          <span>{row.peerScore.toFixed(1)} / 5.0</span>
                        </div>
                      </td>
                      
                      <td className="py-5 px-6">
                        <span className={`inline-flex items-center gap-1 text-[10px] font-black px-2.5 py-0.5 rounded-full ${
                          row.growth.startsWith("+") 
                            ? "bg-emerald-50 dark:bg-emerald-950/20 text-emerald-700 dark:text-emerald-450 border border-emerald-100 dark:border-emerald-900/30" 
                            : "bg-rose-50 dark:bg-rose-950/20 text-rose-750 dark:text-rose-450 border border-rose-100 dark:border-rose-900/30"
                        }`}>
                          {row.growth}
                        </span>
                      </td>
                      
                      <td className="py-5 px-6 text-right">
                        <button 
                          onClick={() => setSelectedDossier(row)}
                          className="px-4 py-2 bg-slate-900 dark:bg-slate-950 hover:bg-purple-600 dark:hover:bg-purple-600 hover:text-white dark:hover:text-white text-slate-300 rounded-xl text-[10px] font-black uppercase tracking-wider border border-slate-800 dark:border-slate-850 transition-all"
                        >
                          View Dossier
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>

      <ScoringRubricModal 
        isOpen={isRubricOpen} 
        onClose={() => setIsRubricOpen(false)} 
      />

      {/* --- INITIATE REVIEW CYCLE MODAL --- */}
      {isCreateModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/80 backdrop-blur-sm" onClick={() => setIsCreateModalOpen(false)} />
          <div className="relative bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 w-full max-w-xl rounded-3xl p-6 md:p-8 shadow-2xl text-slate-900 dark:text-slate-100 max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center mb-6 border-b border-slate-100 dark:border-slate-800 pb-4">
              <div>
                <h2 className="text-xl font-black text-slate-950 dark:text-white">Initiate Staff Appraisal</h2>
                <p className="text-xs text-purple-600 dark:text-purple-400 font-bold uppercase tracking-wider mt-0.5">Formal Performance Review Cycle</p>
              </div>
              <button onClick={() => setIsCreateModalOpen(false)} className="p-2 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl">
                <XMarkIcon className="h-5 w-5 text-slate-400" />
              </button>
            </div>

            <form onSubmit={handleSubmitReview} className="space-y-4">
              <div className="space-y-1">
                <label className="text-[10px] font-bold uppercase text-slate-400 tracking-wider">Staff Member</label>
                {staffList.length > 0 ? (
                  <select
                    value={formData.employeeId}
                    onChange={(e) => setFormData({ ...formData, employeeId: e.target.value })}
                    required
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-3 text-xs outline-none focus:border-purple-500"
                  >
                    <option value="">-- Select Staff Member --</option>
                    {staffList.map((s) => (
                      <option key={s.id} value={s.id}>{s.name} ({s.role})</option>
                    ))}
                  </select>
                ) : (
                  <input
                    type="text"
                    placeholder="Staff Member ID or Name"
                    value={formData.employeeId}
                    onChange={(e) => setFormData({ ...formData, employeeId: e.target.value })}
                    required
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-3 text-xs outline-none focus:border-purple-500"
                  />
                )}
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-[10px] font-bold uppercase text-slate-400 tracking-wider">Appraisal Rating</label>
                  <select
                    value={formData.rating}
                    onChange={(e) => setFormData({ ...formData, rating: e.target.value })}
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-3 text-xs outline-none focus:border-purple-500"
                  >
                    <option value="EXCELLENT">EXCELLENT (4.9 / 5.0)</option>
                    <option value="VERY_GOOD">VERY GOOD (4.3 / 5.0)</option>
                    <option value="GOOD">GOOD (3.8 / 5.0)</option>
                    <option value="SATISFACTORY">SATISFACTORY (3.2 / 5.0)</option>
                    <option value="NEEDS_IMPROVEMENT">NEEDS IMPROVEMENT (2.5 / 5.0)</option>
                    <option value="UNSATISFACTORY">UNSATISFACTORY (1.5 / 5.0)</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-bold uppercase text-slate-400 tracking-wider">Review Cycle Period</label>
                  <input
                    type="text"
                    placeholder="e.g. 2025/2026 Academic Term"
                    value={formData.reviewPeriod}
                    onChange={(e) => setFormData({ ...formData, reviewPeriod: e.target.value })}
                    required
                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-3 text-xs outline-none focus:border-purple-500"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-bold uppercase text-slate-400 tracking-wider">Demonstrated Strengths</label>
                <textarea
                  rows={2}
                  placeholder="Key competencies, achievements, and pedagogy highlights..."
                  value={formData.strengths}
                  onChange={(e) => setFormData({ ...formData, strengths: e.target.value })}
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-3 text-xs outline-none focus:border-purple-500 resize-none"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-bold uppercase text-slate-400 tracking-wider">Growth & Areas for Improvement</label>
                <textarea
                  rows={2}
                  placeholder="Target competencies requiring reinforcement or training..."
                  value={formData.weaknesses}
                  onChange={(e) => setFormData({ ...formData, weaknesses: e.target.value })}
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-3 text-xs outline-none focus:border-purple-500 resize-none"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-bold uppercase text-slate-400 tracking-wider">Key Objectives & Goals</label>
                <input
                  type="text"
                  placeholder="Target milestones for upcoming term..."
                  value={formData.goals}
                  onChange={(e) => setFormData({ ...formData, goals: e.target.value })}
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl p-3 text-xs outline-none focus:border-purple-500"
                />
              </div>

              <div className="flex gap-3 pt-4 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsCreateModalOpen(false)}
                  className="flex-1 py-3 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-xl font-bold text-xs uppercase"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="flex-1 py-3 bg-purple-600 hover:bg-purple-500 disabled:opacity-50 text-white rounded-xl font-bold text-xs uppercase shadow-md transition-all"
                >
                  {isSubmitting ? "Saving Appraisal..." : "Commit Appraisal"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* --- VIEW DOSSIER MODAL --- */}
      {selectedDossier && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/80 backdrop-blur-sm" onClick={() => setSelectedDossier(null)} />
          <div className="relative bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 w-full max-w-lg rounded-3xl p-6 md:p-8 shadow-2xl text-slate-900 dark:text-slate-100 max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-start mb-6 border-b border-slate-100 dark:border-slate-800 pb-4">
              <div>
                <span className="text-[9px] font-black uppercase text-purple-600 dark:text-purple-400 tracking-widest">Confidential Staff Dossier</span>
                <h2 className="text-2xl font-black text-slate-950 dark:text-white mt-1">{selectedDossier.staff}</h2>
                <p className="text-xs text-slate-400 font-bold uppercase tracking-wider">{selectedDossier.role}</p>
              </div>
              <button onClick={() => setSelectedDossier(null)} className="p-2 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl">
                <XMarkIcon className="h-5 w-5 text-slate-400" />
              </button>
            </div>

            <div className="space-y-4 text-xs">
              <div className="grid grid-cols-3 gap-3 bg-slate-50 dark:bg-slate-950 p-4 rounded-2xl border border-slate-100 dark:border-slate-800">
                <div>
                  <p className="text-[9px] font-bold text-slate-400 uppercase">Score</p>
                  <p className="text-lg font-black text-amber-500 mt-0.5">{selectedDossier.score.toFixed(1)} / 5.0</p>
                </div>
                <div>
                  <p className="text-[9px] font-bold text-slate-400 uppercase">Rating</p>
                  <p className="text-xs font-black text-purple-600 dark:text-purple-400 mt-1">{selectedDossier.rating || "GOOD"}</p>
                </div>
                <div>
                  <p className="text-[9px] font-bold text-slate-400 uppercase">Cycle</p>
                  <p className="text-[11px] font-bold text-slate-700 dark:text-slate-300 mt-1">{selectedDossier.reviewPeriod || "Current"}</p>
                </div>
              </div>

              <div>
                <p className="text-[10px] font-black uppercase text-slate-400 tracking-wider mb-1">Demonstrated Strengths</p>
                <div className="bg-slate-50 dark:bg-slate-950 p-3.5 rounded-xl border border-slate-100 dark:border-slate-800 text-slate-700 dark:text-slate-300 leading-relaxed">
                  {selectedDossier.strengths || "Consistently exceeds standard academic instruction benchmarks with exemplary engagement."}
                </div>
              </div>

              <div>
                <p className="text-[10px] font-black uppercase text-slate-400 tracking-wider mb-1">Areas for Development</p>
                <div className="bg-slate-50 dark:bg-slate-950 p-3.5 rounded-xl border border-slate-100 dark:border-slate-800 text-slate-700 dark:text-slate-300 leading-relaxed">
                  {selectedDossier.weaknesses || "Recommended for additional digital assessment platform certification modules."}
                </div>
              </div>

              <div>
                <p className="text-[10px] font-black uppercase text-slate-400 tracking-wider mb-1">Performance Goals</p>
                <div className="bg-slate-50 dark:bg-slate-950 p-3.5 rounded-xl border border-slate-100 dark:border-slate-800 text-slate-700 dark:text-slate-300 leading-relaxed">
                  {selectedDossier.goals || "Achieve 95% syllabus progression milestone by mid-term review."}
                </div>
              </div>

              {selectedDossier.reviewer && (
                <div className="pt-2 text-[10px] text-slate-400 font-medium">
                  Reviewer: <span className="font-bold text-slate-700 dark:text-slate-300">{selectedDossier.reviewer}</span> {selectedDossier.date ? `• ${selectedDossier.date}` : ""}
                </div>
              )}
            </div>

            <div className="mt-6 pt-4 border-t border-slate-100 dark:border-slate-800 flex justify-end">
              <button
                onClick={() => setSelectedDossier(null)}
                className="px-6 py-2.5 bg-slate-900 dark:bg-slate-800 text-white rounded-xl text-xs font-bold uppercase tracking-wider"
              >
                Close Dossier
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
};

export default PerformanceReviewsClient;