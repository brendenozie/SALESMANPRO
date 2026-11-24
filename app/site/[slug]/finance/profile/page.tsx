'use client';
import { useParams as _useDownloadsParams } from "next/navigation";
import _CustomerDownloadsPanel from "@/components/site/shared/CustomerDownloadsPanel";

import React, { useState, useEffect, useCallback } from 'react';
import { useSession, signOut } from 'next-auth/react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import {
  BuildingLibraryIcon,
  DocumentTextIcon,
  CreditCardIcon,
  ShieldCheckIcon,
  ScaleIcon,
  CalendarDaysIcon,
  UserCircleIcon,
  ArrowRightOnRectangleIcon,
  CheckCircleIcon,
  ClockIcon,
} from '@heroicons/react/24/outline';

interface UserProfile {
  id: string;
  name: string | null;
  email: string;
  avatar: string | null;
  tier?: string;
}

interface ClientInvoice {
  id: string;
  invoiceNumber: string;
  amount: number;
  amountPaid: number;
  amountDue: number;
  currency: string;
  issueDate: string;
  dueDate: string;
  status: string;
  notes?: string;
}

interface ClientCase {
  id: string;
  title: string;
  description?: string;
  caseType: string;
  status: string;
  updatedAt: string;
  assignedTo?: {
    id: string;
    specialty?: string;
    user?: { name?: string | null };
  };
}

interface ClientAppointment {
  id: string;
  date: string;
  status: string;
  notes?: string;
  expert?: {
    id: string;
    specialty?: string;
    user?: { name?: string | null };
  };
}

interface PortalSummary {
  totalBilled: number;
  totalPaid: number;
  outstandingBalance: number;
  activeCasesCount: number;
  upcomingAppointmentsCount: number;
}

type PortalTab = 'overview' | 'invoices' | 'cases' | 'appointments';

const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL || '/api';

const FinanceLegalDashboard = () => {
  const { data: session, status } = useSession();
  const { slug } = useParams() as { slug: string };

  const [activeTab, setActiveTab] = useState<PortalTab>('overview');
  const [user, setUser] = useState<UserProfile | null>(null);
  const [companyName, setCompanyName] = useState<string>('Client Portal');
  const [currency, setCurrency] = useState<string>('KES');
  const [summary, setSummary] = useState<PortalSummary>({
    totalBilled: 0,
    totalPaid: 0,
    outstandingBalance: 0,
    activeCasesCount: 0,
    upcomingAppointmentsCount: 0,
  });
  const [invoices, setInvoices] = useState<ClientInvoice[]>([]);
  const [cases, setCases] = useState<ClientCase[]>([]);
  const [appointments, setAppointments] = useState<ClientAppointment[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchUserData = useCallback(async () => {
    try {
      setLoading(true);
      const [profileRes, financeRes] = await Promise.all([
        fetch(`${apiBaseUrl}/site/${slug}/me/profile`, { credentials: 'include' }),
        fetch(`${apiBaseUrl}/site/${slug}/me/finance`, { credentials: 'include' }),
      ]);

      if (profileRes.ok) {
        const profileData = await profileRes.json();
        setUser(profileData);
      }

      if (financeRes.ok) {
        const data = await financeRes.json();
        if (data.companyName) setCompanyName(data.companyName);
        if (data.currency) setCurrency(data.currency);
        if (data.summary) setSummary(data.summary);
        setInvoices(Array.isArray(data.invoices) ? data.invoices : []);
        setCases(Array.isArray(data.cases) ? data.cases : []);
        setAppointments(Array.isArray(data.appointments) ? data.appointments : []);
      }
    } catch (error) {
      console.error('Error fetching client portal data:', error);
    } finally {
      setLoading(false);
    }
  }, [slug]);

  useEffect(() => {
    if (status === 'authenticated' && session?.user) {
      fetchUserData();
    } else if (status === 'unauthenticated') {
      setLoading(false);
    }
  }, [status, session, fetchUserData]);

  if (status === 'loading' || loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="animate-pulse text-xl text-slate-600">Loading your portal...</div>
      </div>
    );
  }

  if (status === 'unauthenticated') {
    return (
      <section className="flex items-center justify-center min-h-screen bg-slate-50">
        <div className="text-center">
          <UserCircleIcon className="w-20 h-20 mx-auto text-slate-400 mb-4" />
          <h2 className="text-2xl font-bold text-slate-800 mb-2">
            Please sign in to access your client portal.
          </h2>
          <Link href="/auth/signin">
            <button className="px-6 py-3 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold rounded-lg">
              Sign In
            </button>
          </Link>
        </div>
      </section>
    );
  }

  const displayUser = {
    name: user?.name || session?.user?.name || 'Client',
    tier: user?.tier || 'Client Account',
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 font-sans selection:bg-indigo-100">
      {/* Sidebar */}
      <aside className="fixed inset-y-0 left-0 w-20 lg:w-64 bg-[#0B1120] text-white transition-all z-20 flex flex-col justify-between">
        <div>
          <div className="h-20 flex items-center justify-center lg:justify-start lg:px-6 border-b border-white/10">
            <div className="w-8 h-8 bg-indigo-500 rounded-lg flex items-center justify-center text-white font-bold text-lg shrink-0">
              {companyName.charAt(0).toUpperCase()}
            </div>
            <span className="hidden lg:block ml-3 font-serif text-lg tracking-wide truncate">
              {companyName}
            </span>
          </div>

          <nav className="mt-8 px-4 space-y-2">
            <NavItem
              icon={<BuildingLibraryIcon className="w-5 h-5" />}
              label="Overview"
              active={activeTab === 'overview'}
              onClick={() => setActiveTab('overview')}
            />
            <NavItem
              icon={<CreditCardIcon className="w-5 h-5" />}
              label="Invoices & Payments"
              active={activeTab === 'invoices'}
              onClick={() => setActiveTab('invoices')}
            />
            <NavItem
              icon={<ScaleIcon className="w-5 h-5" />}
              label="Matters & Cases"
              active={activeTab === 'cases'}
              onClick={() => setActiveTab('cases')}
            />
            <NavItem
              icon={<CalendarDaysIcon className="w-5 h-5" />}
              label="Consultations"
              active={activeTab === 'appointments'}
              onClick={() => setActiveTab('appointments')}
            />
          </nav>
        </div>

        <div className="p-4 border-t border-white/10">
          <div className="flex items-center gap-3 p-2 rounded-xl bg-white/5">
            <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-indigo-400 to-cyan-300 shrink-0" />
            <div className="hidden lg:block truncate">
              <p className="text-sm font-medium truncate">{displayUser.name}</p>
              <p className="text-xs text-slate-400 truncate">{displayUser.tier}</p>
            </div>
          </div>
          <button
            onClick={() => {
              const returnTo = window.location.origin;
              signOut({
                redirect: true,
                callbackUrl: `/logout?returnTo=${encodeURIComponent(returnTo)}`,
              });
            }}
            className="mt-2 w-full flex items-center justify-center gap-2 p-2 rounded-xl text-slate-400 hover:bg-red-900/30 hover:text-red-300 transition-colors"
          >
            <ArrowRightOnRectangleIcon className="w-5 h-5" />
            <span className="hidden lg:block text-sm">Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="pl-20 lg:pl-64 transition-all">
        <header className="sticky top-0 z-10 bg-white/80 backdrop-blur-md border-b border-slate-200 px-8 h-20 flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-serif font-semibold text-slate-900">
              {activeTab === 'overview' && 'Client Overview'}
              {activeTab === 'invoices' && 'Invoices & Billing'}
              {activeTab === 'cases' && 'Active Matters & Cases'}
              {activeTab === 'appointments' && 'Scheduled Consultations'}
            </h1>
            <p className="text-xs text-slate-500 flex items-center gap-2">
              <ShieldCheckIcon className="w-3.5 h-3.5 text-green-600" />
              Tenant-isolated client portal • {companyName}
            </p>
          </div>
          <Link
            href={`/site/${slug}/finance/contact`}
            className="bg-[#0B1120] text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-slate-800 transition-colors"
          >
            Contact Advisory Team
          </Link>
        </header>

        <div className="p-8 max-w-7xl mx-auto space-y-8">
          {/* Metrics Row */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
              <p className="text-slate-500 text-sm font-medium uppercase tracking-wider">
                Outstanding Balance
              </p>
              <h3 className="text-3xl font-serif font-bold text-slate-900 mt-2">
                {currency} {summary.outstandingBalance.toLocaleString()}
              </h3>
              <p className="text-xs text-slate-500 mt-3">
                Total Paid: {currency} {summary.totalPaid.toLocaleString()}
              </p>
            </div>

            <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
              <div className="flex justify-between items-start">
                <div>
                  <p className="text-slate-500 text-sm font-medium uppercase tracking-wider">
                    Active Matters
                  </p>
                  <h3 className="text-3xl font-serif font-bold text-slate-900 mt-2">
                    {summary.activeCasesCount}
                  </h3>
                </div>
                <div className="bg-indigo-50 p-2 rounded-lg text-indigo-600">
                  <ScaleIcon className="w-6 h-6" />
                </div>
              </div>
              <p className="text-xs text-slate-500 mt-3">
                {cases.length} total matter(s) on record
              </p>
            </div>

            <div className="bg-[#0B1120] p-6 rounded-xl shadow-lg text-white">
              <p className="text-indigo-200 text-sm font-medium uppercase tracking-wider">
                Upcoming Consultations
              </p>
              <h3 className="text-3xl font-serif font-bold mt-2">
                {summary.upcomingAppointmentsCount}
              </h3>
              <button
                onClick={() => setActiveTab('appointments')}
                className="mt-4 w-full py-2 bg-indigo-600 hover:bg-indigo-500 rounded-lg text-sm font-medium transition-colors"
              >
                View Schedule
              </button>
            </div>
          </div>

          {/* Invoices Section */}
          {(activeTab === 'overview' || activeTab === 'invoices') && (
            <div className="bg-white rounded-xl border border-slate-200 shadow-sm">
              <div className="p-6 border-b border-slate-100 flex justify-between items-center">
                <h3 className="font-serif font-bold text-lg text-slate-900">
                  Recent Invoices
                </h3>
                {activeTab === 'overview' && invoices.length > 0 && (
                  <button
                    onClick={() => setActiveTab('invoices')}
                    className="text-indigo-600 text-sm font-medium hover:text-indigo-800"
                  >
                    View All
                  </button>
                )}
              </div>

              {invoices.length === 0 ? (
                <div className="p-8 text-center text-slate-500 text-sm">
                  No invoices have been issued to your account yet.
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {(activeTab === 'overview' ? invoices.slice(0, 5) : invoices).map((inv) => (
                    <div
                      key={inv.id}
                      className="p-4 hover:bg-slate-50 flex items-center justify-between transition-colors"
                    >
                      <div className="flex items-center gap-4">
                        <div className="w-10 h-10 rounded-full bg-indigo-50 flex items-center justify-center">
                          <DocumentTextIcon className="w-5 h-5 text-indigo-600" />
                        </div>
                        <div>
                          <p className="font-medium text-slate-900">
                            Invoice #{inv.invoiceNumber}
                          </p>
                          <p className="text-xs text-slate-500">
                            Due: {new Date(inv.dueDate).toLocaleDateString()}
                          </p>
                        </div>
                      </div>
                      <div className="text-right">
                        <p className="font-bold font-mono text-slate-900">
                          {inv.currency || currency} {Number(inv.amount || 0).toLocaleString()}
                        </p>
                        <span
                          className={`inline-flex items-center gap-1 text-[10px] font-bold uppercase px-2 py-0.5 rounded-full mt-1 ${inv.status === 'PAID'
                              ? 'bg-green-100 text-green-700'
                              : inv.status === 'OVERDUE'
                                ? 'bg-red-100 text-red-700'
                                : 'bg-amber-100 text-amber-700'
                            }`}
                        >
                          {inv.status === 'PAID' ? (
                            <CheckCircleIcon className="w-3 h-3" />
                          ) : (
                            <ClockIcon className="w-3 h-3" />
                          )}
                          {inv.status}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Cases Section */}
          {(activeTab === 'overview' || activeTab === 'cases') && (
            <div className="bg-white rounded-xl border border-slate-200 shadow-sm">
              <div className="p-6 border-b border-slate-100 flex justify-between items-center">
                <h3 className="font-serif font-bold text-lg text-slate-900">
                  Legal &amp; Financial Matters
                </h3>
              </div>

              {cases.length === 0 ? (
                <div className="p-8 text-center text-slate-500 text-sm">
                  No active matters assigned to your account.
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {cases.map((c) => (
                    <div key={c.id} className="p-5 flex items-center justify-between">
                      <div>
                        <p className="font-semibold text-slate-900">{c.title}</p>
                        <p className="text-xs text-slate-500 mt-1">
                          Type: {c.caseType} • Advisor:{' '}
                          {c.assignedTo?.user?.name || 'Assigned Specialist'}
                        </p>
                      </div>
                      <span className="text-xs font-bold uppercase px-3 py-1 rounded-full bg-indigo-50 text-indigo-700">
                        {c.status}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Appointments Section */}
          {(activeTab === 'overview' || activeTab === 'appointments') && (
            <div className="bg-white rounded-xl border border-slate-200 shadow-sm">
              <div className="p-6 border-b border-slate-100">
                <h3 className="font-serif font-bold text-lg text-slate-900">
                  Consultations &amp; Meetings
                </h3>
              </div>

              {appointments.length === 0 ? (
                <div className="p-8 text-center text-slate-500 text-sm">
                  No scheduled consultations.
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {appointments.map((apt) => (
                    <div key={apt.id} className="p-5 flex items-center justify-between">
                      <div>
                        <p className="font-semibold text-slate-900">
                          {new Date(apt.date).toLocaleString()}
                        </p>
                        <p className="text-xs text-slate-500 mt-1">
                          Advisor: {apt.expert?.user?.name || 'Specialist'}
                          {apt.notes ? ` • ${apt.notes}` : ''}
                        </p>
                      </div>
                      <span className="text-xs font-bold uppercase px-3 py-1 rounded-full bg-slate-100 text-slate-700">
                        {apt.status}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </main>
    </div>
  );
};

const NavItem = ({
  icon,
  label,
  active,
  onClick,
}: {
  icon: React.ReactNode;
  label: string;
  active: boolean;
  onClick: () => void;
}) => (
  <button
    type="button"
    onClick={onClick}
    className={`w-full flex items-center gap-3 px-4 py-3 rounded-lg cursor-pointer transition-colors ${active
        ? 'bg-indigo-600 text-white'
        : 'text-slate-400 hover:text-white hover:bg-white/5'
      }`}
  >
    {icon}
    <span className="hidden lg:inline font-medium text-sm">{label}</span>
  </button>
);



export default function ProfileWithDownloadsWrapper(props: any) {
  const _params = _useDownloadsParams();
  const _slug = String((_params as any)?.slug || "");
  return (
    <>
      <FinanceLegalDashboard {...props} />
      {_slug && (
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
          <_CustomerDownloadsPanel slug={_slug} />
        </div>
      )}
    </>
  );
}
