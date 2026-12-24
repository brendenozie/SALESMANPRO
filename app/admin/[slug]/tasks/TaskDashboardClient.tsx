"use client";

import React, { useEffect, useState, useMemo } from "react";
import {
  ClipboardDocumentCheckIcon,
  ArrowPathIcon,
  CheckCircleIcon,
  ClockIcon,
  CalendarIcon,
  PlusIcon,
  TrashIcon,
  XMarkIcon,
} from "@heroicons/react/24/outline";

export type TaskItem = {
  id: string;
  taskName: string;
  dueDate: string;
  dueTime: string;
  description: string;
  icon: string;
  status: "PENDING" | "IN_PROGRESS" | "COMPLETED" | "CANCELED" | string;
  priority?: "LOW" | "MEDIUM" | "HIGH" | string;
  assignedToId?: string | null;
  assignedToName?: string | null;
};

type Props = {
  tasksData: TaskItem[];
  companyId: string;
  slug: string;
  /** Managers hand out, change and delete work. Others see and move their own. */
  canManage?: boolean;
};

const COLUMNS = [
  { id: "PENDING", label: "Backlog", icon: ClipboardDocumentCheckIcon, badge: "bg-amber-500/10 text-amber-600 dark:text-amber-400" },
  { id: "IN_PROGRESS", label: "In Progress", icon: ArrowPathIcon, badge: "bg-blue-500/10 text-blue-600 dark:text-blue-400" },
  { id: "COMPLETED", label: "Finished", icon: CheckCircleIcon, badge: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400" },
] as const;

export default function TaskDashboard({ tasksData, companyId, canManage = false }: Props) {
  const [team, setTeam] = useState<Array<{ id: string; name: string }>>([]);
  useEffect(() => {
    if (!canManage) return;
    fetch(`/api/admin/tasks?team=1&companyId=${encodeURIComponent(companyId)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((json) => setTeam(json?.data || []))
      .catch(() => undefined);
  }, [canManage, companyId]);
  const [tasks, setTasks] = useState<TaskItem[]>(tasksData || []);
  const [draggedOverStatus, setDraggedOverStatus] = useState<string | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({
    taskName: "",
    description: "",
    dueDate: new Date().toISOString().split("T")[0],
    dueTime: "09:00",
    priority: "MEDIUM" as "LOW" | "MEDIUM" | "HIGH",
    assignedToId: "",
  });

  const groupedTasks = useMemo(() => {
    const groups: Record<string, TaskItem[]> = { PENDING: [], IN_PROGRESS: [], COMPLETED: [] };
    for (const task of tasks) {
      const normalized =
        task.status === "ongoing" || task.status === "IN_PROGRESS"
          ? "IN_PROGRESS"
          : task.status === "completed" || task.status === "COMPLETED"
          ? "COMPLETED"
          : "PENDING";
      groups[normalized].push(task);
    }
    return groups;
  }, [tasks]);

  const handleDragStart = (e: React.DragEvent, taskId: string) => {
    e.dataTransfer.setData("taskId", taskId);
    e.dataTransfer.effectAllowed = "move";
  };

  const handleStatusChange = async (taskId: string, newStatus: string) => {
    const previous = tasks;
    setTasks((prev) => prev.map((t) => (t.id === taskId ? { ...t, status: newStatus } : t)));
    setError(null);
    try {
      const res = await fetch(`/api/admin/tasks?companyId=${encodeURIComponent(companyId)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: taskId, status: newStatus, companyId }),
      });
      if (!res.ok) throw new Error("Failed to update task status");
    } catch (err: any) {
      setTasks(previous);
      setError(err?.message || "Could not save task status");
    }
  };

  const handleAssign = async (taskId: string, assignedToId: string) => {
    const previous = tasks;
    setTasks((prev) => prev.map((t) => (t.id === taskId ? { ...t, assignedToId: assignedToId || null } : t)));
    setError(null);
    try {
      const res = await fetch(`/api/admin/tasks?companyId=${encodeURIComponent(companyId)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: taskId, assignedToId, companyId }),
      });
      if (!res.ok) throw new Error((await res.json().catch(() => null))?.message || "The task was not assigned.");
    } catch (err: any) {
      setTasks(previous);
      setError(err?.message || "The task was not assigned.");
    }
  };

  const handleDrop = (e: React.DragEvent, newStatus: string) => {
    e.preventDefault();
    setDraggedOverStatus(null);
    const taskId = e.dataTransfer.getData("taskId");
    if (taskId) {
      void handleStatusChange(taskId, newStatus);
    }
  };

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.taskName.trim()) return;
    setIsSubmitting(true);
    setError(null);
    try {
      const res = await fetch(`/api/admin/tasks?companyId=${encodeURIComponent(companyId)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, companyId }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.message || "Failed to create task");
      }
      const created = json.data;
      setTasks((prev) => [
        {
          id: created.id,
          taskName: created.taskName,
          description: created.description || "",
          dueDate: created.dueDate ? new Date(created.dueDate).toISOString().split("T")[0] : "",
          dueTime: created.dueTime || "09:00",
          icon: created.icon || "",
          status: created.status || "PENDING",
          priority: created.priority || "MEDIUM",
          assignedToId: created.assignedToId,
          assignedToName: created.assignedToName,
        },
        ...prev,
      ]);
      setForm({
        taskName: "",
        description: "",
        dueDate: new Date().toISOString().split("T")[0],
        dueTime: "09:00",
        priority: "MEDIUM",
        assignedToId: "",
      });
      setIsModalOpen(false);
    } catch (err: any) {
      setError(err?.message || "Could not create task");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteTask = async (taskId: string) => {
    const previous = tasks;
    setTasks((prev) => prev.filter((t) => t.id !== taskId));
    try {
      const res = await fetch(
        `/api/admin/tasks?id=${encodeURIComponent(taskId)}&companyId=${encodeURIComponent(companyId)}`,
        { method: "DELETE" }
      );
      if (!res.ok) throw new Error("Failed to delete task");
    } catch (err: any) {
      setTasks(previous);
      setError(err?.message || "Could not delete task");
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 p-4 lg:p-8 transition-colors duration-300">
      <div className="max-w-7xl mx-auto space-y-6">
        <header className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
          <div>
            <h1 className="text-3xl font-black text-slate-900 dark:text-white tracking-tight">
              Action Items &amp; <span className="text-indigo-600 dark:text-indigo-400">Follow-Ups</span>
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
              {canManage ? "Give work to your team and follow it here." : "The work you have been given. Move it as you go."}
            </p>
          </div>
          {canManage && <button
            onClick={() => setIsModalOpen(true)}
            className="flex items-center gap-2 px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-2xl text-sm font-bold shadow-sm transition"
          >
            <PlusIcon className="h-4 w-4" />
            <span>New Task</span>
          </button>}
        </header>

        {error && (
          <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs font-semibold text-rose-700 dark:text-rose-300">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {COLUMNS.map((col) => {
            const colTasks = groupedTasks[col.id] || [];
            return (
              <div
                key={col.id}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDraggedOverStatus(col.id);
                }}
                onDragLeave={() => setDraggedOverStatus(null)}
                onDrop={(e) => handleDrop(e, col.id)}
                className={`rounded-3xl p-5 bg-white dark:bg-slate-900 border transition ${
                  draggedOverStatus === col.id
                    ? "border-indigo-500 ring-2 ring-indigo-500/20"
                    : "border-slate-200 dark:border-slate-800"
                }`}
              >
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-2">
                    <span className={`p-2 rounded-xl ${col.badge}`}>
                      <col.icon className="w-4 h-4" />
                    </span>
                    <h2 className="font-bold text-slate-900 dark:text-white text-sm">{col.label}</h2>
                  </div>
                  <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                    {colTasks.length}
                  </span>
                </div>

                <div className="space-y-3 min-h-[220px]">
                  {colTasks.length === 0 ? (
                    <div className="py-10 text-center text-xs text-slate-400 dark:text-slate-500 border border-dashed border-slate-200 dark:border-slate-800 rounded-2xl">
                      No tasks in {col.label.toLowerCase()}
                    </div>
                  ) : (
                    colTasks.map((task) => (
                      <div
                        key={task.id}
                        draggable
                        onDragStart={(e) => handleDragStart(e, task.id)}
                        className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/60 cursor-grab active:cursor-grabbing space-y-2"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span
                            className={`text-[10px] font-black uppercase px-2 py-0.5 rounded-md ${
                              task.priority === "HIGH"
                                ? "bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300"
                                : task.priority === "LOW"
                                ? "bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300"
                                : "bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300"
                            }`}
                          >
                            {task.priority || "MEDIUM"}
                          </span>
                          {canManage && <button
                            aria-label={`Delete ${task.taskName}`}
                            onClick={() => handleDeleteTask(task.id)}
                            className="text-slate-400 hover:text-rose-500 transition"
                            title="Delete task"
                          >
                            <TrashIcon className="w-4 h-4" />
                          </button>}
                        </div>
                        <p className="font-bold text-sm text-slate-900 dark:text-white">{task.taskName}</p>
                        {task.description && (
                          <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2">{task.description}</p>
                        )}
                        <div className="flex items-center justify-between pt-2 border-t border-slate-200/60 dark:border-slate-700/60 text-[11px] text-slate-500 dark:text-slate-400">
                          <span className="flex items-center gap-1">
                            <CalendarIcon className="w-3.5 h-3.5" />
                            {task.dueDate || "No date"}
                          </span>
                          <span className="flex items-center gap-1">
                            <ClockIcon className="w-3.5 h-3.5" />
                            {task.dueTime}
                          </span>
                        </div>
                        <div className="flex gap-2 text-xs">
                          <select
                            aria-label={`Status of ${task.taskName}`}
                            value={col.id}
                            onChange={(e) => handleStatusChange(task.id, e.target.value)}
                            className="min-w-0 flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1.5 text-slate-700 dark:text-slate-200"
                          >
                            {COLUMNS.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
                          </select>
                          {canManage && (
                            <select
                              aria-label={`Who does ${task.taskName}`}
                              value={task.assignedToId || ""}
                              onChange={(e) => handleAssign(task.id, e.target.value)}
                              className="min-w-0 flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1.5 text-slate-700 dark:text-slate-200"
                            >
                              <option value="">Nobody yet</option>
                              {task.assignedToId && !team.some((p) => p.id === task.assignedToId) && <option value={task.assignedToId}>{task.assignedToName || "Assigned"}</option>}
                              {team.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                            </select>
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
          <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">Create Follow-Up Task</h3>
              <button onClick={() => setIsModalOpen(false)} className="text-slate-400 hover:text-slate-600">
                <XMarkIcon className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreateTask} className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">Task Title</label>
                <input
                  type="text"
                  required
                  value={form.taskName}
                  onChange={(e) => setForm({ ...form, taskName: e.target.value })}
                  placeholder="e.g. Send proposal to executive client"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">Notes</label>
                <textarea
                  rows={2}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  className="w-full px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label htmlFor="task-assignee" className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">Who does it</label>
                <select
                  id="task-assignee"
                  value={form.assignedToId}
                  onChange={(e) => setForm({ ...form, assignedToId: e.target.value })}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white"
                >
                  <option value="">Decide later</option>
                  {team.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">Due Date</label>
                  <input
                    type="date"
                    value={form.dueDate}
                    onChange={(e) => setForm({ ...form, dueDate: e.target.value })}
                    className="w-full px-2.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">Time</label>
                  <input
                    type="time"
                    value={form.dueTime}
                    onChange={(e) => setForm({ ...form, dueTime: e.target.value })}
                    className="w-full px-2.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">Priority</label>
                  <select
                    value={form.priority}
                    onChange={(e) => setForm({ ...form, priority: e.target.value as any })}
                    className="w-full px-2.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
                  >
                    <option value="LOW">Low</option>
                    <option value="MEDIUM">Medium</option>
                    <option value="HIGH">High</option>
                  </select>
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white disabled:opacity-50"
                >
                  {isSubmitting ? "Saving..." : "Create Task"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
