"use client";

import React, { useState, useEffect } from "react";
import { 
  XMarkIcon, 
  BriefcaseIcon, 
  PlusIcon, 
  TrashIcon, 
  CheckCircleIcon,
  XCircleIcon,
  ArrowPathIcon
} from "@heroicons/react/24/outline";
import toast from "react-hot-toast";

interface Vacancy {
  id: string;
  title: string;
  department: string;
  type: string;
  openings: number;
  status: "OPEN" | "CLOSED";
  description?: string;
  deadline?: string;
  createdAt?: string;
}

interface ManageVacanciesModalProps {
  isOpen: boolean;
  onClose: () => void;
  companyId: string;
  onUpdate?: () => void;
}

export default function ManageVacanciesModal({
  isOpen,
  onClose,
  companyId,
  onUpdate,
}: ManageVacanciesModalProps) {
  const [vacancies, setVacancies] = useState<Vacancy[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isCreating, setIsCreating] = useState(false);

  // Form state
  const [title, setTitle] = useState("");
  const [department, setDepartment] = useState("");
  const [type, setType] = useState("Full-time");
  const [openings, setOpenings] = useState(1);
  const [description, setDescription] = useState("");

  const fetchVacancies = async () => {
    if (!companyId) return;
    setIsLoading(true);
    try {
      const res = await fetch(`/api/admin/vacancies?companyId=${companyId}`);
      const json = await res.json();
      if (json.success) {
        setVacancies(json.data || []);
      }
    } catch (err) {
      console.error("Failed to fetch vacancies", err);
      toast.error("Could not load vacancies");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      fetchVacancies();
    }
  }, [isOpen, companyId]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      toast.error("Please enter a job title");
      return;
    }
    setIsCreating(true);
    try {
      const res = await fetch("/api/admin/vacancies", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyId,
          title: title.trim(),
          department: department.trim() || "Academic",
          type,
          openings: Number(openings) || 1,
          description: description.trim(),
          status: "OPEN",
        }),
      });
      const json = await res.json();
      if (res.ok && json.success) {
        toast.success("Vacancy created successfully");
        setTitle("");
        setDepartment("");
        setDescription("");
        setOpenings(1);
        fetchVacancies();
        onUpdate?.();
      } else {
        toast.error(json.message || "Failed to create vacancy");
      }
    } catch {
      toast.error("Network error creating vacancy");
    } finally {
      setIsCreating(false);
    }
  };

  const handleToggleStatus = async (v: Vacancy) => {
    const nextStatus = v.status === "OPEN" ? "CLOSED" : "OPEN";
    try {
      const res = await fetch("/api/admin/vacancies", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: v.id, status: nextStatus }),
      });
      if (res.ok) {
        setVacancies((prev) =>
          prev.map((item) => (item.id === v.id ? { ...item, status: nextStatus } : item))
        );
        toast.success(`Vacancy status changed to ${nextStatus}`);
        onUpdate?.();
      } else {
        toast.error("Failed to update vacancy status");
      }
    } catch {
      toast.error("Network error updating status");
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Are you sure you want to remove this vacancy?")) return;
    try {
      const res = await fetch(`/api/admin/vacancies?id=${id}`, {
        method: "DELETE",
      });
      if (res.ok) {
        setVacancies((prev) => prev.filter((item) => item.id !== id));
        toast.success("Vacancy removed");
        onUpdate?.();
      } else {
        toast.error("Failed to delete vacancy");
      }
    } catch {
      toast.error("Network error deleting vacancy");
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/80 backdrop-blur-sm" onClick={onClose} />
      <div className="relative bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 w-full max-w-3xl rounded-3xl p-6 md:p-8 shadow-2xl text-slate-900 dark:text-slate-100 max-h-[90vh] overflow-y-auto">
        <div className="flex justify-between items-start mb-6 border-b border-slate-100 dark:border-slate-800 pb-4">
          <div className="flex items-center gap-3">
            <div className="p-3 bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-100 dark:border-indigo-900/40 rounded-2xl">
              <BriefcaseIcon className="h-6 w-6 text-indigo-600 dark:text-indigo-400" />
            </div>
            <div>
              <h2 className="text-xl font-black text-slate-950 dark:text-white">Manage Institutional Vacancies</h2>
              <p className="text-xs text-slate-400 font-medium">Control active job openings and institutional staffing positions</p>
            </div>
          </div>
          <button onClick={onClose} className="p-2 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition-colors">
            <XMarkIcon className="h-5 w-5 text-slate-400" />
          </button>
        </div>

        {/* Create Form */}
        <form onSubmit={handleCreate} className="bg-slate-50 dark:bg-slate-950 p-5 rounded-2xl border border-slate-100 dark:border-slate-800 mb-6 space-y-4">
          <p className="text-xs font-black uppercase text-indigo-600 dark:text-indigo-400 tracking-wider">Add New Vacancy</p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <input
              type="text"
              placeholder="Job Title (e.g. Senior CBC Physics Teacher)"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3 text-xs outline-none focus:border-indigo-500"
            />
            <input
              type="text"
              placeholder="Department (e.g. Sciences, Transport, Admin)"
              value={department}
              onChange={(e) => setDepartment(e.target.value)}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3 text-xs outline-none focus:border-indigo-500"
            />
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <select
              value={type}
              onChange={(e) => setType(e.target.value)}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3 text-xs outline-none focus:border-indigo-500"
            >
              <option value="Full-time">Full-time</option>
              <option value="Part-time">Part-time</option>
              <option value="Contract">Contract</option>
              <option value="Internship">Internship</option>
            </select>
            <input
              type="number"
              min={1}
              placeholder="Number of Openings"
              value={openings}
              onChange={(e) => setOpenings(Number(e.target.value))}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3 text-xs outline-none focus:border-indigo-500"
            />
            <button
              type="submit"
              disabled={isCreating}
              className="flex items-center justify-center gap-1.5 py-3 px-4 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white rounded-xl font-bold text-xs uppercase tracking-wider shadow-sm transition-all"
            >
              <PlusIcon className="h-4 w-4" />
              {isCreating ? "Saving..." : "Add Vacancy"}
            </button>
          </div>
        </form>

        {/* Existing Vacancies List */}
        <div className="space-y-3">
          <div className="flex justify-between items-center">
            <p className="text-xs font-black uppercase text-slate-400 tracking-wider">
              Current Openings ({vacancies.length})
            </p>
            {isLoading && (
              <span className="flex items-center gap-1 text-[11px] text-slate-400">
                <ArrowPathIcon className="h-3.5 w-3.5 animate-spin" /> Loading...
              </span>
            )}
          </div>

          {vacancies.length === 0 && !isLoading ? (
            <p className="text-xs text-slate-400 italic py-6 text-center">No vacancies created yet.</p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-100 dark:border-slate-800 rounded-2xl overflow-hidden">
              {vacancies.map((v) => (
                <div key={v.id} className="p-4 bg-white dark:bg-slate-900 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-slate-850 transition-colors">
                  <div>
                    <div className="flex items-center gap-2">
                      <h4 className="text-sm font-black text-slate-900 dark:text-white">{v.title}</h4>
                      <span className={`px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider ${
                        v.status === "OPEN"
                          ? "bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800"
                          : "bg-slate-100 dark:bg-slate-800 text-slate-500"
                      }`}>
                        {v.status}
                      </span>
                    </div>
                    <p className="text-xs text-slate-400 mt-0.5">
                      {v.department} • {v.type} • {v.openings} {v.openings === 1 ? "opening" : "openings"}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 self-end sm:self-auto">
                    <button
                      onClick={() => handleToggleStatus(v)}
                      className={`px-3 py-1.5 rounded-xl text-[10px] font-bold uppercase transition-all ${
                        v.status === "OPEN"
                          ? "bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300"
                          : "bg-emerald-600 hover:bg-emerald-500 text-white"
                      }`}
                    >
                      {v.status === "OPEN" ? "Mark Closed" : "Reopen"}
                    </button>
                    <button
                      onClick={() => handleDelete(v.id)}
                      className="p-2 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30 rounded-xl transition-colors"
                      title="Delete vacancy"
                    >
                      <TrashIcon className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="mt-6 pt-4 border-t border-slate-100 dark:border-slate-800 flex justify-end">
          <button
            onClick={onClose}
            className="px-6 py-2.5 bg-slate-900 dark:bg-slate-800 text-white rounded-xl text-xs font-bold uppercase tracking-wider"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}

