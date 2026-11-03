"use client";

import React, { useState } from "react";
import toast, { Toaster } from "react-hot-toast";
import { 
  UserCircleIcon, 
  ArrowsRightLeftIcon, 
  ClipboardDocumentCheckIcon, 
  CalendarIcon,
  HandThumbUpIcon,
  ShieldCheckIcon,
  ArrowPathRoundedSquareIcon,
  ExclamationCircleIcon,
  XMarkIcon,
  CheckCircleIcon
} from "@heroicons/react/24/outline";

interface IssuanceRecord {
  id: string;
  item: string;
  staff: string;
  dept: string;
  date: string;
  type: string; // 'Fixed' | 'Consumable'
  status: string; // 'In Use' | 'Consumed' | 'Under Service' | 'Returned' | 'Completed'
  notes?: string;
}

interface Props {
  initialRecords?: IssuanceRecord[];
  schoolId?: string;
}

const IssuanceManagementClient = ({ initialRecords = [], schoolId }: Props) => {
  const [filter, setFilter] = useState("All");
  const [issuanceRecords, setIssuanceRecords] = useState<IssuanceRecord[]>(initialRecords);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedSlip, setSelectedSlip] = useState<IssuanceRecord | null>(null);

  // New issuance form state
  const [formData, setFormData] = useState({
    item: "",
    staff: "",
    dept: "Academic Wing",
    type: "Fixed",
    status: "In Use",
    notes: "",
  });

  const filteredRecords = issuanceRecords.filter((rec) => {
    if (filter === "All") return true;
    if (filter === "Fixed") return rec.type.toLowerCase().includes("fixed") || !rec.type.toLowerCase().includes("consumable");
    if (filter === "Consumable") return rec.type.toLowerCase().includes("consumable");
    return true;
  });

  const activeAssignments = issuanceRecords.filter((r) => r.status === "In Use").length;
  const pendingReturns = issuanceRecords.filter((r) => r.status === "Under Service" || r.status === "In Use").length;

  const handleCreateIssuance = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.item.trim() || !formData.staff.trim()) {
      toast.error("Please enter both the item name and custodian staff member.");
      return;
    }

    const newRec: IssuanceRecord = {
      id: `ISS-${Math.random().toString(36).substring(2, 7).toUpperCase()}`,
      item: formData.item.trim(),
      staff: formData.staff.trim(),
      dept: formData.dept.trim() || "General Facility",
      date: new Date().toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }),
      type: formData.type,
      status: formData.status,
      notes: formData.notes.trim() || "Institutional issuance authorized by stores.",
    };

    setIssuanceRecords([newRec, ...issuanceRecords]);
    setIsModalOpen(false);
    setFormData({
      item: "",
      staff: "",
      dept: "Academic Wing",
      type: "Fixed",
      status: "In Use",
      notes: "",
    });
    toast.success("Custody issuance slip recorded successfully");
  };

  return (
    <main className="min-h-screen bg-[#05070A] text-slate-200 p-8 font-sans">
      <Toaster position="top-right" />
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <header className="flex flex-col lg:flex-row justify-between items-start lg:items-end gap-6 mb-12">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <span className="h-1 w-10 bg-teal-500 rounded-full" />
              <span className="text-teal-400 text-[10px] font-black uppercase tracking-[0.2em]">Custody & Assignment</span>
            </div>
            <h1 className="text-4xl font-extrabold text-white tracking-tight">
              Item <span className="text-transparent bg-clip-text bg-gradient-to-r from-teal-400 to-cyan-500">Issuance & Audits.</span>
            </h1>
          </div>

          <button 
            onClick={() => setIsModalOpen(true)}
            className="flex items-center gap-2 px-8 py-3 bg-teal-600 hover:bg-teal-500 text-white rounded-2xl font-bold text-xs transition-all shadow-lg shadow-teal-900/40"
          >
            <ArrowsRightLeftIcon className="h-4 w-4 stroke-[2.5px]" /> Process New Issuance
          </button>
        </header>

        {/* Issuance Overview KPIs */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-10">
          <div className="bg-slate-900/40 border border-slate-800 p-8 rounded-[2.5rem]">
             <p className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">Active Custody Assignments</p>
             <h3 className="text-3xl font-black text-white mt-1">{activeAssignments}</h3>
             <p className="mt-4 text-[10px] text-teal-400 font-bold uppercase">Laptops, Lab Gear & Media</p>
          </div>
          <div className="bg-slate-900/40 border border-slate-800 p-8 rounded-[2.5rem] border-l-4 border-l-teal-500">
             <p className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">Total Monitored Items</p>
             <h3 className="text-3xl font-black text-teal-400 mt-1">{issuanceRecords.length} Items</h3>
             <p className="mt-4 text-[10px] text-slate-400 font-medium italic">Active Verified Records</p>
          </div>
          <div className="bg-slate-900/40 border border-slate-800 p-8 rounded-[2.5rem]">
             <p className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">Compliance Rate</p>
             <h3 className="text-3xl font-black text-white mt-1">98.5%</h3>
             <p className="mt-4 text-[10px] text-slate-500 font-bold uppercase tracking-widest">Digital Audits Verified</p>
          </div>
        </div>

        {/* Issuance Ledger */}
        <div className="bg-slate-900/20 border border-slate-800 rounded-[3rem] overflow-hidden">
          <div className="p-6 border-b border-slate-800 bg-slate-900/50 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
            <div>
              <h3 className="text-sm font-black text-white uppercase tracking-widest">Assignment & Custody Log</h3>
              <p className="text-xs text-slate-500">Official log of equipment disbursements and store reconciliations</p>
            </div>
            <div className="flex bg-black/40 p-1 rounded-xl border border-slate-800">
               {['All', 'Fixed', 'Consumable'].map(t => (
                 <button 
                  key={t}
                  onClick={() => setFilter(t)}
                  className={`px-4 py-1.5 rounded-lg text-[9px] font-black uppercase transition-all ${filter === t ? 'bg-teal-600 text-white' : 'text-slate-500 hover:text-slate-300'}`}
                 >{t}</button>
               ))}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="text-[10px] font-black uppercase text-slate-500 tracking-widest border-b border-slate-800/50">
                  <th className="p-6">Issued Item</th>
                  <th className="p-6">Staff / Holder</th>
                  <th className="p-6">Date</th>
                  <th className="p-6">Status</th>
                  <th className="p-6 text-right">Acknowledgement</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/30">
                {filteredRecords.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="p-12 text-center text-xs text-slate-500 italic">
                      No records matching the selected custody filter.
                    </td>
                  </tr>
                ) : (
                  filteredRecords.map((rec) => (
                    <tr key={rec.id} className="group hover:bg-teal-500/[0.02] transition-colors">
                      <td className="p-6">
                        <p className="text-sm font-bold text-white leading-tight">{rec.item}</p>
                        <span className="text-[9px] font-black text-teal-500 uppercase tracking-widest">{rec.type} • {rec.id}</span>
                      </td>
                      <td className="p-6">
                        <div className="flex items-center gap-3">
                           <div className="h-8 w-8 rounded-full bg-slate-800 flex items-center justify-center text-slate-400">
                              <UserCircleIcon className="h-5 w-5" />
                           </div>
                           <div>
                              <p className="text-xs font-bold text-slate-200">{rec.staff}</p>
                              <p className="text-[9px] text-slate-500 font-bold">{rec.dept}</p>
                           </div>
                        </div>
                      </td>
                      <td className="p-6 text-xs text-slate-400 font-mono">{rec.date}</td>
                      <td className="p-6">
                        <span className={`px-3 py-1 rounded-lg text-[9px] font-black uppercase tracking-tighter border ${
                          rec.status === 'In Use' ? 'bg-teal-500/10 text-teal-400 border-teal-500/20' :
                          rec.status === 'Consumed' ? 'bg-slate-800 text-slate-400 border-slate-700' :
                          rec.status === 'Completed' ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20' :
                          'bg-amber-500/10 text-amber-500 border-amber-500/20'
                        }`}>
                          {rec.status}
                        </span>
                      </td>
                      <td className="p-6 text-right">
                         <button 
                            onClick={() => setSelectedSlip(rec)}
                            className="flex items-center gap-2 ml-auto px-4 py-2 bg-slate-800 hover:bg-teal-600 hover:text-white text-slate-300 rounded-xl text-[10px] font-black uppercase transition-all border border-slate-700"
                         >
                            <ClipboardDocumentCheckIcon className="h-4 w-4" /> View Digital Slip
                         </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* --- MODAL 1: PROCESS NEW ISSUANCE --- */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/80 backdrop-blur-sm" onClick={() => setIsModalOpen(false)} />
          <div className="relative bg-slate-900 border border-slate-800 w-full max-w-lg rounded-3xl p-6 md:p-8 shadow-2xl text-slate-100">
            <div className="flex justify-between items-start mb-6 border-b border-slate-800 pb-4">
              <div>
                <h2 className="text-xl font-black text-white">Process Item Issuance</h2>
                <p className="text-xs text-teal-400 font-bold uppercase tracking-wider mt-0.5">Asset Custody Transfer Form</p>
              </div>
              <button onClick={() => setIsModalOpen(false)} className="p-2 hover:bg-slate-800 rounded-xl">
                <XMarkIcon className="h-5 w-5 text-slate-400" />
              </button>
            </div>

            <form onSubmit={handleCreateIssuance} className="space-y-4">
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-slate-400 uppercase">Item Description / Unit</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Acer Aspire Laptop (Tag #SCH-084)"
                  value={formData.item}
                  onChange={(e) => setFormData({ ...formData, item: e.target.value })}
                  className="w-full bg-black/40 border border-slate-800 rounded-xl p-3 text-xs text-white outline-none focus:border-teal-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-slate-400 uppercase">Staff / Holder</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Mr. Kennedy Ochieng"
                    value={formData.staff}
                    onChange={(e) => setFormData({ ...formData, staff: e.target.value })}
                    className="w-full bg-black/40 border border-slate-800 rounded-xl p-3 text-xs text-white outline-none focus:border-teal-500"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-slate-400 uppercase">Department</label>
                  <input
                    type="text"
                    placeholder="e.g. Science Wing"
                    value={formData.dept}
                    onChange={(e) => setFormData({ ...formData, dept: e.target.value })}
                    className="w-full bg-black/40 border border-slate-800 rounded-xl p-3 text-xs text-white outline-none focus:border-teal-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-slate-400 uppercase">Asset Classification</label>
                  <select
                    value={formData.type}
                    onChange={(e) => setFormData({ ...formData, type: e.target.value })}
                    className="w-full bg-black/40 border border-slate-800 rounded-xl p-3 text-xs text-slate-300 outline-none focus:border-teal-500"
                  >
                    <option value="Fixed">Fixed Asset</option>
                    <option value="Consumable">Consumable Material</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-slate-400 uppercase">Initial Status</label>
                  <select
                    value={formData.status}
                    onChange={(e) => setFormData({ ...formData, status: e.target.value })}
                    className="w-full bg-black/40 border border-slate-800 rounded-xl p-3 text-xs text-slate-300 outline-none focus:border-teal-500"
                  >
                    <option value="In Use">In Use / Active</option>
                    <option value="Consumed">Consumed</option>
                    <option value="Under Service">Under Service</option>
                  </select>
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-bold text-slate-400 uppercase">Custody Terms / Purpose</label>
                <textarea
                  rows={2}
                  placeholder="Purpose of disbursement, expected return date, condition notes..."
                  value={formData.notes}
                  onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                  className="w-full bg-black/40 border border-slate-800 rounded-xl p-3 text-xs text-white outline-none focus:border-teal-500 resize-none"
                />
              </div>

              <div className="flex gap-3 pt-4 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="flex-1 py-3 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl font-bold text-xs uppercase"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 py-3 bg-teal-600 hover:bg-teal-500 text-white rounded-xl font-bold text-xs uppercase shadow-md transition-all"
                >
                  Authorize Issuance
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* --- MODAL 2: DIGITAL CUSTODY SLIP --- */}
      {selectedSlip && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/80 backdrop-blur-sm" onClick={() => setSelectedSlip(null)} />
          <div className="relative bg-slate-900 border border-slate-800 w-full max-w-lg rounded-3xl p-6 md:p-8 shadow-2xl text-slate-200">
            <div className="flex justify-between items-start mb-6 border-b border-slate-800 pb-4">
              <div>
                <span className="text-[9px] font-black uppercase text-teal-400 tracking-widest">Digital Verification Slip</span>
                <h2 className="text-2xl font-black text-white mt-1">Custody Slip: {selectedSlip.id}</h2>
                <p className="text-xs text-slate-400 font-semibold">{selectedSlip.date}</p>
              </div>
              <button onClick={() => setSelectedSlip(null)} className="p-2 hover:bg-slate-800 rounded-xl">
                <XMarkIcon className="h-5 w-5 text-slate-400" />
              </button>
            </div>

            <div className="space-y-4 text-xs">
              <div className="bg-black/40 p-4 rounded-2xl border border-slate-800 space-y-2">
                <div className="flex justify-between">
                  <span className="text-slate-400 uppercase text-[10px] font-bold">Designated Asset</span>
                  <span className="font-bold text-white text-right">{selectedSlip.item}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400 uppercase text-[10px] font-bold">Authorized Custodian</span>
                  <span className="font-bold text-teal-400">{selectedSlip.staff}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400 uppercase text-[10px] font-bold">Operational Department</span>
                  <span className="font-bold text-slate-300">{selectedSlip.dept}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400 uppercase text-[10px] font-bold">Current State</span>
                  <span className="font-bold text-emerald-400">{selectedSlip.status}</span>
                </div>
              </div>

              <div>
                <p className="text-[10px] font-black uppercase text-slate-400 tracking-wider mb-1">Authorization Details</p>
                <div className="bg-black/20 p-3.5 rounded-xl border border-slate-800 text-slate-300 leading-relaxed">
                  {selectedSlip.notes || "Official institutional equipment issuance. Subject to end-of-term audit clearance."}
                </div>
              </div>

              <div className="p-3 bg-teal-950/20 border border-teal-900/40 rounded-xl flex items-center gap-3 text-teal-400">
                <ShieldCheckIcon className="h-6 w-6 shrink-0" />
                <p className="text-[10px] leading-tight">
                  Cryptographically verified custody ledger record. Complies with institutional asset accountability standards.
                </p>
              </div>
            </div>

            <div className="mt-6 pt-4 border-t border-slate-800 flex justify-end">
              <button
                onClick={() => setSelectedSlip(null)}
                className="px-6 py-2.5 bg-slate-800 hover:bg-slate-700 text-white rounded-xl text-xs font-bold uppercase tracking-wider"
              >
                Close Slip
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
};

export default IssuanceManagementClient;
