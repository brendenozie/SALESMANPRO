"use client";

import React, { useState, useEffect, useMemo, useCallback } from "react";
import toast, { Toaster } from "react-hot-toast";
import {
  CalendarDaysIcon,
  UsersIcon,
  AcademicCapIcon,
  CheckCircleIcon,
  XCircleIcon,
  ClockIcon,
  ArrowDownCircleIcon,
  PaperAirplaneIcon,
  ArrowPathIcon,
  SparklesIcon,
  DocumentArrowDownIcon,
} from "@heroicons/react/24/outline";

interface StudentRosterItem {
  id: string;
  name: string;
  admissionNumber: string;
  classroomId: string | null;
  classroomName: string;
  academicLevelName: string;
  avatar: string | null;
  attendanceRecordId: string | null;
  status: "PRESENT" | "ABSENT" | "TARDY" | "EXCUSED" | "UNMARKED";
  reason: string;
}

interface ClassroomItem {
  id: string;
  name: string;
  academicLevelId?: string | null;
}

interface TeachersAttendancePageProps {
  companyId: string;
  schoolSlug: string;
  companyName: string;
  teacherName: string;
}

export default function TeachersAttendancePage({
  companyId,
  schoolSlug,
  companyName,
  teacherName,
}: TeachersAttendancePageProps) {
  const [selectedDate, setSelectedDate] = useState(
    new Date().toISOString().split("T")[0],
  );
  const [selectedClassId, setSelectedClassId] = useState<string>("All");
  const [classrooms, setClassrooms] = useState<ClassroomItem[]>([]);
  const [students, setStudents] = useState<StudentRosterItem[]>([]);
  const [attendanceState, setAttendanceState] = useState<
    Record<string, { status: "PRESENT" | "ABSENT" | "TARDY" | "EXCUSED"; reason: string }>
  >({});
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isOnline, setIsOnline] = useState<boolean>(true);
  const [pendingOfflineCount, setPendingOfflineCount] = useState<number>(0);

  const checkOfflineQueue = useCallback(() => {
    try {
      const raw = localStorage.getItem("SALESMANPRO_OFFLINE_ATTENDANCE_QUEUE");
      const list = raw ? JSON.parse(raw) : [];
      setPendingOfflineCount(Array.isArray(list) ? list.length : 0);
    } catch {
      // ignore
    }
  }, []);

  // Fetch live attendance data from /api/admin/attendance
  const fetchAttendance = useCallback(async () => {
    if (!companyId) return;
    setIsLoading(true);
    try {
      const url = `/api/admin/attendance?companyId=${encodeURIComponent(
        companyId,
      )}&date=${encodeURIComponent(selectedDate)}&classroomId=${encodeURIComponent(
        selectedClassId,
      )}`;
      const res = await fetch(url);
      const result = await res.json();

      if (result.success && result.data) {
        setClassrooms(result.data.classrooms || []);
        const roster: StudentRosterItem[] = result.data.students || [];
        setStudents(roster);

        // Prepopulate current state
        const stateMap: Record<
          string,
          { status: "PRESENT" | "ABSENT" | "TARDY" | "EXCUSED"; reason: string }
        > = {};
        roster.forEach((s) => {
          stateMap[s.id] = {
            status:
              s.status === "UNMARKED"
                ? "PRESENT"
                : (s.status as "PRESENT" | "ABSENT" | "TARDY" | "EXCUSED"),
            reason: s.reason || "",
          };
        });
        setAttendanceState(stateMap);
      } else {
        toast.error(result.message || "Failed to load classroom roster.");
      }
    } catch (err: any) {
      console.error("[TEACHER_ATTENDANCE_FETCH_ERROR]", err);
      toast.error("Failed to load attendance records.");
    } finally {
      setIsLoading(false);
    }
  }, [companyId, selectedDate, selectedClassId]);

  const syncOfflineQueue = useCallback(async () => {
    try {
      const raw = localStorage.getItem("SALESMANPRO_OFFLINE_ATTENDANCE_QUEUE");
      const list = raw ? JSON.parse(raw) : [];
      if (!Array.isArray(list) || list.length === 0) return;

      let synced = 0;
      const remaining = [];

      for (const item of list) {
        try {
          const res = await fetch("/api/admin/attendance", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              companyId: item.companyId,
              date: item.date,
              records: item.records,
            }),
          });
          const result = await res.json();
          if (res.ok && result.success) {
            synced++;
          } else {
            remaining.push(item);
          }
        } catch {
          remaining.push(item);
        }
      }

      localStorage.setItem("SALESMANPRO_OFFLINE_ATTENDANCE_QUEUE", JSON.stringify(remaining));
      setPendingOfflineCount(remaining.length);

      if (synced > 0) {
        toast.success(`Synced ${synced} offline roll call batch(es) to server!`);
        fetchAttendance();
      }
    } catch (e) {
      console.error("Error syncing offline attendance queue:", e);
    }
  }, [fetchAttendance]);

  useEffect(() => {
    fetchAttendance();
  }, [fetchAttendance]);

  useEffect(() => {
    setIsOnline(typeof navigator !== "undefined" ? navigator.onLine : true);
    const handleOnline = () => {
      setIsOnline(true);
      toast.success("Online connection restored! Syncing offline queue...");
      syncOfflineQueue();
    };
    const handleOffline = () => {
      setIsOnline(false);
      toast("You are offline. Roll calls will be saved locally on your device.", { icon: "📶" });
    };

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    checkOfflineQueue();

    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, [checkOfflineQueue, syncOfflineQueue]);

  // Filter students based on selected classroom
  const filteredStudents = useMemo(() => {
    if (selectedClassId === "All") return students;
    return students.filter(
      (s) =>
        s.classroomId === selectedClassId ||
        s.classroomName === selectedClassId ||
        s.id === selectedClassId,
    );
  }, [students, selectedClassId]);

  // Real-time KPI calculations
  const stats = useMemo(() => {
    let present = 0;
    let absent = 0;
    let tardy = 0;
    let excused = 0;

    filteredStudents.forEach((s) => {
      const entry = attendanceState[s.id];
      const status = entry?.status || "PRESENT";
      if (status === "PRESENT") present++;
      else if (status === "ABSENT") absent++;
      else if (status === "TARDY") tardy++;
      else if (status === "EXCUSED") excused++;
    });

    const total = filteredStudents.length;
    const rate = total > 0 ? Math.round(((present + tardy) / total) * 100) : 0;
    return { total, present, absent, tardy, excused, rate };
  }, [filteredStudents, attendanceState]);

  // Handle individual status change
  const handleStatusChange = (
    studentId: string,
    status: "PRESENT" | "ABSENT" | "TARDY" | "EXCUSED",
  ) => {
    setAttendanceState((prev) => ({
      ...prev,
      [studentId]: {
        ...(prev[studentId] || { reason: "" }),
        status,
      },
    }));
  };

  // Mark all filtered students as present
  const handleMarkAllPresent = () => {
    setAttendanceState((prev) => {
      const updated = { ...prev };
      filteredStudents.forEach((s) => {
        updated[s.id] = {
          ...(updated[s.id] || { reason: "" }),
          status: "PRESENT",
        };
      });
      return updated;
    });
    toast.success("Marked all students as Present!");
  };

  // Save attendance to live Prisma database via POST /api/admin/attendance
  const handleSaveAttendance = async () => {
    if (filteredStudents.length === 0) {
      toast.error("No students to record.");
      return;
    }

    setIsSaving(true);
    const toastId = toast.loading("Saving attendance records to database...");

    try {
      const payloadRecords = filteredStudents.map((s) => {
        const state = attendanceState[s.id] || { status: "PRESENT", reason: "" };
        return {
          studentId: s.id,
          status: state.status,
          reason: state.reason || undefined,
          classroomId: s.classroomId || undefined,
        };
      });

      // OFFLINE MODE: Save to device localStorage if offline
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        const raw = localStorage.getItem("SALESMANPRO_OFFLINE_ATTENDANCE_QUEUE");
        const queue = raw ? JSON.parse(raw) : [];
        queue.push({
          companyId,
          date: selectedDate,
          records: payloadRecords,
          savedAt: new Date().toISOString(),
        });
        localStorage.setItem("SALESMANPRO_OFFLINE_ATTENDANCE_QUEUE", JSON.stringify(queue));
        setPendingOfflineCount(queue.length);
        setIsSaving(false);
        toast.success(
          `Offline Mode: Cached roll call for ${payloadRecords.length} students on device. Will auto-sync when online.`,
          { id: toastId, icon: "💾" }
        );
        return;
      }

      const res = await fetch("/api/admin/attendance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyId,
          date: selectedDate,
          records: payloadRecords,
        }),
      });

      const result = await res.json();
      if (!res.ok || !result.success) {
        throw new Error(result.message || "Failed to save attendance.");
      }

      toast.success(
        `Successfully saved attendance for ${payloadRecords.length} students!`,
        { id: toastId },
      );
      await fetchAttendance();
    } catch (err: any) {
      console.error("[SAVE_ATTENDANCE_ERROR]", err);
      // Fallback save to offline queue on network exception
      try {
        const raw = localStorage.getItem("SALESMANPRO_OFFLINE_ATTENDANCE_QUEUE");
        const queue = raw ? JSON.parse(raw) : [];
        const payloadRecords = filteredStudents.map((s) => {
          const state = attendanceState[s.id] || { status: "PRESENT", reason: "" };
          return {
            studentId: s.id,
            status: state.status,
            reason: state.reason || undefined,
            classroomId: s.classroomId || undefined,
          };
        });
        queue.push({
          companyId,
          date: selectedDate,
          records: payloadRecords,
          savedAt: new Date().toISOString(),
        });
        localStorage.setItem("SALESMANPRO_OFFLINE_ATTENDANCE_QUEUE", JSON.stringify(queue));
        setPendingOfflineCount(queue.length);
        toast.success(
          `Network interruption: Cached roll call locally on device (${queue.length} pending).`,
          { id: toastId, icon: "💾" }
        );
      } catch {
        toast.error(err.message || "Error saving attendance.", { id: toastId });
      }
    } finally {
      setIsSaving(false);
    }
  };

  const formattedDate = new Date(selectedDate).toLocaleDateString("en-US", {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
  });

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-8 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 min-h-screen font-sans">
      <Toaster position="top-right" />

      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-slate-100 dark:bg-slate-800/40 p-6 rounded-3xl border border-slate-300 dark:border-slate-700/60 backdrop-blur-xl">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="h-2 w-8 bg-emerald-500 rounded-full" />
            <span className="text-emerald-700 dark:text-emerald-400 text-xs font-bold uppercase tracking-widest">
              Live Classroom Roster & Roll Call
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
            Daily Student <span className="text-transparent bg-clip-text bg-gradient-to-r from-emerald-400 to-teal-400">Attendance</span>
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-1">
            {companyName} • Logged in as: <span className="font-semibold text-slate-800 dark:text-slate-200">{teacherName}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {/* Offline Mode Indicator */}
          {!isOnline && (
            <span className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/40 text-xs font-bold animate-pulse">
              <span className="w-2 h-2 rounded-full bg-amber-400" />
              Offline Mode
            </span>
          )}

          {/* Pending Offline Sync Button */}
          {pendingOfflineCount > 0 && (
            <button
              onClick={syncOfflineQueue}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600/30 hover:bg-emerald-600/50 text-emerald-700 dark:text-emerald-300 text-xs font-bold rounded-xl border border-emerald-500/50 transition"
              title="Sync cached offline roll call entries to server"
            >
              <ArrowPathIcon className="h-3.5 w-3.5" />
              Sync {pendingOfflineCount} Pending
            </button>
          )}

          <button
            onClick={fetchAttendance}
            disabled={isLoading}
            className="flex items-center gap-2 px-4 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 text-sm font-semibold rounded-xl border border-slate-300 dark:border-slate-600 transition"
          >
            <ArrowPathIcon className={`h-4 w-4 ${isLoading ? "animate-spin" : ""}`} />
            Refresh
          </button>
          <a
            href={`/api/admin/attendance/monthly-register?companyId=${encodeURIComponent(companyId)}&year=${new Date(selectedDate).getFullYear()}&month=${new Date(selectedDate).getMonth() + 1}${selectedClassId && selectedClassId !== "All" ? `&class=${encodeURIComponent(selectedClassId)}` : ""}`}
            download
            className="flex items-center gap-2 px-4 py-2 bg-blue-600/30 hover:bg-blue-600/50 text-blue-700 dark:text-blue-300 text-sm font-semibold rounded-xl border border-blue-500/40 transition"
            title="Download official Kenya Ministry of Education 30-Day Monthly Attendance Register"
          >
            <DocumentArrowDownIcon className="h-4 w-4" />
            Monthly Register
          </a>
          <button
            onClick={handleMarkAllPresent}
            className="flex items-center gap-2 px-4 py-2 bg-indigo-600/30 hover:bg-indigo-600/50 text-indigo-700 dark:text-indigo-300 text-sm font-semibold rounded-xl border border-indigo-500/40 transition"
          >
            <SparklesIcon className="h-4 w-4" />
            Mark All Present
          </button>
          <button
            onClick={handleSaveAttendance}
            disabled={isSaving}
            className="flex items-center gap-2 px-5 py-2.5 bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-600 hover:to-teal-600 text-white font-bold text-sm rounded-xl shadow-lg shadow-emerald-500/20 transition disabled:opacity-50"
          >
            <PaperAirplaneIcon className="h-4 w-4" />
            {isSaving ? "Saving..." : "Save Attendance"}
          </button>
        </div>
      </div>

      {/* Control Bar: Date & Classroom Selector */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 bg-slate-100/60 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-300 dark:border-slate-700">
        <div>
          <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider mb-1 flex items-center gap-1.5">
            <CalendarDaysIcon className="h-4 w-4 text-emerald-700 dark:text-emerald-400" /> Date
          </label>
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            className="w-full px-4 py-2.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white font-medium focus:ring-2 focus:ring-emerald-500 outline-none"
          />
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider mb-1 flex items-center gap-1.5">
            <AcademicCapIcon className="h-4 w-4 text-indigo-700 dark:text-indigo-400" /> Class / Stream
          </label>
          <select
            value={selectedClassId}
            onChange={(e) => setSelectedClassId(e.target.value)}
            className="w-full px-4 py-2.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white font-medium focus:ring-2 focus:ring-emerald-500 outline-none"
          >
            <option value="All">All Classes ({classrooms.length} classes available)</option>
            {classrooms.map((cls) => (
              <option key={cls.id} value={cls.id}>
                {cls.name}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-end">
          <div className="bg-white/80 dark:bg-slate-900/80 p-3 rounded-xl border border-slate-300 dark:border-slate-700 w-full text-center">
            <span className="text-xs text-slate-600 dark:text-slate-400">Effective Record Date: </span>
            <span className="text-xs font-bold text-emerald-700 dark:text-emerald-400">{formattedDate}</span>
          </div>
        </div>
      </div>

      {/* KPI Stats Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
        <div className="bg-slate-100 dark:bg-slate-800/40 p-4 rounded-2xl border border-slate-300 dark:border-slate-700 flex items-center gap-3">
          <div className="p-3 bg-blue-500/10 text-blue-700 dark:text-blue-400 rounded-xl">
            <UsersIcon className="h-6 w-6" />
          </div>
          <div>
            <p className="text-xs text-slate-600 dark:text-slate-400 uppercase font-semibold">Total Roster</p>
            <p className="text-2xl font-black text-slate-900 dark:text-white">{stats.total}</p>
          </div>
        </div>

        <div className="bg-slate-100 dark:bg-slate-800/40 p-4 rounded-2xl border border-slate-300 dark:border-slate-700 flex items-center gap-3">
          <div className="p-3 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 rounded-xl">
            <CheckCircleIcon className="h-6 w-6" />
          </div>
          <div>
            <p className="text-xs text-slate-600 dark:text-slate-400 uppercase font-semibold">Present</p>
            <p className="text-2xl font-black text-emerald-700 dark:text-emerald-400">{stats.present}</p>
          </div>
        </div>

        <div className="bg-slate-100 dark:bg-slate-800/40 p-4 rounded-2xl border border-slate-300 dark:border-slate-700 flex items-center gap-3">
          <div className="p-3 bg-rose-500/10 text-rose-700 dark:text-rose-400 rounded-xl">
            <XCircleIcon className="h-6 w-6" />
          </div>
          <div>
            <p className="text-xs text-slate-600 dark:text-slate-400 uppercase font-semibold">Absent</p>
            <p className="text-2xl font-black text-rose-700 dark:text-rose-400">{stats.absent}</p>
          </div>
        </div>

        <div className="bg-slate-100 dark:bg-slate-800/40 p-4 rounded-2xl border border-slate-300 dark:border-slate-700 flex items-center gap-3">
          <div className="p-3 bg-amber-500/10 text-amber-700 dark:text-amber-400 rounded-xl">
            <ClockIcon className="h-6 w-6" />
          </div>
          <div>
            <p className="text-xs text-slate-600 dark:text-slate-400 uppercase font-semibold">Late / Tardy</p>
            <p className="text-2xl font-black text-amber-700 dark:text-amber-400">{stats.tardy}</p>
          </div>
        </div>

        <div className="bg-slate-100 dark:bg-slate-800/40 p-4 rounded-2xl border border-slate-300 dark:border-slate-700 flex items-center gap-3 col-span-2 sm:col-span-1">
          <div className="p-3 bg-teal-500/10 text-teal-700 dark:text-teal-400 rounded-xl">
            <ArrowDownCircleIcon className="h-6 w-6" />
          </div>
          <div>
            <p className="text-xs text-slate-600 dark:text-slate-400 uppercase font-semibold">Attendance Rate</p>
            <p className="text-2xl font-black text-teal-700 dark:text-teal-400">{stats.rate}%</p>
          </div>
        </div>
      </div>

      {/* Student Attendance Table */}
      <div className="bg-slate-100 dark:bg-slate-800/40 rounded-3xl border border-slate-300 dark:border-slate-700 overflow-hidden shadow-2xl">
        {isLoading ? (
          <div className="p-12 text-center text-slate-600 dark:text-slate-400">
            <ArrowPathIcon className="h-8 w-8 animate-spin mx-auto text-emerald-700 dark:text-emerald-400 mb-2" />
            <p className="text-sm font-semibold">Loading student roster from database...</p>
          </div>
        ) : filteredStudents.length === 0 ? (
          <div className="p-12 text-center text-slate-600 dark:text-slate-400">
            <UsersIcon className="h-10 w-10 mx-auto text-slate-600 mb-2" />
            <p className="text-lg font-bold text-slate-700 dark:text-slate-300">No students enrolled</p>
            <p className="text-xs text-slate-500 mt-1">
              Select another class or register students in the Admissions module.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-100/80 dark:bg-slate-800/80 border-b border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-400 text-xs font-bold uppercase tracking-wider">
                  <th className="py-4 px-6">#</th>
                  <th className="py-4 px-6">Student Name</th>
                  <th className="py-4 px-6">Adm No.</th>
                  <th className="py-4 px-6">Class / Level</th>
                  <th className="py-4 px-6 text-center">Attendance Status</th>
                  <th className="py-4 px-6">Remarks / Note</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-300 dark:divide-slate-700/60 text-sm">
                {filteredStudents.map((student, idx) => {
                  const currentStatus =
                    attendanceState[student.id]?.status || "PRESENT";
                  return (
                    <tr
                      key={student.id}
                      className="hover:bg-slate-100/50 dark:hover:bg-slate-800/50 transition-colors"
                    >
                      <td className="py-4 px-6 text-slate-500 font-mono text-xs">
                        {idx + 1}
                      </td>
                      <td className="py-4 px-6 font-semibold text-slate-900 dark:text-white">
                        {student.name}
                      </td>
                      <td className="py-4 px-6 text-slate-600 dark:text-slate-400 font-mono text-xs">
                        {student.admissionNumber}
                      </td>
                      <td className="py-4 px-6 text-slate-700 dark:text-slate-300 text-xs">
                        {student.classroomName}
                      </td>
                      <td className="py-4 px-6">
                        <div className="flex justify-center items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleStatusChange(student.id, "PRESENT")}
                            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                              currentStatus === "PRESENT"
                                ? "bg-emerald-500 text-white shadow-md shadow-emerald-500/20"
                                : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                            }`}
                          >
                            Present
                          </button>
                          <button
                            type="button"
                            onClick={() => handleStatusChange(student.id, "ABSENT")}
                            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                              currentStatus === "ABSENT"
                                ? "bg-rose-500 text-white shadow-md shadow-rose-500/20"
                                : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                            }`}
                          >
                            Absent
                          </button>
                          <button
                            type="button"
                            onClick={() => handleStatusChange(student.id, "TARDY")}
                            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                              currentStatus === "TARDY"
                                ? "bg-amber-500 text-white shadow-md shadow-amber-500/20"
                                : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                            }`}
                          >
                            Late
                          </button>
                          <button
                            type="button"
                            onClick={() => handleStatusChange(student.id, "EXCUSED")}
                            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                              currentStatus === "EXCUSED"
                                ? "bg-teal-500 text-white shadow-md shadow-teal-500/20"
                                : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                            }`}
                          >
                            Excused
                          </button>
                        </div>
                      </td>
                      <td className="py-4 px-6">
                        <input
                          type="text"
                          placeholder="Optional reason..."
                          value={attendanceState[student.id]?.reason || ""}
                          onChange={(e) => {
                            const val = e.target.value;
                            setAttendanceState((prev) => ({
                              ...prev,
                              [student.id]: {
                                ...(prev[student.id] || { status: "PRESENT" }),
                                reason: val,
                              },
                            }));
                          }}
                          className="w-full px-3 py-1 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg text-xs text-slate-800 dark:text-slate-200 outline-none focus:border-emerald-500"
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
