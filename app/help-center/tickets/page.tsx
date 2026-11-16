"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import {
  TicketIcon,
  MagnifyingGlassIcon,
  ArrowLeftIcon,
  PlusIcon,
  ClockIcon,
  ChatBubbleLeftRightIcon,
} from "@heroicons/react/24/outline";
import MainLayout from "@/components/MainLayout";
import LiveSupportModal from "@/components/support/LiveSupportModal";

export default function MyTicketsPage() {
  const { status: authStatus } = useSession();
  const [tickets, setTickets] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [isModalOpen, setIsModalOpen] = useState(false);

  const fetchTickets = async (targetPage = page) => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (statusFilter !== "ALL") params.append("status", statusFilter);
      if (search.trim()) params.append("search", search.trim());
      params.append("page", String(targetPage));

      const res = await fetch(`/api/support/tickets?${params.toString()}`);
      const data = await res.json();
      if (res.status === 401) {
        setError("Please sign in to view your support tickets.");
        setTickets([]);
      } else if (data.success) {
        setTickets(data.tickets || []);
        setTotalPages(data.totalPages || 1);
      } else {
        setError(data.error || "Failed to load tickets.");
      }
    } catch (err: any) {
      setError(err?.message || "Failed to load tickets.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (authStatus !== "loading") {
      setPage(1);
      fetchTickets(1);
    }
  }, [authStatus, statusFilter]);

  const getStatusBadge = (s: string) => {
    switch (s) {
      case "NEW":
        return "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400";
      case "OPEN":
      case "ASSIGNED":
      case "IN_PROGRESS":
        return "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400";
      case "PENDING_CUSTOMER":
      case "AWAITING_THIRD_PARTY":
        return "bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-400";
      case "ESCALATED":
      case "REOPENED":
        return "bg-rose-100 text-rose-700 dark:bg-rose-900/30 dark:text-rose-400";
      case "RESOLVED":
        return "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400";
      default:
        return "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-400";
    }
  };

  return (
    <MainLayout>
      <div className="min-h-screen bg-[#fafafa] dark:bg-slate-950 pt-28 pb-20 px-6">
        <div className="max-w-5xl mx-auto space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <Link
                href="/help-center"
                className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-500 hover:text-orange-600 mb-2"
              >
                <ArrowLeftIcon className="w-3.5 h-3.5" />
                Back to Help Center
              </Link>
              <h1 className="text-3xl font-black text-slate-900 dark:text-white">
                My Support Tickets
              </h1>
              <p className="text-xs text-slate-500 mt-1">
                Track progress, reply to support engineers, and review resolved cases.
              </p>
            </div>

            <button
              onClick={() => setIsModalOpen(true)}
              className="px-5 py-2.5 bg-orange-600 text-white text-xs font-bold rounded-2xl hover:bg-orange-700 transition-colors flex items-center gap-2 shadow-md"
            >
              <PlusIcon className="w-4 h-4" />
              New Support Ticket
            </button>
          </div>

          {/* Search & Status Filters */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-4 flex flex-col md:flex-row gap-3 items-center justify-between">
            <div className="relative w-full md:w-72">
              <MagnifyingGlassIcon className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && fetchTickets(1)}
                placeholder="Search ticket # or subject..."
                className="w-full pl-9 pr-3 py-2 bg-slate-50 dark:bg-slate-800 rounded-xl text-xs outline-none focus:ring-1 focus:ring-orange-500"
              />
            </div>

            <div className="flex gap-1.5 overflow-x-auto w-full md:w-auto text-[11px] font-bold">
              {["ALL", "NEW", "IN_PROGRESS", "PENDING_CUSTOMER", "RESOLVED", "CLOSED", "REOPENED"].map(
                (st) => (
                  <button
                    key={st}
                    onClick={() => setStatusFilter(st)}
                    className={`px-3 py-1.5 rounded-lg whitespace-nowrap transition-colors ${
                      statusFilter === st
                        ? "bg-orange-600 text-white"
                        : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                    }`}
                  >
                    {st.replace("_", " ")}
                  </button>
                )
              )}
            </div>
          </div>

          {/* Ticket List */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl overflow-hidden shadow-sm">
            {loading ? (
              <div className="p-12 text-center text-xs text-slate-400">
                Loading your tickets...
              </div>
            ) : error ? (
              <div className="p-12 text-center space-y-4">
                <TicketIcon className="w-10 h-10 text-slate-300 mx-auto" />
                <p className="text-sm font-bold text-slate-700 dark:text-slate-200">{error}</p>
                {authStatus === "unauthenticated" && (
                  <Link
                    href="/signin?callbackUrl=/help-center/tickets"
                    className="inline-block px-6 py-2.5 bg-orange-600 text-white text-xs font-bold rounded-xl hover:bg-orange-700"
                  >
                    Sign In
                  </Link>
                )}
              </div>
            ) : tickets.length === 0 ? (
              <div className="p-12 text-center space-y-3">
                <ChatBubbleLeftRightIcon className="w-10 h-10 text-slate-300 mx-auto" />
                <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
                  No tickets found
                </p>
                <p className="text-xs text-slate-400">
                  You have no support tickets matching the current filter.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {tickets.map((t) => (
                  <Link
                    key={t.id}
                    href={`/help-center/tickets/${t.id}`}
                    className="block p-5 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold text-orange-600">
                          {t.ticketNumber}
                        </span>
                        <span
                          className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full ${getStatusBadge(
                            t.status
                          )}`}
                        >
                          {t.status.replace(/_/g, " ")}
                        </span>
                        {t.environment && (
                          <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-500">
                            {t.environment.replace(/_/g, " ")}
                          </span>
                        )}
                      </div>
                      <span className="text-[11px] text-slate-400 flex items-center gap-1">
                        <ClockIcon className="w-3.5 h-3.5" />
                        {new Date(t.updatedAt || t.createdAt).toLocaleDateString()}
                      </span>
                    </div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                      {t.subject}
                    </h3>
                    {t.messages?.[0]?.message && (
                      <p className="text-xs text-slate-500 line-clamp-1 mt-1">
                        {t.messages[0].message}
                      </p>
                    )}
                  </Link>
                ))}
              </div>
            )}

            {totalPages > 1 && (
              <div className="p-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
                <button
                  disabled={page <= 1}
                  onClick={() => {
                    const prev = Math.max(1, page - 1);
                    setPage(prev);
                    fetchTickets(prev);
                  }}
                  className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 font-bold disabled:opacity-40"
                >
                  Previous
                </button>
                <span className="text-slate-500">
                  Page {page} of {totalPages}
                </span>
                <button
                  disabled={page >= totalPages}
                  onClick={() => {
                    const next = Math.min(totalPages, page + 1);
                    setPage(next);
                    fetchTickets(next);
                  }}
                  className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 font-bold disabled:opacity-40"
                >
                  Next
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      <LiveSupportModal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} />
    </MainLayout>
  );
}
