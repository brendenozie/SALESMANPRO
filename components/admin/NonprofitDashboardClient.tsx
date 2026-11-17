"use client";

import React from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import {
  GiftIcon,
  UsersIcon,
  CalendarDaysIcon,
  MegaphoneIcon,
  HeartIcon,
  BoltIcon,
  UserGroupIcon,
  ShieldCheckIcon,
  ClipboardDocumentCheckIcon,
  ChartBarIcon,
} from "@heroicons/react/24/outline";
import { useParams } from "next/navigation";

const Chart = dynamic(() => import("react-apexcharts"), { ssr: false });

interface Task {
  id: string;
  name: string;
  dueDate: string;
  dueTime: string;
}

interface MonthlyDonation {
  month: string;
  amount: number;
}

interface VolunteerGrowth {
  month: string;
  new: number;
}

interface NonprofitDashboardData {
  currency?: string;
  organizationType?: string;
  enabledModules?: Record<string, boolean> | null;
  metrics: {
    totalDonations: number;
    activeCampaigns: number;
    totalVolunteers: number;
    upcomingEvents: number;
    activeMembers?: number;
    pendingMembers?: number;
    openBeneficiaries?: number;
    activeGroups?: number;
  };
  tasks: Task[];
  charts: {
    monthlyDonations: MonthlyDonation[];
    volunteerGrowth: VolunteerGrowth[];
  };
}

const DonationTrendChart: React.FC<{ data: MonthlyDonation[]; currency: string }> = ({ data, currency }) => {
  const series = [
    {
      name: `Donations (${currency})`,
      data: data.map((d) => d.amount),
    },
  ];

  const options: any = {
    chart: { type: "line", toolbar: { show: false }, zoom: { enabled: false } },
    stroke: { curve: "smooth", width: 4 },
    colors: ["#ea580c"],
    markers: { size: 4 },
    xaxis: {
      categories: data.map((d) => d.month),
      labels: { style: { colors: "#64748b" } },
    },
    yaxis: {
      labels: {
        formatter: (val: number) => `${currency} ${val.toLocaleString()}`,
      },
    },
    tooltip: {
      y: {
        formatter: (val: number) => `${currency} ${val.toLocaleString()}`,
      },
    },
  };

  return <Chart options={options} series={series} type="line" height={280} />;
};

const VolunteerGrowthChart: React.FC<{ data: VolunteerGrowth[] }> = ({ data }) => {
  const series = [
    {
      name: "New Volunteers",
      data: data.map((d) => d.new),
    },
  ];

  const options: any = {
    chart: { type: "bar", toolbar: { show: false } },
    plotOptions: {
      bar: {
        borderRadius: 6,
        columnWidth: "60%",
        distributed: true,
      },
    },
    colors: ["#2563eb", "#3b82f6", "#60a5fa", "#93c5fd", "#1d4ed8", "#3b82f6"],
    xaxis: {
      categories: data.map((d) => d.month),
      labels: { style: { colors: "#64748b" } },
    },
    yaxis: { show: false },
    grid: { show: false },
    legend: { show: false },
  };

  return <Chart options={options} series={series} type="bar" height={280} />;
};

type Props = NonprofitDashboardData & {
  slug?: string;
};

export default function NonprofitDashboardClient({
  currency = "KES",
  organizationType,
  enabledModules,
  metrics,
  tasks = [],
  charts = { monthlyDonations: [], volunteerGrowth: [] },
}: Props) {
  const params = useParams();
  const routeSlug = (params?.slug as string) || "";

  const safeMetrics = {
    totalDonations: 0,
    activeCampaigns: 0,
    totalVolunteers: 0,
    upcomingEvents: 0,
    activeMembers: 0,
    pendingMembers: 0,
    openBeneficiaries: 0,
    activeGroups: 0,
    ...(metrics || {}),
  };

  const isEnabled = (key: string) => !enabledModules || enabledModules[key] !== false;

  const cards = [
    {
      moduleKey: "donations",
      title: "YTD Confirmed Donations",
      value: `${currency} ${(safeMetrics.totalDonations ?? 0).toLocaleString()}`,
      icon: GiftIcon,
      color: "text-orange-600 border-orange-400 bg-orange-50",
      description: "Verified funds raised year-to-date",
      href: `/admin/${routeSlug}/donations`,
    },
    {
      moduleKey: "campaigns",
      title: "Active Campaigns",
      value: safeMetrics.activeCampaigns ?? 0,
      icon: MegaphoneIcon,
      color: "text-fuchsia-600 border-fuchsia-400 bg-fuchsia-50",
      description: "Currently running fundraising appeals",
      href: `/admin/${routeSlug}/campaigns`,
    },
    {
      moduleKey: "members",
      title: "Active Members",
      value: `${safeMetrics.activeMembers ?? 0} (${safeMetrics.pendingMembers ?? 0} pending)`,
      icon: UsersIcon,
      color: "text-emerald-600 border-emerald-400 bg-emerald-50",
      description: "Registered community & org members",
      href: `/admin/${routeSlug}/members`,
    },
    {
      moduleKey: "volunteers",
      title: "Approved Volunteers",
      value: safeMetrics.totalVolunteers ?? 0,
      icon: ClipboardDocumentCheckIcon,
      color: "text-indigo-600 border-indigo-400 bg-indigo-50",
      description: "Active verified volunteers",
      href: `/admin/${routeSlug}/volunteers`,
    },
    {
      moduleKey: "communityGroups",
      title: "Active Community Groups",
      value: safeMetrics.activeGroups ?? 0,
      icon: UserGroupIcon,
      color: "text-cyan-600 border-cyan-400 bg-cyan-50",
      description: "Chapters & interest groups",
      href: `/admin/${routeSlug}/community-groups`,
    },
    {
      moduleKey: "beneficiaries",
      title: "Open Beneficiary Cases",
      value: safeMetrics.openBeneficiaries ?? 0,
      icon: ShieldCheckIcon,
      color: "text-rose-600 border-rose-400 bg-rose-50",
      description: "Protected service delivery cases",
      href: `/admin/${routeSlug}/beneficiaries`,
    },
    {
      moduleKey: "events",
      title: "Upcoming Events",
      value: safeMetrics.upcomingEvents ?? 0,
      icon: CalendarDaysIcon,
      color: "text-green-600 border-green-400 bg-green-50",
      description: "Scheduled this quarter",
      href: `/admin/${routeSlug}/manage-events`,
    },
    {
      moduleKey: "impact",
      title: "Impact & Reports",
      value: organizationType || "M&E",
      icon: ChartBarIcon,
      color: "text-amber-600 border-amber-400 bg-amber-50",
      description: "Indicators, governance & exports",
      href: `/admin/${routeSlug}/impact`,
    },
  ].filter((c) => isEnabled(c.moduleKey));

  return (
    <div className="min-h-screen bg-gray-50 pb-12">
      <div className="max-w-7xl mx-auto py-10 px-4">
        <header className="mb-10 p-8 rounded-3xl shadow-xl bg-gradient-to-br from-blue-900 to-gray-950">
          <div className="flex flex-col md:flex-row justify-between gap-6 items-center">
            <div>
              <p className="text-orange-400 font-semibold">Empowering Change</p>
              <h1 className="text-4xl md:text-5xl font-extrabold text-white">
                Impact Command Center
              </h1>
              <p className="text-indigo-200 mt-2">
                Integrated Non-Profit & Community Operations Hub
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link
                href={`/admin/${routeSlug}/campaigns`}
                className="px-6 py-3.5 bg-orange-500 text-white font-bold rounded-full hover:bg-orange-600 transition flex items-center gap-2"
              >
                <HeartIcon className="w-5 h-5" /> Launch New Appeal
              </Link>
              <Link
                href={`/admin/${routeSlug}/nonprofit-settings`}
                className="px-6 py-3.5 bg-white/10 text-white font-semibold rounded-full hover:bg-white/20 transition"
              >
                Org Profile
              </Link>
            </div>
          </div>
        </header>

        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 mb-10">
          {cards.map((card) => (
            <Link
              key={card.title}
              href={card.href}
              className={`p-6 bg-white rounded-2xl shadow-sm hover:shadow-md transition border-t-4 ${card.color.split(" ")[1]}`}
            >
              <div
                className={`w-11 h-11 rounded-full ${card.color.split(" ")[2]} flex items-center justify-center mb-3`}
              >
                <card.icon className={`w-6 h-6 ${card.color.split(" ")[0]}`} />
              </div>
              <p className="text-2xl font-black text-gray-900">{card.value}</p>
              <h3 className="font-bold text-gray-700 mt-1">{card.title}</h3>
              <p className="text-xs text-gray-500 mt-0.5">{card.description}</p>
            </Link>
          ))}
        </section>

        <section className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          <div className="lg:col-span-2 space-y-8">
            <div className="bg-white p-6 rounded-2xl shadow-sm">
              <h3 className="text-xl font-bold mb-4 flex gap-2 items-center">
                <GiftIcon className="w-6 h-6 text-orange-500" />
                Donation Trajectory (Last 6 Months)
              </h3>
              <DonationTrendChart data={charts.monthlyDonations || []} currency={currency} />
            </div>

            <div className="bg-white p-6 rounded-2xl shadow-sm">
              <h3 className="text-xl font-bold mb-4 flex gap-2 items-center">
                <UsersIcon className="w-6 h-6 text-blue-500" />
                Volunteer Enrollment (Last 6 Months)
              </h3>
              <VolunteerGrowthChart data={charts.volunteerGrowth || []} />
            </div>
          </div>

          <div className="bg-white p-6 rounded-2xl shadow-sm h-fit sticky top-8">
            <h3 className="text-xl font-bold mb-4 flex gap-2 items-center">
              <BoltIcon className="w-6 h-6 text-orange-500" />
              Urgent Tasks
            </h3>

            {tasks.length === 0 ? (
              <p className="text-sm text-gray-400">No urgent tasks scheduled for this week.</p>
            ) : (
              tasks.map((t) => (
                <div
                  key={t.id}
                  className="p-4 mb-3 bg-gray-50 rounded-xl border-l-4 border-orange-500"
                >
                  <p className="font-bold text-gray-900">{t.name}</p>
                  <div className="flex justify-between text-xs text-gray-500 mt-1">
                    <span>{t.dueDate}</span>
                    <span>{t.dueTime}</span>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
