"use client";

import React from "react";
import Link from "next/link";
import {
  ShoppingBagIcon as ShoppingBag,
  CubeIcon as Package,
  ClipboardDocumentListIcon as ClipboardList,
  UsersIcon as Users,
  WalletIcon as Wallet,
  ChartBarIcon as BarChart3,
  ShieldCheckIcon as ShieldCheck,
  MapPinIcon as MapPin,
  BuildingStorefrontIcon as Store,
  WrenchScrewdriverIcon as Wrench,
  TruckIcon as Truck,
  CakeIcon as UtensilsCrossed,
  BuildingOffice2Icon as Building2,
  MegaphoneIcon as Megaphone,
  Cog6ToothIcon as Settings,
  EyeIcon as Eye,
  LockClosedIcon as Lock,
  ArrowRightIcon as ArrowRight,
} from "@heroicons/react/24/outline";

export interface StaffRoleDashboardProps {
  slug: string;
  companyName: string;
  userName: string;
  roleName: string;
  accessScope: string;
  permissions: string[];
  educationModel?: string | null;
  assignedStores: { id: string; name: string; city?: string }[];
  metrics: {
    ordersCount?: number;
    lowStockCount?: number;
    customersCount?: number;
    pendingDeliveriesCount?: number;
    outstandingFeesCount?: number;
    libraryBooksCount?: number;
    studentsCount?: number;
  };
}

interface ModuleTile {
  key: string;
  title: string;
  description: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  requiredAny: string[];
  writePerms: string[];
  accent: string;
  metricLabel?: string;
  metricValue?: number;
}

export default function StaffRoleDashboard({
  slug,
  companyName,
  userName,
  roleName,
  accessScope,
  permissions,
  educationModel,
  assignedStores,
  metrics,
}: StaffRoleDashboardProps) {
  const permSet = new Set(permissions);
  const hasAny = (list: string[]) => list.some((p) => permSet.has(p));
  const isSchoolContext = educationModel === "SCHOOL" || educationModel === "HYBRID";

  const schoolTiles: ModuleTile[] = [
    {
      key: "school_fees",
      title: "School Fees & Invoices",
      description: "Manage student fee structures, arrears invoices, receipts, and payment links.",
      href: `/admin/${slug}/fee`,
      icon: Wallet,
      requiredAny: ["finance.view", "finance.transactions"],
      writePerms: ["finance.transactions", "finance.approve"],
      accent: "from-emerald-600 to-teal-700",
      metricLabel: "Fee Records",
      metricValue: metrics.outstandingFeesCount,
    },
    {
      key: "school_library",
      title: "Library Inventory & Borrowing",
      description: "Manage library catalog, book issuances, returns, and overdue fines.",
      href: `/admin/${slug}/library-books`,
      icon: Package,
      requiredAny: ["inventory.view", "inventory.edit"],
      writePerms: ["inventory.create", "inventory.edit"],
      accent: "from-indigo-500 to-violet-600",
      metricLabel: "Books",
      metricValue: metrics.libraryBooksCount,
    },
    {
      key: "school_admissions",
      title: "Students & Admissions",
      description: "Manage student enrollments, class placements, and school notices.",
      href: `/admin/${slug}/students`,
      icon: Users,
      requiredAny: ["school.view", "customers.view"],
      writePerms: ["school.manage", "customers.create"],
      accent: "from-sky-500 to-blue-600",
      metricLabel: "Students",
      metricValue: metrics.studentsCount,
    },
    {
      key: "school_communications",
      title: "School Announcements & Notices",
      description: "Prepare and send official parent and staff communications.",
      href: `/admin/${slug}/schoolAnnouncements`,
      icon: Megaphone,
      requiredAny: ["cms.view", "marketing.view", "customers.view"],
      writePerms: ["cms.publish", "marketing.manage"],
      accent: "from-amber-500 to-orange-600",
    },
    {
      key: "school_transport",
      title: "School Transport & Routes",
      description: "Monitor school buses, routes, and student transport manifests.",
      href: `/admin/${slug}/transport-routes`,
      icon: Truck,
      requiredAny: ["logistics.view", "logistics.manage"],
      writePerms: ["logistics.manage"],
      accent: "from-cyan-500 to-blue-700",
    },
  ];

  const allTiles: ModuleTile[] = isSchoolContext ? schoolTiles : [
    {
      key: "pos",
      title: "Point of Sale (POS)",
      description: "Open register shift, create sales, and print customer receipts.",
      href: `/admin/${slug}/pos`,
      icon: ShoppingBag,
      requiredAny: ["pos.access", "pos.create_sale"],
      writePerms: ["pos.create_sale", "pos.open_shift"],
      accent: "from-orange-500 to-amber-600",
    },
    {
      key: "orders",
      title: "Orders & Fulfilment",
      description: "View, process, and update customer orders within your store scope.",
      href: `/admin/${slug}/orders`,
      icon: ClipboardList,
      requiredAny: ["orders.view", "orders.process", "orders.create"],
      writePerms: ["orders.process", "orders.create"],
      accent: "from-blue-500 to-indigo-600",
      metricLabel: "Orders",
      metricValue: metrics.ordersCount,
    },
    {
      key: "inventory",
      title: "Inventory & Stock",
      description: "Monitor stock levels, adjust counts, and manage warehouse transfers.",
      href: `/admin/${slug}/inventory`,
      icon: Package,
      requiredAny: ["inventory.view", "inventory.edit", "inventory.adjust", "inventory.transfer"],
      writePerms: ["inventory.create", "inventory.edit", "inventory.adjust", "inventory.transfer"],
      accent: "from-emerald-500 to-teal-600",
      metricLabel: "Low Stock",
      metricValue: metrics.lowStockCount,
    },
    {
      key: "products",
      title: "Products & Catalog",
      description: "Browse or manage store products, categories, and pricing.",
      href: `/admin/${slug}/listings`,
      icon: Store,
      requiredAny: ["products.view", "products.create", "products.edit"],
      writePerms: ["products.create", "products.edit", "products.publish"],
      accent: "from-violet-500 to-purple-600",
    },
    {
      key: "customers",
      title: "Customers & CRM",
      description: "Access authorized customer profiles, leads, and inquiries.",
      href: `/admin/${slug}/customers`,
      icon: Users,
      requiredAny: ["customers.view", "customers.create", "customers.edit"],
      writePerms: ["customers.create", "customers.edit"],
      accent: "from-cyan-500 to-sky-600",
      metricLabel: "Customers",
      metricValue: metrics.customersCount,
    },
    {
      key: "finance",
      title: "Finance & Accounting",
      description: "Review payments, invoices, reconciliation, and financial statements.",
      href: `/admin/${slug}/finance`,
      icon: Wallet,
      requiredAny: ["finance.view", "finance.transactions", "finance.reports"],
      writePerms: ["finance.transactions", "finance.approve"],
      accent: "from-green-600 to-emerald-700",
    },
    {
      key: "reports",
      title: "Reports & Analytics",
      description: "Inspect sales, inventory, or financial analytics authorized for your role.",
      href: `/admin/${slug}/analytics`,
      icon: BarChart3,
      requiredAny: ["reports.sales", "reports.inventory", "reports.finance", "reports.staff"],
      writePerms: ["reports.export"],
      accent: "from-pink-500 to-rose-600",
    },
    {
      key: "services",
      title: "Bookings & Appointments",
      description: "Manage service bookings, appointments, and customer scheduling.",
      href: `/admin/${slug}/appointments`,
      icon: Wrench,
      requiredAny: ["services.view", "services.manage"],
      writePerms: ["services.manage"],
      accent: "from-amber-500 to-orange-600",
    },
    {
      key: "gym-check-in",
      title: "Gym Check-in",
      description: "Check members in and see whether their membership is current.",
      href: `/admin/${slug}/fitness-check-in`,
      icon: Users,
      requiredAny: ["fitness.desk"],
      writePerms: ["fitness.desk"],
      accent: "from-emerald-500 to-teal-600",
    },
    {
      key: "gym-memberships",
      title: "Gym Memberships",
      description: "Sell and renew memberships, and record payments.",
      href: `/admin/${slug}/fitness-memberships`,
      icon: Wallet,
      requiredAny: ["fitness.desk"],
      writePerms: ["fitness.desk"],
      accent: "from-lime-500 to-emerald-600",
    },
    {
      key: "gym-bookings",
      title: "Classes & Sessions",
      description: "Book members in, and see who is coming.",
      href: `/admin/${slug}/fitness-bookings`,
      icon: ClipboardList,
      requiredAny: ["fitness.desk"],
      writePerms: ["fitness.desk"],
      accent: "from-cyan-500 to-blue-600",
    },
    {
      key: "gym-coaching",
      title: "My Classes & Members",
      description: "The classes and sessions you lead, attendance, and training plans.",
      href: `/admin/${slug}/fitness-trainer-portal`,
      icon: ClipboardList,
      requiredAny: ["fitness.coach"],
      writePerms: ["fitness.coach"],
      accent: "from-orange-500 to-rose-600",
    },
    {
      key: "job-cards",
      title: "Work Orders & Job Cards",
      description: "Track active service job cards, diagnostics, parts, and completion stages.",
      href: `/admin/${slug}/job-cards`,
      icon: ClipboardList,
      requiredAny: ["services.view", "services.manage"],
      writePerms: ["services.manage"],
      accent: "from-cyan-500 to-blue-600",
    },
    {
      key: "restaurant",
      title: "Restaurant & Kitchen",
      description: "Manage menu, tables, reservations, and Kitchen Display orders.",
      href: `/admin/${slug}/menu`,
      icon: UtensilsCrossed,
      requiredAny: ["restaurant.view", "restaurant.manage"],
      writePerms: ["restaurant.manage"],
      accent: "from-red-500 to-orange-600",
    },
    {
      key: "logistics",
      title: "Deliveries & Logistics",
      description: "Track dispatches, delivery assignments, and fleet operations.",
      href: `/admin/${slug}/deliveries`,
      icon: Truck,
      requiredAny: ["logistics.view", "logistics.manage"],
      writePerms: ["logistics.manage"],
      accent: "from-indigo-500 to-blue-700",
      metricLabel: "Deliveries",
      metricValue: metrics.pendingDeliveriesCount,
    },
    {
      key: "property",
      title: "Real Estate & Property",
      description: "Manage properties, leases, showings, and maintenance requests.",
      href: `/admin/${slug}/properties`,
      icon: Building2,
      requiredAny: ["property.view", "property.manage"],
      writePerms: ["property.manage"],
      accent: "from-slate-600 to-slate-800",
    },
    {
      key: "marketing",
      title: "Marketing & Content",
      description: "Run promotions, campaigns, social posts, and website content.",
      href: `/admin/${slug}/marketing`,
      icon: Megaphone,
      requiredAny: ["marketing.view", "marketing.manage", "cms.view", "cms.publish"],
      writePerms: ["marketing.manage", "cms.publish"],
      accent: "from-fuchsia-500 to-pink-600",
    },
    {
      key: "staff",
      title: "Team & Schedules",
      description: "View staff roster, attendance, and schedules within your scope.",
      href: `/admin/${slug}/staff-members`,
      icon: ShieldCheck,
      requiredAny: ["staff.view", "staff.create", "staff.edit"],
      writePerms: ["staff.create", "staff.edit", "staff.assign_roles"],
      accent: "from-teal-500 to-cyan-600",
    },
    {
      key: "settings",
      title: "Store Settings",
      description: "Configure assigned store locations, hardware, and devices.",
      href: `/admin/${slug}/settings`,
      icon: Settings,
      requiredAny: ["settings.store", "settings.company"],
      writePerms: ["settings.store", "settings.company"],
      accent: "from-zinc-600 to-zinc-800",
    },
  ];

  const visibleTiles = allTiles.filter((t) => hasAny(t.requiredAny));

  const scopeLabel =
    accessScope === "COMPANY"
      ? "Company-Wide Scope"
      : accessScope === "OWN_RECORDS"
        ? "Own Records Only"
        : `Assigned Store Scope (${assignedStores.length})`;

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto space-y-6">
      {/* Staff Workspace Banner */}
      <div className="rounded-2xl bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 dark:from-slate-950 dark:via-slate-900 dark:to-slate-950 text-white p-6 sm:p-8 shadow-lg border border-slate-700/60">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                <ShieldCheck className="w-3.5 h-3.5" />
                {roleName}
              </span>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-500/20 text-blue-300 border border-blue-500/30">
                <MapPin className="w-3.5 h-3.5" />
                {scopeLabel}
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
              Welcome back, {userName}
            </h1>
            <p className="text-slate-300 text-sm max-w-2xl">
              Operating in <span className="font-semibold text-white">{companyName}</span>. Your dashboard displays only the modules, stores, and actions explicitly authorized for your role.
            </p>
          </div>
          <div className="bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-right shrink-0">
            <p className="text-xs text-slate-400 uppercase tracking-wider">Active Permissions</p>
            <p className="text-2xl font-bold text-white">{permissions.length}</p>
          </div>
        </div>

        {/* Assigned Stores Pills */}
        {assignedStores.length > 0 && (
          <div className="mt-5 pt-4 border-t border-white/10 flex flex-wrap items-center gap-2">
            <span className="text-xs text-slate-400 font-medium mr-1">Authorized Locations:</span>
            {assignedStores.map((st) => (
              <span
                key={st.id}
                className="inline-flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-lg bg-white/10 text-slate-100"
              >
                <Store className="w-3 h-3 text-amber-400" />
                {st.name}
                {st.city ? ` (${st.city})` : ""}
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Authorized Modules Grid */}
      {visibleTiles.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-10 text-center bg-white dark:bg-slate-900">
          <Lock className="w-10 h-10 mx-auto text-slate-400 mb-3" />
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
            No Modules Assigned Yet
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1 max-w-md mx-auto">
            Your staff account is active, but no module permissions have been assigned to your role yet. Please contact your store administrator.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {visibleTiles.map((tile) => {
            const Icon = tile.icon;
            const canWrite = hasAny(tile.writePerms);
            return (
              <Link
                key={tile.key}
                href={tile.href}
                className="group rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-sm hover:shadow-md hover:border-slate-300 dark:hover:border-slate-700 transition-all flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-start justify-between gap-3 mb-3">
                    <div
                      className={`w-11 h-11 rounded-xl bg-gradient-to-br ${tile.accent} text-white flex items-center justify-center shadow-sm`}
                    >
                      <Icon className="w-5 h-5" />
                    </div>
                    <span
                      className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-0.5 rounded-full ${
                        canWrite
                          ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                          : "bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300"
                      }`}
                    >
                      {!canWrite && <Eye className="w-3 h-3" />}
                      {canWrite ? "Full / Action" : "View Only"}
                    </span>
                  </div>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">
                    {tile.title}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                    {tile.description}
                  </p>
                </div>

                <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-300">
                  <span>
                    {tile.metricLabel && tile.metricValue !== undefined
                      ? `${tile.metricLabel}: ${tile.metricValue}`
                      : "Open Module"}
                  </span>
                  <ArrowRight className="w-4 h-4 text-slate-400 group-hover:translate-x-1 group-hover:text-blue-500 transition-all" />
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
