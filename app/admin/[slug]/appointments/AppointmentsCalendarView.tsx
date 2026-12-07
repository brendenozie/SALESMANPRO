"use client";

import React, { useMemo } from "react";
import FullCalendar from "@fullcalendar/react";
import dayGridPlugin from "@fullcalendar/daygrid";
import timeGridPlugin from "@fullcalendar/timegrid";
import listPlugin from "@fullcalendar/list";
import interactionPlugin from "@fullcalendar/interaction";
import type { AppointmentItem, UnifiedItem } from "./AdminAppointementsClient";

interface AppointmentsCalendarViewProps {
  items: UnifiedItem[];
  onSelectEvent: (id: string) => void;
  onSelectDateSlot?: (dateStr: string, timeStr: string) => void;
}

function getStatusColor(rawStatus?: string): string {
  const s = (rawStatus || "").toUpperCase();
  if (s === "COMPLETED") return "#10b981";
  if (s === "CANCELLED" || s === "REJECTED" || s === "NO_SHOW") return "#ef4444";
  if (s === "IN_PROGRESS" || s === "CHECKED_IN") return "#f59e0b";
  return "#4f46e5";
}

function parseEventTimes(dateStr: string, timeSlot: string): { start: string; end?: string } {
  const cleanDate = dateStr || new Date().toISOString().split("T")[0];
  const parts = (timeSlot || "").split("-").map((p) => p.trim());
  const startPart = parts[0] || "09:00";
  const endPart = parts[1];

  const normalizeTime = (t: string) => {
    const match = t.match(/(\d{1,2}):(\d{2})/);
    if (!match) return "09:00:00";
    return `${match[1].padStart(2, "0")}:${match[2]}:00`;
  };

  const start = `${cleanDate}T${normalizeTime(startPart)}`;
  const end = endPart ? `${cleanDate}T${normalizeTime(endPart)}` : undefined;
  return { start, end };
}

export default function AppointmentsCalendarView({
  items,
  onSelectEvent,
  onSelectDateSlot,
}: AppointmentsCalendarViewProps) {
  const events = useMemo(() => {
    return items
      .filter((item): item is AppointmentItem => item?.type === "Appointment")
      .map((apt) => {
        const { start, end } = parseEventTimes(apt.date, apt.timeSlot);
        const color = getStatusColor(apt.rawStatus || apt.status);
        return {
          id: apt.id,
          title: `${apt.client?.name || "Client"} — ${apt.service}`,
          start,
          ...(end ? { end } : {}),
          backgroundColor: color,
          borderColor: color,
        };
      });
  }, [items]);

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-sm text-slate-900 dark:text-slate-100">
      <FullCalendar
        plugins={[dayGridPlugin, timeGridPlugin, listPlugin, interactionPlugin]}
        initialView="timeGridWeek"
        headerToolbar={{
          left: "prev,next today",
          center: "title",
          right: "dayGridMonth,timeGridWeek,timeGridDay,listWeek",
        }}
        height="auto"
        events={events}
        selectable={Boolean(onSelectDateSlot)}
        eventClick={(info) => {
          onSelectEvent(info.event.id);
        }}
        dateClick={(info) => {
          if (!onSelectDateSlot) return;
          const iso = info.dateStr;
          const datePart = iso.includes("T") ? iso.split("T")[0] : iso;
          const timePart = iso.includes("T") ? iso.split("T")[1].slice(0, 5) : "09:00";
          onSelectDateSlot(datePart, timePart);
        }}
      />
    </div>
  );
}
