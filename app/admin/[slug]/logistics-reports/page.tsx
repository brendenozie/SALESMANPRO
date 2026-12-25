import React from "react";
import Link from "next/link";
import { getAuthSession } from "@/lib/auth";
import { findCompanyCached } from "@/lib/company-fetcher";
import { requireAdminPage } from "@/lib/rbac/adminPageGuard";
import { getLogisticsReport, REPORT_DAYS } from "@/lib/logistics/reports";
import { failureReason, money, statusLabel } from "@/lib/logistics/shipmentView";

export const dynamic = "force-dynamic";

const card = "rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900";
const cell = "px-4 py-3";

function Table({ title, head, rows, empty }: { title: string; head: string[]; rows: Array<Array<React.ReactNode>>; empty: string }) {
  return (
    <section className={`${card} overflow-hidden`}>
      <h2 className="border-b border-slate-200 p-4 font-bold dark:border-slate-800">{title}</h2>
      {rows.length === 0 ? <p className="p-6 text-sm text-slate-600 dark:text-slate-300">{empty}</p> : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-xs text-slate-600 dark:text-slate-300"><tr>{head.map((h, i) => <th key={h} className={`${cell} font-semibold ${i ? "text-right" : ""}`}>{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">{rows.map((r, i) => <tr key={i}>{r.map((c, n) => <td key={n} className={`${cell} ${n ? "text-right tabular-nums" : ""}`}>{c}</td>)}</tr>)}</tbody>
          </table>
        </div>
      )}
    </section>
  );
}

/** How the business has performed. Every figure is counted from shipments, payments and fleet records in the period. */
export default async function LogisticsReportsPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ days?: string }> }) {
  const { slug } = await params;
  const session = await getAuthSession();
  const company = await findCompanyCached(slug || session?.user?.id || "", "page");
  if (!company) return <div className="p-8 text-slate-600 dark:text-slate-300">Company not found</div>;
  await requireAdminPage(company, "logistics-reports");
  const asked = Number((await searchParams).days);
  const days = REPORT_DAYS.includes(asked) ? asked : 30;
  const currency = (company as any).currency || "KES";
  const base = `/admin/${company.slug || slug}`;
  const r = await getLogisticsReport(company.id, days).catch((err) => {
    console.error("[LogisticsReportsPage]", err?.message);
    return null;
  });
  const percent = (v: number | null) => (v === null ? "—" : `${v}%`);
  const hours = (v: number | null) => (v === null ? "—" : v < 48 ? `${v} h` : `${Math.round(v / 24)} days`);

  return (
    <main className="min-h-screen bg-slate-50 p-4 text-slate-900 dark:bg-slate-950 dark:text-slate-100 sm:p-6 lg:p-8">
      <div className="mx-auto max-w-7xl space-y-6">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div><h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Delivery reports</h1><p className="mt-1 text-sm text-slate-600 dark:text-slate-300">Shipments booked in the last {days} days. <Link href={`${base}/store-transport-reports`} className="font-semibold text-sky-700 underline dark:text-sky-400">Fleet report</Link></p></div>
          <nav className="flex gap-2" aria-label="Period">{REPORT_DAYS.map((d) => <Link key={d} href={`${base}/logistics-reports?days=${d}`} aria-current={d === days ? "page" : undefined} className={`rounded-full border px-4 py-1.5 text-sm font-medium ${d === days ? "border-sky-600 bg-sky-600 text-white" : "border-slate-300 bg-white dark:border-slate-700 dark:bg-slate-900"}`}>{d} days</Link>)}</nav>
        </header>
        {!r ? <p role="alert" className={`${card} p-6 text-sm`}>The report could not be loaded. Please refresh the page.</p> : (
          <>
            <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              {([
                ["Booked", r.booked], ["Delivered", r.delivered], ["Success rate", percent(r.successRate), "Delivered out of delivered and failed"], ["Delivered by the planned day", percent(r.onTimeRate), r.onTimeOf ? `Of ${r.onTimeOf} deliveries` : "No deliveries yet"],
                ["Pickup to delivery", hours(r.medianHours), "Half were faster"], ["Billed", money(r.billed, currency)], ["Received", money(r.collected, currency)], ["Fuel and maintenance", money(r.fleetCost, currency)],
              ] as Array<[string, React.ReactNode, string?]>).map(([name, value, note]) => <div key={name} className={`${card} p-4`}><dt className="text-sm text-slate-600 dark:text-slate-300">{name}</dt><dd className="mt-1 text-xl font-bold tabular-nums sm:text-2xl">{value}</dd>{note && <dd className="mt-1 text-xs text-slate-600 dark:text-slate-300">{note}</dd>}</div>)}
            </dl>
            <div className="grid items-start gap-6 lg:grid-cols-2">
              <Table title="Drivers" head={["Driver", "Delivered", "Failed", "Success"]} empty="No driver has finished a delivery in this period." rows={r.drivers.map((d) => [d.name, d.delivered, d.failed, percent(d.successRate)])} />
              <Table title="Services" head={["Service", "Booked", "Billed"]} empty="No bookings in this period." rows={r.services.map((s) => [s.name, s.booked, money(s.billed, currency)])} />
              <Table title="Why deliveries failed" head={["Reason", "Times"]} empty="No failed attempts in this period." rows={r.failures.map((f) => [failureReason(f.reason), f.count])} />
              <Table title="Where shipments are now" head={["Status", "Shipments"]} empty="No bookings in this period." rows={r.statuses.map((s) => [statusLabel(s.status), s.count])} />
            </div>
          </>
        )}
      </div>
    </main>
  );
}
