"use client";

import React, { useState, useEffect, useMemo, useCallback } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  CalendarDaysIcon,
  ClockIcon,
  BookOpenIcon,
  MapPinIcon,
  SparklesIcon,
  ArrowLeftIcon,
  ArrowRightIcon,
  LinkIcon,
} from "@heroicons/react/24/outline";
import type { ClassScheduleItem, EventScheduleItem, StudentInfo } from "./page";
import LearningEmptyState from "@/components/learning/LearningEmptyState";

interface StudentSchedulePageClientProps {
  student: StudentInfo;
  initialSchedule: ClassScheduleItem[];
  initialEvents: EventScheduleItem[];
  companyId: string;
}

export default function StudentSchedulePageClient({
  student,
  initialSchedule,
  initialEvents,
  companyId,
}: StudentSchedulePageClientProps) {
  const params = useParams();
  const adminSlug = typeof params?.slug === "string" ? params.slug : companyId;

  const [schedule, setSchedule] = useState<ClassScheduleItem[]>(initialSchedule);
  const [events, setEvents] = useState<EventScheduleItem[]>(initialEvents);
  const [selectedDate, setSelectedDate] = useState(new Date().toISOString().split("T")[0]);

  useEffect(() => {
    setSchedule(initialSchedule);
    setEvents(initialEvents);
  }, [initialSchedule, initialEvents]);

  const changeDateByDays = useCallback(
    (days: number) => {
      const d = new Date(selectedDate);
      d.setDate(d.getDate() + days);
      setSelectedDate(d.toISOString().split("T")[0]);
    },
    [selectedDate]
  );

  const formattedSelectedDate = useMemo(() => {
    return new Date(selectedDate).toLocaleDateString("en-US", {
      weekday: "long",
      month: "long",
      day: "numeric",
    });
  }, [selectedDate]);

  const currentDayItems = useMemo(() => {
    const dayName = new Date(selectedDate).toLocaleDateString("en-US", { weekday: "long" });
    const items: Array<{
      id: string;
      time: string;
      title: string;
      kind: string;
      location?: string | null;
      meetingLink?: string | null;
      topic?: string | null;
    }> = [];

    schedule.forEach((item) => {
      if (item.day.toLowerCase() === dayName.toLowerCase()) {
        items.push({
          id: item.id,
          time: `${item.startTime} - ${item.endTime}`,
          title: item.title,
          kind: "CLASS",
          location: item.topic,
          meetingLink: item.meetingLink,
          topic: item.topic,
        });
      }
    });

    events.forEach((ev) => {
      if (ev.date === selectedDate) {
        items.push({
          id: ev.id,
          time: `${ev.startTime} - ${ev.endTime}`,
          title: ev.title,
          kind: ev.type || "EVENT",
          location: ev.location,
          meetingLink: ev.onlineMeetingLink,
          topic: ev.summary,
        });
      }
    });

    return items.sort((a, b) => a.time.localeCompare(b.time));
  }, [schedule, events, selectedDate]);

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 p-4 sm:p-6 lg:p-8 font-sans">
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Header */}
        <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
          <div>
            <Link
              href={`/admin/${adminSlug}`}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline mb-2"
            >
              <ArrowLeftIcon className="w-3.5 h-3.5" />
              Back to Learning Home
            </Link>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
              Class Timetable &amp; School Calendar
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
              {student?.name || "Student"} &bull; {student?.gradeLevel || "Enrolled"}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => changeDateByDays(-1)}
              className="p-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800"
              aria-label="Previous day"
            >
              <ArrowLeftIcon className="w-4 h-4" />
            </button>
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs font-bold"
            />
            <button
              type="button"
              onClick={() => changeDateByDays(1)}
              className="p-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800"
              aria-label="Next day"
            >
              <ArrowRightIcon className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Selected Day Schedule */}
        <section className="space-y-4">
          <h2 className="text-base sm:text-lg font-bold flex items-center gap-2">
            <CalendarDaysIcon className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
            {formattedSelectedDate}
          </h2>

          {currentDayItems.length > 0 ? (
            <div className="space-y-3">
              {currentDayItems.map((item) => {
                const subjectName = item.title.split(" - ")[0] || item.title;
                return (
                  <div
                    key={item.id}
                    className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm"
                  >
                    <div className="flex items-start gap-3.5">
                      <div className="p-2.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 shrink-0">
                        <BookOpenIcon className="w-5 h-5" />
                      </div>
                      <div className="space-y-1">
                        <span className="inline-flex items-center gap-1 text-xs font-bold text-indigo-600 dark:text-indigo-400">
                          <ClockIcon className="w-3.5 h-3.5" />
                          {item.time}
                        </span>
                        <h3 className="text-base font-bold text-slate-900 dark:text-white">
                          {item.title}
                        </h3>
                        {item.topic && (
                          <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1">
                            <MapPinIcon className="w-3.5 h-3.5" />
                            {item.topic}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {item.meetingLink && (
                        <a
                          href={item.meetingLink}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
                        >
                          <LinkIcon className="w-3.5 h-3.5" />
                          Join Live Class
                        </a>
                      )}
                      <Link
                        href={`/admin/${adminSlug}?tab=coach&subject=${encodeURIComponent(subjectName)}`}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 text-indigo-700 dark:text-indigo-300 text-xs font-bold transition"
                      >
                        <SparklesIcon className="w-4 h-4" />
                        Warm Up with AI Coach
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <LearningEmptyState
              title={`No classes scheduled on ${formattedSelectedDate}`}
              description="Select another day on the calendar or use your free study time to practice with your AI Study Coach."
              ctaLabel="Open AI Study Coach"
              ctaHref={`/admin/${adminSlug}?tab=coach`}
            />
          )}
        </section>
      </div>
    </div>
  );
}
