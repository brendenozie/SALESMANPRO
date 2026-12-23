"use client";

import { eventTime } from "@/lib/events/format";
import React, { useState, useMemo } from "react";
import {
  MagnifyingGlassIcon,
  FunnelIcon,
  CheckCircleIcon,
  ClockIcon,
  TicketIcon,
  UserGroupIcon,
  ArrowPathIcon,
  IdentificationIcon,
  QrCodeIcon,
  ArrowDownTrayIcon,
} from "@heroicons/react/24/outline";

interface AdminAttendeesClientProps {
  companyId: string;
  initialAttendees: any[];
  eventsList: { id: string; title: string }[];
}

export default function AdminAttendeesClient({
  companyId,
  initialAttendees,
  eventsList,
}: AdminAttendeesClientProps) {
  const [attendees, setAttendees] = useState<any[]>(initialAttendees);
  const [search, setSearch] = useState("");
  const [selectedEvent, setSelectedEvent] = useState("");
  const [selectedStatus, setSelectedStatus] = useState("");
  const [selectedTicketType, setSelectedTicketType] = useState("");
  const [isUpdating, setIsUpdating] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const ticketTypes = useMemo(() => {
    const set = new Set<string>();
    attendees.forEach((a) => {
      if (a.ticket?.ticketType) set.add(a.ticket.ticketType);
    });
    return Array.from(set);
  }, [attendees]);

  const stats = useMemo(() => {
    return {
      total: attendees.length,
      checkedIn: attendees.filter((a) => a.checkInStatus === "CHECKED_IN").length,
      pending: attendees.filter((a) => a.checkInStatus === "PENDING").length,
      vip: attendees.filter(
        (a) => a.ticket?.ticketType === "VIP" || a.ticket?.ticketType === "VVIP",
      ).length,
    };
  }, [attendees]);

  const filteredAttendees = useMemo(() => {
    return attendees.filter((item) => {
      const q = search.trim().toLowerCase();
      const matchesSearch =
        !q ||
        item.fullName?.toLowerCase().includes(q) ||
        item.email?.toLowerCase().includes(q) ||
        item.ticketCode?.toLowerCase().includes(q);

      const matchesEvent = !selectedEvent || item.eventId === selectedEvent;
      const matchesStatus = !selectedStatus || item.checkInStatus === selectedStatus;
      const matchesTicket =
        !selectedTicketType || item.ticket?.ticketType === selectedTicketType;

      return matchesSearch && matchesEvent && matchesStatus && matchesTicket;
    });
  }, [attendees, search, selectedEvent, selectedStatus, selectedTicketType]);

  const toggleCheckIn = async (attendee: any) => {
    const currentStatus = attendee.checkInStatus;
    if (currentStatus === "CANCELLED") return;

    const nextStatus = currentStatus === "CHECKED_IN" ? "PENDING" : "CHECKED_IN";
    setIsUpdating(attendee.id);
    setActionError(null);

    const fallbackAttendees = [...attendees];
    setAttendees((prev) =>
      prev.map((a) =>
        a.id === attendee.id
          ? {
              ...a,
              checkInStatus: nextStatus,
              checkedInAt: nextStatus === "CHECKED_IN" ? new Date().toISOString() : null,
            }
          : a,
      ),
    );

    try {
      const res = await fetch("/api/admin/attendees", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ attendeeId: attendee.id, checkInStatus: nextStatus }),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.message || "Failed to update check-in status.");
      }
    } catch (err: any) {
      setAttendees(fallbackAttendees);
      setActionError(err.message || "Failed to update check-in status.");
    } finally {
      setIsUpdating(null);
    }
  };

  const handleExportCsv = () => {
    if (filteredAttendees.length === 0) return;
    const escapeCsv = (val: unknown) => {
      const str = String(val ?? "");
      return /[",\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
    };
    const headers = [
      "Full Name",
      "Email",
      "Phone",
      "Event",
      "Ticket Tier",
      "Ticket Type",
      "Ticket Code",
      "Payment Status",
      "Check-In Status",
      "Checked In At",
    ];
    const rows = filteredAttendees.map((a) => [
      a.fullName,
      a.email,
      a.phone || "",
      a.event?.title || "",
      a.ticket?.name || "",
      a.ticket?.ticketType || "",
      a.ticketCode,
      a.purchase?.paymentStatus || "PAID",
      a.checkInStatus,
      a.checkedInAt ? new Date(a.checkedInAt).toISOString() : "",
    ]);
    const csv = [headers, ...rows].map((r) => r.map(escapeCsv).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `attendees_${companyId}_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 p-4 sm:p-8 lg:p-10 font-sans">
      <div className="max-w-7xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
          <div>
            <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-900 dark:text-white">
              Ticket <span className="text-indigo-600 dark:text-indigo-400">Attendees</span>
            </h1>
            <p className="mt-1 text-slate-500 dark:text-slate-400 text-sm">
              Manage registered ticket holders, verify payment status, and track gate check-ins.
            </p>
          </div>
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={filteredAttendees.length === 0}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 transition disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <ArrowDownTrayIcon className="w-4 h-4" />
            Export CSV ({filteredAttendees.length})
          </button>
        </div>

        {/* Summary KPIs */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            { label: "Total Ticket Holders", val: stats.total, icon: UserGroupIcon, color: "text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/50" },
            { label: "Checked In", val: stats.checkedIn, icon: CheckCircleIcon, color: "text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/50" },
            { label: "Pending Check-In", val: stats.pending, icon: ClockIcon, color: "text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/50" },
            { label: "VIP / VVIP Passes", val: stats.vip, icon: TicketIcon, color: "text-fuchsia-600 dark:text-fuchsia-400 bg-fuchsia-50 dark:bg-fuchsia-950/50" },
          ].map((stat) => (
            <div
              key={stat.label}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 rounded-2xl flex items-center justify-between shadow-sm"
            >
              <div>
                <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                  {stat.label}
                </p>
                <p className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white mt-1">
                  {stat.val}
                </p>
              </div>
              <div className={`p-3 rounded-xl ${stat.color}`}>
                <stat.icon className="w-6 h-6" />
              </div>
            </div>
          ))}
        </div>

        {actionError && (
          <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-sm">
            {actionError}
          </div>
        )}

        {/* Filters */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 rounded-2xl shadow-sm grid grid-cols-1 md:grid-cols-4 gap-3 items-center">
          <div className="relative">
            <input
              type="text"
              placeholder="Search name, email, ticket code..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500 text-sm"
            />
            <MagnifyingGlassIcon className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          </div>

          <div className="relative">
            <select
              value={selectedEvent}
              onChange={(e) => setSelectedEvent(e.target.value)}
              className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-200 py-2.5 px-3 rounded-xl focus:outline-none focus:border-indigo-500 text-sm appearance-none cursor-pointer"
            >
              <option value="">All Events</option>
              {eventsList.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.title}
                </option>
              ))}
            </select>
            <FunnelIcon className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
          </div>

          <div className="relative">
            <select
              value={selectedTicketType}
              onChange={(e) => setSelectedTicketType(e.target.value)}
              className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-200 py-2.5 px-3 rounded-xl focus:outline-none focus:border-indigo-500 text-sm appearance-none cursor-pointer"
            >
              <option value="">All Ticket Types</option>
              {ticketTypes.map((tt) => (
                <option key={tt} value={tt}>
                  {tt}
                </option>
              ))}
            </select>
            <FunnelIcon className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
          </div>

          <div className="relative">
            <select
              value={selectedStatus}
              onChange={(e) => setSelectedStatus(e.target.value)}
              className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-200 py-2.5 px-3 rounded-xl focus:outline-none focus:border-indigo-500 text-sm appearance-none cursor-pointer"
            >
              <option value="">All Gate Statuses</option>
              <option value="CHECKED_IN">Checked In</option>
              <option value="PENDING">Pending</option>
              <option value="CANCELLED">Cancelled</option>
            </select>
            <FunnelIcon className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
          </div>
        </div>

        {/* Attendees Table */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 dark:divide-slate-800">
              <thead className="bg-slate-50 dark:bg-slate-800/60">
                <tr>
                  <th className="px-5 py-3.5 text-left text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Ticket Holder</th>
                  <th className="px-5 py-3.5 text-left text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Event</th>
                  <th className="px-5 py-3.5 text-left text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Ticket Tier</th>
                  <th className="px-5 py-3.5 text-left text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Pass Code</th>
                  <th className="px-5 py-3.5 text-left text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Payment</th>
                  <th className="px-5 py-3.5 text-left text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Gate Status</th>
                  <th className="px-5 py-3.5 text-right text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredAttendees.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-6 py-12 text-center text-slate-500 dark:text-slate-400 text-sm">
                      <div className="flex flex-col items-center justify-center space-y-2">
                        <IdentificationIcon className="w-10 h-10 opacity-40" />
                        <p>No ticket holders matched your active filters.</p>
                      </div>
                    </td>
                  </tr>
                ) : (
                  filteredAttendees.map((attendee) => {
                    const paymentStatus = attendee.purchase?.paymentStatus || "PAID";
                    const isCancelled = attendee.checkInStatus === "CANCELLED" || paymentStatus === "CANCELLED" || paymentStatus === "REFUNDED";
                    return (
                      <tr
                        key={attendee.id}
                        className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                      >
                        <td className="px-5 py-4 whitespace-nowrap">
                          <div className="flex items-center space-x-3">
                            <div className="w-9 h-9 rounded-full bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-900 flex items-center justify-center font-bold text-indigo-600 dark:text-indigo-400 text-sm">
                              {(attendee.fullName || "?").charAt(0).toUpperCase()}
                            </div>
                            <div>
                              <div className="text-sm font-semibold text-slate-900 dark:text-white">
                                {attendee.fullName}
                              </div>
                              <div className="text-xs text-slate-500 dark:text-slate-400">{attendee.email}</div>
                            </div>
                          </div>
                        </td>

                        <td className="px-5 py-4 whitespace-nowrap text-sm text-slate-700 dark:text-slate-300">
                          <span className="truncate max-w-[180px] inline-block">
                            {attendee.event?.title || "Unknown Event"}
                          </span>
                        </td>

                        <td className="px-5 py-4 whitespace-nowrap text-xs">
                          <span
                            className={`px-2.5 py-1 rounded-md font-semibold uppercase ${
                              attendee.ticket?.ticketType === "VIP" || attendee.ticket?.ticketType === "VVIP"
                                ? "bg-fuchsia-100 text-fuchsia-800 dark:bg-fuchsia-950 dark:text-fuchsia-300"
                                : "bg-indigo-100 text-indigo-800 dark:bg-indigo-950 dark:text-indigo-300"
                            }`}
                          >
                            {attendee.ticket?.name || "Regular"}
                          </span>
                        </td>

                        <td className="px-5 py-4 whitespace-nowrap text-xs font-mono text-slate-600 dark:text-slate-400">
                          <div className="flex items-center space-x-1.5">
                            <QrCodeIcon className="w-4 h-4 text-slate-400" />
                            <span>{attendee.ticketCode?.slice(0, 12)}...</span>
                          </div>
                        </td>

                        <td className="px-5 py-4 whitespace-nowrap text-xs">
                          <span
                            className={`px-2 py-0.5 rounded-full font-semibold ${
                              paymentStatus === "PAID"
                                ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
                                : paymentStatus === "PENDING"
                                ? "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300"
                                : "bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300"
                            }`}
                          >
                            {paymentStatus}
                          </span>
                        </td>

                        <td className="px-5 py-4 whitespace-nowrap">
                          <div className="flex flex-col">
                            <span
                              className={`inline-flex items-center w-fit px-2.5 py-0.5 rounded-full text-xs font-medium gap-1.5 ${
                                attendee.checkInStatus === "CHECKED_IN"
                                  ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
                                  : isCancelled
                                  ? "bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300"
                                  : "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300"
                              }`}
                            >
                              {attendee.checkInStatus === "CHECKED_IN"
                                ? "Checked In"
                                : isCancelled
                                ? "Cancelled"
                                : "Pending"}
                            </span>
                            {attendee.checkedInAt && (
                              <span className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
                                {eventTime(attendee.checkedInAt)}
                              </span>
                            )}
                          </div>
                        </td>

                        <td className="px-5 py-4 whitespace-nowrap text-right text-xs font-medium">
                          <button
                            onClick={() => toggleCheckIn(attendee)}
                            disabled={isUpdating === attendee.id || isCancelled}
                            className={`inline-flex items-center space-x-1 px-3 py-1.5 rounded-lg border font-semibold transition ${
                              isCancelled
                                ? "bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-400 cursor-not-allowed"
                                : attendee.checkInStatus === "CHECKED_IN"
                                ? "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:text-rose-600 dark:hover:text-rose-400"
                                : "bg-indigo-600 border-indigo-600 text-white hover:bg-indigo-700"
                            } disabled:opacity-40`}
                          >
                            {isUpdating === attendee.id ? (
                              <ArrowPathIcon className="w-3.5 h-3.5 animate-spin" />
                            ) : attendee.checkInStatus === "CHECKED_IN" ? (
                              <span>Undo Check-In</span>
                            ) : (
                              <span>Check In</span>
                            )}
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
