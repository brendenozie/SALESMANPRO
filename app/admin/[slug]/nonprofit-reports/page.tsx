"use client";

import React, { useEffect, useState } from "react";
import { DocumentTextIcon, ArrowDownTrayIcon } from "@heroicons/react/24/outline";

const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL || "/api";

export default function NonprofitReportsPage() {
  const [report, setReport] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const res = await fetch(`${apiBaseUrl}/admin/nonprofit/reports`);
        if (res.ok) {
          const json = await res.json();
          setReport(json?.data);
        }
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const exportCsv = () => {
    if (!report) return;
    const rows = [
      ["Category", "Metric", "Value"],
      ["Financial", "Confirmed Donations Total", report.financial.confirmedDonationsTotal],
      ["Financial", "Confirmed Donations Count", report.financial.confirmedDonationsCount],
      ["Financial", "Outstanding Pledges Total", report.financial.outstandingPledgesTotal],
      ["Financial", "Approved Expenses Total", report.financial.approvedExpensesTotal],
      ["Financial", "Grants Awarded Total", report.financial.grantsAwardedTotal],
      ["Community", "Approved Volunteers", report.community.approvedVolunteersCount],
      ["Community", "Total Volunteer Hours", report.community.totalVolunteerHours],
      ["Impact", "Beneficiaries Served", report.impact.totalBeneficiariesServed],
      ["Impact", "Assistances Delivered", report.impact.totalAssistancesDelivered],
    ];
    const csv = rows.map((r) => r.join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `nonprofit-report-${new Date().toISOString().split("T")[0]}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (loading) return <div className="p-8 text-gray-500">Generating organizational report...</div>;

  return (
    <div className="p-6 md:p-8 bg-gray-50 min-h-screen">
      <div className="max-w-6xl mx-auto">
        <div className="flex justify-between items-center mb-6">
          <div className="flex items-center gap-3">
            <DocumentTextIcon className="w-8 h-8 text-emerald-600" />
            <div>
              <h1 className="text-3xl font-bold text-gray-900">Organizational Accountability & Reports</h1>
              <p className="text-sm text-gray-500">Live aggregated metrics from persisted donations, grants, expenses, members, volunteers, and beneficiaries.</p>
            </div>
          </div>
          <button onClick={exportCsv} className="px-4 py-2.5 bg-emerald-600 text-white rounded-xl font-semibold text-sm flex items-center gap-2">
            <ArrowDownTrayIcon className="w-5 h-5" /> Export CSV
          </button>
        </div>

        {report && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="bg-white p-6 rounded-2xl shadow-sm border space-y-2">
              <h2 className="font-bold text-lg text-gray-900">Financial Summary</h2>
              <p className="text-sm text-gray-600">Confirmed Donations: <strong>{report.financial.confirmedDonationsTotal.toLocaleString()}</strong> ({report.financial.confirmedDonationsCount})</p>
              <p className="text-sm text-gray-600">Outstanding Pledges: <strong>{report.financial.outstandingPledgesTotal.toLocaleString()}</strong> ({report.financial.outstandingPledgesCount})</p>
              <p className="text-sm text-gray-600">Grants Awarded: <strong>{report.financial.grantsAwardedTotal.toLocaleString()}</strong> ({report.financial.grantsAwardedCount})</p>
              <p className="text-sm text-gray-600">Approved Expenses: <strong>{report.financial.approvedExpensesTotal.toLocaleString()}</strong> ({report.financial.approvedExpensesCount})</p>
            </div>

            <div className="bg-white p-6 rounded-2xl shadow-sm border space-y-2">
              <h2 className="font-bold text-lg text-gray-900">Community & Volunteers</h2>
              <p className="text-sm text-gray-600">Approved Volunteers: <strong>{report.community.approvedVolunteersCount}</strong></p>
              <p className="text-sm text-gray-600">Verified Volunteer Hours: <strong>{report.community.totalVolunteerHours} hrs</strong></p>
              {(report.community.membersByStatus || []).map((m: any) => (
                <p key={m.status} className="text-sm text-gray-600">Members ({m.status}): <strong>{m._count.id}</strong></p>
              ))}
            </div>

            <div className="bg-white p-6 rounded-2xl shadow-sm border space-y-2">
              <h2 className="font-bold text-lg text-gray-900">Service Delivery & Impact</h2>
              <p className="text-sm text-gray-600">Beneficiaries Registered: <strong>{report.impact.totalBeneficiariesServed}</strong></p>
              <p className="text-sm text-gray-600">Assistances Delivered: <strong>{report.impact.totalAssistancesDelivered}</strong></p>
              <p className="text-sm text-gray-600">Verified M&E Indicators: <strong>{report.impact.verifiedIndicators?.length || 0}</strong></p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
