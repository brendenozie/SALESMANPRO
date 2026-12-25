"use client";

import React, { useState, useEffect } from "react";
import { HiClock, HiAcademicCap, HiCalendarDays, HiMapPin, HiUser } from "react-icons/hi2";

interface TimetableItem {
  id: string;
  dayOfWeek: string;
  startTime: string;
  endTime: string;
  subject: string;
  subjectCode: string;
  classroom: string;
  teacher: string;
  topic?: string | null;
}

interface TimetableScheduleViewProps {
  companyId: string;
  currentClass: string;
  schoolName?: string;
}

const DAYS_OF_WEEK = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"];

export default function TimetableScheduleView({
  companyId,
  currentClass,
  schoolName,
}: TimetableScheduleViewProps) {
  // Default to today's day of the week if Monday-Friday, else Monday
  const currentDayIndex = new Date().getDay(); // 0 is Sunday, 1 is Monday...
  const initialDay =
    currentDayIndex >= 1 && currentDayIndex <= 5
      ? DAYS_OF_WEEK[currentDayIndex - 1]
      : "Monday";

  const [selectedDay, setSelectedDay] = useState<string>(initialDay);
  const [schedules, setSchedules] = useState<TimetableItem[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  useEffect(() => {
    let isMounted = true;
    async function loadTimetable() {
      try {
        setIsLoading(true);
        const res = await fetch(
          `/api/school/timetable?companyId=${encodeURIComponent(
            companyId
          )}&class=${encodeURIComponent(currentClass)}`
        );
        const data = await res.json();
        if (isMounted && data.success && Array.isArray(data.data)) {
          setSchedules(data.data);
        }
      } catch (err) {
        console.error("Failed to load class timetable:", err);
      } finally {
        if (isMounted) setIsLoading(false);
      }
    }
    loadTimetable();
    return () => {
      isMounted = false;
    };
  }, [companyId, currentClass]);

  const daySchedules = schedules.filter((s) => s.dayOfWeek.toLowerCase() === selectedDay.toLowerCase());

  return (
    <div className="space-y-6">
      {/* Header and Day Selector */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <HiClock className="w-5 h-5 text-indigo-700 dark:text-indigo-400" />
            Class Timetable & Bell Schedule
          </h3>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
            Weekly lesson timetable for <span className="font-semibold text-slate-900 dark:text-white">{currentClass}</span>
          </p>
        </div>

        {/* Day Selector Pills */}
        <div className="flex bg-slate-50 dark:bg-slate-950 p-1 rounded-xl border border-slate-200 dark:border-slate-800 text-xs">
          {DAYS_OF_WEEK.map((day) => (
            <button
              key={day}
              type="button"
              onClick={() => setSelectedDay(day)}
              className={`px-3 py-1.5 rounded-lg font-semibold transition ${
                selectedDay === day
                  ? "bg-indigo-600 text-white shadow"
                  : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              {day.slice(0, 3)}
            </button>
          ))}
        </div>
      </div>

      {/* Schedule Table / Cards */}
      {isLoading ? (
        <div className="py-12 text-center text-slate-600 dark:text-slate-400 text-xs animate-pulse">
          Loading {selectedDay}&apos;s schedule...
        </div>
      ) : daySchedules.length > 0 ? (
        <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-2xl bg-slate-50 dark:bg-slate-950">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-white/60 dark:bg-slate-900/60 text-slate-600 dark:text-slate-400 text-[11px] uppercase tracking-wider font-bold">
                <th className="py-3 px-4 w-32">Time Slot</th>
                <th className="py-3 px-4">Subject & Learning Area</th>
                <th className="py-3 px-4">Facilitator / Educator</th>
                <th className="py-3 px-4">Location</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800/60">
              {daySchedules.map((slot) => {
                const isBreak =
                  slot.subject.toLowerCase().includes("break") ||
                  slot.subject.toLowerCase().includes("lunch") ||
                  slot.subject.toLowerCase().includes("snacks");

                return (
                  <tr
                    key={slot.id}
                    className={`transition ${
                      isBreak ? "bg-amber-50 dark:bg-amber-950/20 text-amber-700 dark:text-amber-200" : "hover:bg-white dark:hover:bg-slate-900/40 text-slate-800 dark:text-slate-200"
                    }`}
                  >
                    <td className="py-3 px-4 font-mono font-bold text-slate-700 dark:text-slate-300">
                      <div className="flex items-center gap-1.5">
                        <HiClock className="w-3.5 h-3.5 text-slate-600 dark:text-slate-400 shrink-0" />
                        <span>
                          {slot.startTime} – {slot.endTime}
                        </span>
                      </div>
                    </td>

                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                        {isBreak ? (
                          <span className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-700 dark:text-amber-300 font-bold text-[10px]">
                            RECESS
                          </span>
                        ) : (
                          <HiAcademicCap className="w-4 h-4 text-indigo-700 dark:text-indigo-400 shrink-0" />
                        )}
                        <span>{slot.subject}</span>
                      </div>
                      {slot.topic && !isBreak && (
                        <span className="text-[10px] text-slate-600 dark:text-slate-400 block mt-0.5">{slot.topic}</span>
                      )}
                    </td>

                    <td className="py-3 px-4 text-slate-700 dark:text-slate-300">
                      <div className="flex items-center gap-1.5">
                        <HiUser className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                        <span>{slot.teacher}</span>
                      </div>
                    </td>

                    <td className="py-3 px-4 text-slate-600 dark:text-slate-400">
                      <div className="flex items-center gap-1.5">
                        <HiMapPin className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                        <span>{slot.classroom}</span>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="py-10 text-center text-slate-500 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-2xl">
          <HiCalendarDays className="w-8 h-8 text-slate-600 mx-auto mb-2" />
          {schedules.length === 0 ? "The school has not published a timetable for this class yet." : `No classes scheduled for ${selectedDay}.`}
        </div>
      )}
    </div>
  );
}

