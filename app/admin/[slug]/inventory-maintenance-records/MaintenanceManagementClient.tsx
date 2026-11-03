"use client";

import React, { useState } from "react";
import toast, { Toaster } from "react-hot-toast";
import { 
  WrenchScrewdriverIcon, 
  ClockIcon, 
  ShieldCheckIcon, 
  ExclamationTriangleIcon,
  BoltIcon,
  TruckIcon,
  CpuChipIcon,
  BeakerIcon,
  ChevronRightIcon,
  XMarkIcon,
  CheckCircleIcon
} from "@heroicons/react/24/outline";

interface MaintenanceTask {
  id: string;
  asset: string;
  category: string;
  task: string;
  dueDate: string;
  priority: "Critical" | "High" | "Medium" | "Routine";
  status: "In Progress" | "Completed" | "Scheduled" | "Pending";
  notes?: string;
}

interface Props {
  initialTasks?: MaintenanceTask[];
  schoolId?: string;
}

const MaintenanceManagementClient = ({ initialTasks = [], schoolId }: Props) => {
  const [maintenanceTasks, setMaintenanceTasks] = useState<MaintenanceTask[]>(initialTasks);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedTask, setSelectedTask] = useState<MaintenanceTask | null>(null);

  // New task form
  const [formData, setFormData] = useState({
    asset: "",
    category: "Transport",
    task: "",
    dueDate: new Date(Date.now() + 7 * 86400000).toISOString().split("T")[0],
    priority: "Medium" as MaintenanceTask["priority"],
    status: "Scheduled" as MaintenanceTask["status"],
  });

  const criticalCount = maintenanceTasks.filter((t) => t.priority === "Critical" && t.status !== "Completed").length;
  const inProgressCount = maintenanceTasks.filter((t) => t.status === "In Progress" || t.status === "Scheduled").length;
  const completedCount = maintenanceTasks.filter((t) => t.status === "Completed").length;

  const handleCreateTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.asset.trim() || !formData.task.trim()) {
      toast.error("Please enter asset name and service task description.");
      return;
    }

    const newTask: MaintenanceTask = {
      id: `MNT-${Math.random().toString(36).substring(2, 7).toUpperCase()}`,
      asset: formData.asset.trim(),
      category: formData.category,
      task: formData.task.trim(),
      dueDate: formData.dueDate,
      priority: formData.priority,
      status: formData.status,
    };

    setMaintenanceTasks([newTask, ...maintenanceTasks]);
    setIsModalOpen(false);
    setFormData({
      asset: "",
      category: "Transport",
      task: "",
      dueDate: new Date(Date.now() + 7 * 86400000).toISOString().split("T")[0],
      priority: "Medium",
      status: "Scheduled",
    });
    toast.success("Maintenance ticket dispatched successfully");
  };

  const handleUpdateStatus = (id: string, nextStatus: MaintenanceTask["status"]) => {
    setMaintenanceTasks((prev) =>
      prev.map((t) => (t.id === id ? { ...t, status: nextStatus } : t))
    );
    if (selectedTask && selectedTask.id === id) {
      setSelectedTask((prev) => (prev ? { ...prev, status: nextStatus } : null));
    }
    toast.success(`Ticket state updated to ${nextStatus}`);
  };

  return (
    <main className="min-h-screen bg-[#05070A] text-slate-200 p-8 font-sans">
      <Toaster position="top-right" />
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <header className="flex flex-col lg:flex-row justify-between items-start lg:items-end gap-6 mb-12">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <span className="h-1 w-10 bg-amber-500 rounded-full" />
              <span className="text-amber-500 text-[10px] font-black uppercase tracking-[0.2em]">Operational Continuity</span>
            </div>
            <h1 className="text-4xl font-extrabold text-white tracking-tight">
              Service <span className="text-transparent bg-clip-text bg-gradient-to-r from-amber-400 to-rose-500">Logistics.</span>
            </h1>
          </div>

          <button 
            onClick={() => setIsModalOpen(true)}
            className="flex items-center gap-2 px-6 py-3 bg-amber-600 hover:bg-amber-500 text-white rounded-2xl font-bold text-xs transition-all shadow-lg shadow-amber-900/40"
          >
            <WrenchScrewdriverIcon className="h-4 w-4" /> Schedule Maintenance
          </button>
        </header>

        {/* Maintenance Health Metrics */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-10">
          <div className="bg-slate-900/40 border border-slate-800 p-8 rounded-[2.5rem]">
             <p className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">Active Tickets</p>
             <h3 className="text-3xl font-black text-white mt-1">{inProgressCount}</h3>
             <p className="mt-4 text-[10px] text-amber-500 font-bold uppercase tracking-widest">{criticalCount} Flagged High/Critical</p>
          </div>
          <div className="bg-slate-900/40 border border-slate-800 p-8 rounded-[2.5rem] border-b-4 border-b-amber-500">
             <p className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">Completed Services</p>
             <h3 className="text-3xl font-black text-amber-400 mt-1">{completedCount}</h3>
             <p className="mt-4 text-[10px] text-slate-400 font-medium italic">Equipment Verified Operational</p>
          </div>
          <div className="bg-slate-900/40 border border-slate-800 p-8 rounded-[2.5rem]">
             <p className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">Total Managed Assets</p>
             <h3 className="text-3xl font-black text-white mt-1">{maintenanceTasks.length}</h3>
             <p className="mt-4 text-[10px] text-emerald-400 font-bold uppercase tracking-widest">Preventative Regimen Active</p>
          </div>
        </div>

        {/* Service Queue */}
        <div className="bg-slate-900/20 border border-slate-800 rounded-[3rem] overflow-hidden">
          <div className="p-6 border-b border-slate-800 bg-slate-900/50 flex justify-between items-center">
            <h3 className="text-sm font-black text-white uppercase tracking-widest flex items-center gap-2">
               <ClockIcon className="h-5 w-5 text-amber-500" /> Current Service Queue
            </h3>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="text-[10px] font-black uppercase text-slate-500 tracking-widest border-b border-slate-800/50">
                  <th className="p-6">Asset & Category</th>
                  <th className="p-6">Task Description</th>
                  <th className="p-6">Priority</th>
                  <th className="p-6">Due Date</th>
                  <th className="p-6 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/30">
                {maintenanceTasks.map((task) => (
                  <tr key={task.id} className="group hover:bg-amber-500/[0.02] transition-colors">
                    <td className="p-6">
                      <div className="flex items-center gap-4">
                        <div className="h-10 w-10 bg-slate-800 rounded-xl flex items-center justify-center text-slate-500 group-hover:text-amber-400 transition-colors">
                          {task.category === 'Transport' && <TruckIcon className="h-5 w-5" />}
                          {task.category === 'IT' && <CpuChipIcon className="h-5 w-5" />}
                          {task.category === 'Science Lab' && <BeakerIcon className="h-5 w-5" />}
                          {task.category !== 'Transport' && task.category !== 'IT' && task.category !== 'Science Lab' && <BoltIcon className="h-5 w-5" />}
                        </div>
                        <div>
                          <p className="text-sm font-bold text-white leading-tight">{task.asset}</p>
                          <p className="text-[9px] font-black text-slate-600 uppercase mt-0.5">{task.category}</p>
                        </div>
                      </div>
                    </td>
                    <td className="p-6">
                       <p className="text-xs font-medium text-slate-300 italic">"{task.task}"</p>
                       <span className="text-[8px] font-mono text-slate-600 uppercase">{task.id}</span>
                    </td>
                    <td className="p-6">
                       <span className={`px-3 py-1 rounded-lg text-[9px] font-black uppercase tracking-tighter border ${
                         task.priority === 'Critical' ? 'bg-rose-500/10 text-rose-500 border-rose-500/20' :
                         task.priority === 'High' ? 'bg-amber-500/10 text-amber-500 border-amber-500/20' :
                         'bg-blue-500/10 text-blue-400 border-blue-500/20'
                       }`}>
                         {task.priority}
                       </span>
                    </td>
                    <td className="p-6">
                       <div className="flex flex-col">
                          <span className="text-xs font-bold text-slate-200">{task.dueDate}</span>
                          <span className={`text-[9px] font-bold uppercase ${task.status === "Completed" ? "text-emerald-400" : "text-amber-400"}`}>
                            {task.status}
                          </span>
                       </div>
                    </td>
                    <td className="p-6 text-right">
                       <button 
                          onClick={() => setSelectedTask(task)}
                          className="flex items-center gap-2 ml-auto px-4 py-2 bg-slate-800 hover:bg-amber-500 hover:text-white rounded-xl text-[10px] font-black uppercase transition-all"
                       >
                          Manage Log <ChevronRightIcon className="h-4 w-4" />
                       </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* --- MODAL 1: SCHEDULE MAINTENANCE --- */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/80 backdrop-blur-sm" onClick={() => setIsModalOpen(false)} />
          <div className="relative bg-slate-900 border border-slate-800 w-full max-w-lg rounded-3xl p-6 md:p-8 shadow-2xl text-slate-200">
            <div className="flex justify-between items-start mb-6 border-b border-slate-800 pb-4">
              <div>
                <h2 className="text-xl font-black text-white">Schedule Maintenance Service</h2>
                <p className="text-xs text-amber-500 font-bold uppercase tracking-wider mt-0.5">Fleet & Campus Infrastructure</p>
              </div>
              <button onClick={() => setIsModalOpen(false)} className="p-2 hover:bg-slate-800 rounded-xl">
                <XMarkIcon className="h-5 w-5 text-slate-400" />
              </button>
            </div>

            <form onSubmit={handleCreateTask} className="space-y-4">
              <div className="space-y-1">
                <label className="text-[10px] font-bold text-slate-400 uppercase">Asset Name / Unit</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Science Lab Autoclave Unit"
                  value={formData.asset}
                  onChange={(e) => setFormData({ ...formData, asset: e.target.value })}
                  className="w-full bg-black/40 border border-slate-800 rounded-xl p-3 text-xs text-white outline-none focus:border-amber-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-slate-400 uppercase">Category</label>
                  <select
                    value={formData.category}
                    onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                    className="w-full bg-black/40 border border-slate-800 rounded-xl p-3 text-xs text-slate-300 outline-none focus:border-amber-500"
                  >
                    <option value="Transport">Transport (Fleet / Buses)</option>
                    <option value="IT">IT & Computer Labs</option>
                    <option value="Science Lab">Science Lab & Chemistry</option>
                    <option value="Facilities">Campus Facilities & Power</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-slate-400 uppercase">Priority Class</label>
                  <select
                    value={formData.priority}
                    onChange={(e) => setFormData({ ...formData, priority: e.target.value as any })}
                    className="w-full bg-black/40 border border-slate-800 rounded-xl p-3 text-xs text-slate-300 outline-none focus:border-amber-500"
                  >
                    <option value="Critical">Critical Priority</option>
                    <option value="High">High Priority</option>
                    <option value="Medium">Medium Priority</option>
                    <option value="Routine">Routine Inspection</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-slate-400 uppercase">Target Due Date</label>
                  <input
                    type="date"
                    required
                    value={formData.dueDate}
                    onChange={(e) => setFormData({ ...formData, dueDate: e.target.value })}
                    className="w-full bg-black/40 border border-slate-800 rounded-xl p-3 text-xs text-white outline-none focus:border-amber-500"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-bold text-slate-400 uppercase">Initial State</label>
                  <select
                    value={formData.status}
                    onChange={(e) => setFormData({ ...formData, status: e.target.value as any })}
                    className="w-full bg-black/40 border border-slate-800 rounded-xl p-3 text-xs text-slate-300 outline-none focus:border-amber-500"
                  >
                    <option value="Scheduled">Scheduled</option>
                    <option value="In Progress">In Progress</option>
                  </select>
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-bold text-slate-400 uppercase">Service Description / Scope</label>
                <textarea
                  rows={2}
                  required
                  placeholder="Detail mechanical, electrical, or calibration procedures needed..."
                  value={formData.task}
                  onChange={(e) => setFormData({ ...formData, task: e.target.value })}
                  className="w-full bg-black/40 border border-slate-800 rounded-xl p-3 text-xs text-white outline-none focus:border-amber-500 resize-none"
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
                  className="flex-1 py-3 bg-amber-600 hover:bg-amber-500 text-white rounded-xl font-bold text-xs uppercase shadow-md transition-all"
                >
                  Dispatch Service Ticket
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* --- MODAL 2: MANAGE SERVICE LOG --- */}
      {selectedTask && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/80 backdrop-blur-sm" onClick={() => setSelectedTask(null)} />
          <div className="relative bg-slate-900 border border-slate-800 w-full max-w-lg rounded-3xl p-6 md:p-8 shadow-2xl text-slate-200">
            <div className="flex justify-between items-start mb-6 border-b border-slate-800 pb-4">
              <div>
                <span className="text-[9px] font-black uppercase text-amber-500 tracking-widest">Maintenance Ticket</span>
                <h2 className="text-xl font-black text-white mt-1">{selectedTask.id}</h2>
                <p className="text-xs text-slate-400 font-semibold">{selectedTask.asset}</p>
              </div>
              <button onClick={() => setSelectedTask(null)} className="p-2 hover:bg-slate-800 rounded-xl">
                <XMarkIcon className="h-5 w-5 text-slate-400" />
              </button>
            </div>

            <div className="space-y-4 text-xs">
              <div className="bg-black/40 p-4 rounded-2xl border border-slate-800 space-y-2">
                <div className="flex justify-between">
                  <span className="text-slate-400 uppercase text-[10px] font-bold">Category</span>
                  <span className="font-bold text-white">{selectedTask.category}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400 uppercase text-[10px] font-bold">Priority</span>
                  <span className="font-bold text-amber-400">{selectedTask.priority}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400 uppercase text-[10px] font-bold">Scheduled Due Date</span>
                  <span className="font-bold text-slate-200">{selectedTask.dueDate}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400 uppercase text-[10px] font-bold">Current State</span>
                  <span className="font-bold text-emerald-400">{selectedTask.status}</span>
                </div>
              </div>

              <div>
                <p className="text-[10px] font-black uppercase text-slate-400 tracking-wider mb-1">Service Task Scope</p>
                <div className="bg-black/20 p-3.5 rounded-xl border border-slate-800 text-slate-300 leading-relaxed">
                  {selectedTask.task}
                </div>
              </div>

              <div>
                <p className="text-[10px] font-black text-slate-400 uppercase tracking-wider mb-2">Update Ticket Status</p>
                <div className="flex gap-2">
                  {(["Scheduled", "In Progress", "Completed"] as const).map((st) => (
                    <button
                      key={st}
                      onClick={() => handleUpdateStatus(selectedTask.id, st)}
                      className={`flex-1 py-2 text-[10px] font-black uppercase rounded-xl border transition-all ${
                        selectedTask.status === st
                          ? "bg-amber-500/10 border-amber-500/40 text-amber-400"
                          : "bg-black/20 border-slate-800 hover:text-white text-slate-500"
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="mt-6 pt-4 border-t border-slate-800 flex justify-end">
              <button
                onClick={() => setSelectedTask(null)}
                className="px-6 py-2.5 bg-slate-800 hover:bg-slate-700 text-white rounded-xl text-xs font-bold uppercase tracking-wider"
              >
                Close Ticket
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
};

export default MaintenanceManagementClient;
