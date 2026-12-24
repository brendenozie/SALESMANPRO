"use client";

import React, { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { CalendarDaysIcon, ClockIcon, CheckIcon } from "@heroicons/react/24/outline";

const DAYS = [
  { dayOfWeek: 1, label: "Monday" },
  { dayOfWeek: 2, label: "Tuesday" },
  { dayOfWeek: 3, label: "Wednesday" },
  { dayOfWeek: 4, label: "Thursday" },
  { dayOfWeek: 5, label: "Friday" },
  { dayOfWeek: 6, label: "Saturday" },
  { dayOfWeek: 0, label: "Sunday" },
];

interface ShiftRow {
  dayOfWeek: number;
  isWorking: boolean;
  startTime: string;
  endTime: string;
  breakStart: string;
  breakEnd: string;
}

const DEFAULT_SHIFTS: ShiftRow[] = DAYS.map((d) => ({
  dayOfWeek: d.dayOfWeek,
  isWorking: d.dayOfWeek !== 0,
  startTime: "09:00",
  endTime: "18:00",
  breakStart: "13:00",
  breakEnd: "14:00",
}));

export default function AdminStaffSchedulesPage() {
  const params = useParams();
  const slug = String(params?.slug || "");
  const [staffId, setStaffId] = useState("");
  const [staffList, setStaffList] = useState<any[]>([]);
  const [shifts, setShifts] = useState<ShiftRow[]>(DEFAULT_SHIFTS);
  const [profile, setProfile] = useState({ takesBookings: true, publicBio: "", publicPhoto: "" });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const loadSchedules = useCallback(async (selectedStaffId?: string) => {
    setLoading(true);
    setError("");
    try {
      // The whole team every time: asking for one person would leave only that person in the list.
      const res = await fetch("/api/services/schedules");
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to load schedules");

      const staffRows: any[] = data.data || [];
      setStaffList(
        staffRows.map((st) => ({
          id: st.id,
          name: st.user?.name || st.jobTitle || st.id,
          email: st.user?.email || "",
          role: st.jobTitle || "STAFF",
          workSchedules: st.workSchedules || [],
        }))
      );

      const activeId =
        selectedStaffId || (staffRows.length > 0 ? staffRows[0].id : "");
      if (!selectedStaffId && activeId) {
        setStaffId(activeId);
      }

      const activeStaff = staffRows.find((s) => s.id === activeId);
      setProfile({
        takesBookings: activeStaff?.takesBookings !== false,
        publicBio: activeStaff?.publicBio || "",
        publicPhoto: activeStaff?.publicPhoto || "",
      });
      const existing: any[] = activeStaff?.workSchedules || [];
      if (existing.length > 0) {
        setShifts(
          DAYS.map((d) => {
            const match = existing.find((s) => s.dayOfWeek === d.dayOfWeek);
            return match
              ? {
                  dayOfWeek: d.dayOfWeek,
                  isWorking: match.isWorking ?? true,
                  startTime: match.startTime || "09:00",
                  endTime: match.endTime || "18:00",
                  breakStart: match.breakStart || "",
                  breakEnd: match.breakEnd || "",
                }
              : {
                  dayOfWeek: d.dayOfWeek,
                  isWorking: false,
                  startTime: "09:00",
                  endTime: "18:00",
                  breakStart: "",
                  breakEnd: "",
                };
          })
        );
      } else {
        setShifts(DEFAULT_SHIFTS);
      }
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSchedules();
  }, [loadSchedules]);

  const handleStaffChange = (newId: string) => {
    setStaffId(newId);
    loadSchedules(newId);
  };

  const updateShift = (dayOfWeek: number, patch: Partial<ShiftRow>) => {
    setShifts((prev) =>
      prev.map((row) => (row.dayOfWeek === dayOfWeek ? { ...row, ...patch } : row))
    );
  };

  const handleCopyMondayToWeekdays = () => {
    const monday = shifts.find((s) => s.dayOfWeek === 1);
    if (!monday) return;
    setShifts((prev) =>
      prev.map((row) =>
        row.dayOfWeek >= 2 && row.dayOfWeek <= 5
          ? {
              ...row,
              isWorking: monday.isWorking,
              startTime: monday.startTime,
              endTime: monday.endTime,
              breakStart: monday.breakStart,
              breakEnd: monday.breakEnd,
            }
          : row
      )
    );
    setMessage("Copied Monday's shift & break hours to Tuesday–Friday. Click Save to persist.");
  };

  const handleSave = async () => {
    if (!staffId) {
      setError("Please select a staff member first.");
      return;
    }
    setSaving(true);
    setError("");
    setMessage("");
    try {
      const res = await fetch("/api/services/schedules", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          staffId,
          ...profile,
          schedules: shifts.map((s) => ({
            ...s,
            breakStart: s.breakStart || null,
            breakEnd: s.breakEnd || null,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save schedule");
      setMessage("Saved. The website and calendar use these hours from now on.");
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="p-4 sm:p-6 max-w-5xl mx-auto space-y-6 text-gray-900 dark:text-gray-100">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white flex items-center gap-2">
            <CalendarDaysIcon className="w-7 h-7 text-indigo-600" />
            Staff Shifts & Availability Schedules
          </h1>
          <p className="text-sm text-gray-500 mt-1">
            Configure weekly working hours and break windows for {slug}. These directly govern live booking slots.
          </p>
        </div>

        <button
          type="button"
          onClick={handleSave}
          disabled={saving || loading || !staffId}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 disabled:opacity-50"
        >
          <CheckIcon className="w-4 h-4" />
          {saving ? "Saving..." : "Save Weekly Schedule"}
        </button>
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 dark:bg-red-950/50 dark:border-red-900 dark:text-red-200 text-sm">
          {error}
        </div>
      )}
      {message && (
        <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 dark:bg-emerald-950/50 dark:border-emerald-900 dark:text-emerald-200 text-sm">
          {message}
        </div>
      )}

      <div className="p-4 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <label className="text-sm font-medium text-gray-700 dark:text-gray-300">
            Staff Member:
          </label>
          <select
            value={staffId}
            onChange={(e) => handleStaffChange(e.target.value)}
            className="px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-900 text-sm w-full sm:w-auto sm:min-w-[240px]"
          >
            {staffList.length === 0 && <option value="">{loading ? "Loading..." : "No staff profiles found"}</option>}
            {staffList.map((st) => (
              <option key={st.id} value={st.id}>
                {st.name || st.email} ({st.role || "STAFF"})
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleCopyMondayToWeekdays}
            className="px-3 py-1.5 rounded-lg border border-gray-300 dark:border-gray-700 text-xs font-semibold text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-800 transition"
          >
            Copy Monday to Tue–Fri
          </button>
          <Link
            href={`/admin/${slug}/staff-leave-management`}
            className="px-3 py-1.5 rounded-lg bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200 dark:border-indigo-800 text-xs font-semibold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900/50 transition"
          >
            Manage Staff Leave &rarr;
          </Link>
        </div>
      </div>

      {!loading && staffId && (
        <section className="grid gap-4 rounded-xl border border-gray-200 bg-white p-4 dark:border-gray-700 dark:bg-gray-900 md:grid-cols-2">
          <label className="flex items-start gap-3 md:col-span-2">
            <input
              type="checkbox"
              checked={profile.takesBookings}
              onChange={(e) => setProfile((p) => ({ ...p, takesBookings: e.target.checked }))}
              className="mt-1 h-4 w-4 rounded border-gray-300 text-indigo-600"
            />
            <span>
              <span className="block text-sm font-semibold">Takes bookings</span>
              <span className="block text-sm text-gray-600 dark:text-gray-400">
                Turn this off for people customers cannot book, such as a cashier. They keep their shifts and are not shown on the website.
              </span>
            </span>
          </label>
          {profile.takesBookings && (
            <>
              <label className="block text-sm font-medium">
                About them, shown on the website
                <textarea
                  rows={3}
                  maxLength={400}
                  value={profile.publicBio}
                  onChange={(e) => setProfile((p) => ({ ...p, publicBio: e.target.value }))}
                  className="mt-1 w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm font-normal dark:border-gray-700 dark:bg-gray-950"
                />
              </label>
              <label className="block text-sm font-medium">
                Photo link (optional)
                <input
                  type="url"
                  value={profile.publicPhoto}
                  onChange={(e) => setProfile((p) => ({ ...p, publicPhoto: e.target.value }))}
                  placeholder="https://"
                  className="mt-1 w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm font-normal dark:border-gray-700 dark:bg-gray-950"
                />
                <span className="mt-1 block text-xs font-normal text-gray-600 dark:text-gray-400">
                  Copy a link from the Media Library. Without one, their account photo or initials are shown.
                </span>
              </label>
            </>
          )}
        </section>
      )}

      {loading ? (
        <div className="py-10 text-center text-gray-500 text-sm">Loading schedules...</div>
      ) : (
        <div className="rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 overflow-x-auto">
          <table className="w-full min-w-[640px] text-sm">
            <thead className="bg-gray-50 dark:bg-gray-800 text-left text-xs font-semibold text-gray-500 uppercase">
              <tr>
                <th className="px-4 py-3">Day</th>
                <th className="px-4 py-3">Working</th>
                <th className="px-4 py-3">Shift Start</th>
                <th className="px-4 py-3">Shift End</th>
                <th className="px-4 py-3">Break Start</th>
                <th className="px-4 py-3">Break End</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
              {shifts.map((row) => {
                const dayLabel = DAYS.find((d) => d.dayOfWeek === row.dayOfWeek)?.label;
                return (
                  <tr key={row.dayOfWeek}>
                    <td className="px-4 py-3 font-medium flex items-center gap-2">
                      <ClockIcon className="w-4 h-4 text-gray-400" />
                      {dayLabel}
                    </td>
                    <td className="px-4 py-3">
                      <input
                        type="checkbox"
                        checked={row.isWorking}
                        onChange={(e) =>
                          updateShift(row.dayOfWeek, { isWorking: e.target.checked })
                        }
                        className="h-4 w-4 rounded border-gray-300 text-indigo-600"
                      />
                    </td>
                    <td className="px-4 py-3">
                      <input
                        type="time"
                        disabled={!row.isWorking}
                        value={row.startTime}
                        onChange={(e) =>
                          updateShift(row.dayOfWeek, { startTime: e.target.value })
                        }
                        className="px-2 py-1 rounded border border-gray-300 dark:border-gray-700 bg-transparent dark:[color-scheme:dark] disabled:opacity-40"
                      />
                    </td>
                    <td className="px-4 py-3">
                      <input
                        type="time"
                        disabled={!row.isWorking}
                        value={row.endTime}
                        onChange={(e) =>
                          updateShift(row.dayOfWeek, { endTime: e.target.value })
                        }
                        className="px-2 py-1 rounded border border-gray-300 dark:border-gray-700 bg-transparent dark:[color-scheme:dark] disabled:opacity-40"
                      />
                    </td>
                    <td className="px-4 py-3">
                      <input
                        type="time"
                        disabled={!row.isWorking}
                        value={row.breakStart}
                        onChange={(e) =>
                          updateShift(row.dayOfWeek, { breakStart: e.target.value })
                        }
                        className="px-2 py-1 rounded border border-gray-300 dark:border-gray-700 bg-transparent dark:[color-scheme:dark] disabled:opacity-40"
                      />
                    </td>
                    <td className="px-4 py-3">
                      <input
                        type="time"
                        disabled={!row.isWorking}
                        value={row.breakEnd}
                        onChange={(e) =>
                          updateShift(row.dayOfWeek, { breakEnd: e.target.value })
                        }
                        className="px-2 py-1 rounded border border-gray-300 dark:border-gray-700 bg-transparent dark:[color-scheme:dark] disabled:opacity-40"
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
  );
}
