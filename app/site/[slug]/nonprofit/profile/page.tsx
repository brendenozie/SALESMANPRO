'use client';
import { useParams as _useDownloadsParams } from "next/navigation";
import _CustomerDownloadsPanel from "@/components/site/shared/CustomerDownloadsPanel";

import React, { useEffect, useState } from 'react';
import { useSession, signOut } from 'next-auth/react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import {
  HeartIcon,
  UsersIcon,
  HandThumbUpIcon,
  UserCircleIcon,
  IdentificationIcon,
  UserGroupIcon,
  ArrowDownTrayIcon,
} from '@heroicons/react/24/outline';

const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL || "/api";

function CommunityDashboard() {
  const { data: session, status } = useSession();
  const { slug } = useParams() as { slug: string };

  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (status === 'authenticated' && session?.user) {
      (async () => {
        try {
          setLoading(true);
          const res = await fetch(`${apiBaseUrl}/site/${slug}/me/nonprofit`);
          if (res.ok) {
            setData(await res.json());
          }
        } catch (err) {
          console.error('Error fetching portal data:', err);
        } finally {
          setLoading(false);
        }
      })();
    } else if (status === 'unauthenticated') {
      setLoading(false);
    }
  }, [status, session, slug]);

  if (status === 'loading' || loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F3F6F4]">
        <div className="animate-pulse text-xl text-slate-600">Loading your portal...</div>
      </div>
    );
  }

  if (status === 'unauthenticated') {
    return (
      <section className="flex items-center justify-center min-h-screen bg-[#F3F6F4] px-4">
        <div className="text-center bg-white p-10 rounded-2xl shadow-sm max-w-md w-full">
          <UserCircleIcon className="w-20 h-20 mx-auto text-slate-400 mb-4" />
          <h2 className="text-2xl font-bold text-slate-800 mb-2">Member & Supporter Portal</h2>
          <p className="text-sm text-slate-500 mb-6">Sign in to view your membership status, donations, volunteer hours, and community groups.</p>
          <Link href={`/auth/signin`}>
            <button className="px-6 py-3 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-lg w-full">
              Sign In
            </button>
          </Link>
        </div>
      </section>
    );
  }

  const currency = data?.currency || 'KES';
  const totalDonations = data?.totalDonations ?? 0;
  const hoursVolunteered = data?.hoursVolunteered ?? 0;
  const membership = data?.membership;
  const groups = data?.groups || [];
  const donations = data?.items || [];

  const downloadDonationReceiptPdf = async (d: any) => {
    const { jsPDF } = await import('jspdf');
    const doc = new jsPDF();
    doc.setFontSize(18);
    doc.text(data?.organizationName || 'Organization', 20, 25);
    doc.setFontSize(12);
    doc.text('OFFICIAL DONATION RECEIPT', 20, 35);
    doc.line(20, 39, 190, 39);

    doc.setFontSize(11);
    doc.text(`Receipt Number: ${d.receiptNumber || d.transactionId || d.id}`, 20, 52);
    doc.text(`Date: ${new Date(d.donationDate).toLocaleDateString()}`, 20, 62);
    doc.text(`Donor: ${session?.user?.name || session?.user?.email || 'Supporter'}`, 20, 72);
    doc.text(`Campaign / Fund: ${d.campaignName}`, 20, 82);
    doc.text(`Amount Confirmed: ${d.currency} ${Number(d.amount).toLocaleString()}`, 20, 92);
    doc.text(`Payment Method: ${d.paymentMethod || 'Verified Gateway'}`, 20, 102);
    doc.text(`Status: ${d.status}`, 20, 112);

    doc.setFontSize(9);
    doc.text('Thank you for supporting our mission and community.', 20, 132);
    doc.save(`receipt-${d.receiptNumber || d.id}.pdf`);
  };

  const downloadMembershipCertificatePdf = async () => {
    if (!membership || membership.status !== 'ACTIVE') return;
    const { jsPDF } = await import('jspdf');
    const doc = new jsPDF({ orientation: 'landscape' });
    doc.setDrawColor(16, 185, 129);
    doc.setLineWidth(2);
    doc.rect(12, 12, 273, 186);

    doc.setFontSize(24);
    doc.text(data?.organizationName || 'Organization', 148, 45, { align: 'center' });
    doc.setFontSize(16);
    doc.text('CERTIFICATE OF MEMBERSHIP', 148, 62, { align: 'center' });

    doc.setFontSize(12);
    doc.text('This certifies that', 148, 88, { align: 'center' });
    doc.setFontSize(22);
    doc.text(session?.user?.name || session?.user?.email || 'Member', 148, 105, { align: 'center' });

    doc.setFontSize(12);
    doc.text(`Membership Number: ${membership.membershipNumber || 'ACTIVE'}`, 148, 125, { align: 'center' });
    doc.text(`Category: ${membership.category}  |  Status: ${membership.status}`, 148, 137, { align: 'center' });
    if (membership.joinedAt) {
      doc.text(`Member Since: ${new Date(membership.joinedAt).toLocaleDateString()}`, 148, 149, { align: 'center' });
    }
    doc.save(`membership-certificate-${membership.membershipNumber || membership.id}.pdf`);
  };

  return (
    <div className="min-h-screen bg-[#F3F6F4] py-10 px-4">
      <div className="max-w-5xl mx-auto space-y-8">
        <div className="bg-white p-6 md:p-8 rounded-2xl shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-emerald-600">{data?.organizationName || "Community Portal"}</p>
            <h1 className="text-3xl font-bold text-slate-900 mt-1">Welcome, {session?.user?.name || session?.user?.email}</h1>
            <p className="text-sm text-slate-500 mt-1">
              Membership Status:{' '}
              <span className="font-semibold text-slate-800">
                {membership ? `${membership.status} (${membership.membershipNumber || 'Pending ID'})` : 'Not registered yet'}
              </span>
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link href={`/site/${slug}/nonprofit/donate`} className="px-4 py-2 bg-emerald-600 text-white rounded-xl text-sm font-semibold">
              Donate
            </Link>
            {membership?.status === 'ACTIVE' && (
              <button
                onClick={downloadMembershipCertificatePdf}
                className="px-4 py-2 bg-emerald-50 text-emerald-800 border border-emerald-200 rounded-xl text-sm font-semibold inline-flex items-center gap-1.5"
              >
                <ArrowDownTrayIcon className="w-4 h-4" /> Membership Certificate
              </button>
            )}
            {!membership && (
              <Link href={`/site/${slug}/nonprofit/membership`} className="px-4 py-2 bg-slate-900 text-white rounded-xl text-sm font-semibold">
                Apply for Membership
              </Link>
            )}
            <button onClick={() => signOut()} className="px-4 py-2 border border-slate-200 rounded-xl text-sm font-semibold text-slate-600">
              Sign Out
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="bg-white p-6 rounded-2xl shadow-sm">
            <div className="w-10 h-10 rounded-full bg-rose-100 text-rose-600 flex items-center justify-center mb-3">
              <HeartIcon className="w-5 h-5" />
            </div>
            <p className="text-2xl font-bold text-slate-900">{currency} {totalDonations.toLocaleString()}</p>
            <p className="text-sm text-slate-500">Confirmed Donations</p>
          </div>

          <div className="bg-white p-6 rounded-2xl shadow-sm">
            <div className="w-10 h-10 rounded-full bg-amber-100 text-amber-600 flex items-center justify-center mb-3">
              <HandThumbUpIcon className="w-5 h-5" />
            </div>
            <p className="text-2xl font-bold text-slate-900">{hoursVolunteered} hrs</p>
            <p className="text-sm text-slate-500">Verified Volunteer Hours</p>
          </div>

          <div className="bg-white p-6 rounded-2xl shadow-sm">
            <div className="w-10 h-10 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mb-3">
              <UserGroupIcon className="w-5 h-5" />
            </div>
            <p className="text-2xl font-bold text-slate-900">{groups.length}</p>
            <p className="text-sm text-slate-500">Community Groups</p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white p-6 rounded-2xl shadow-sm">
            <h2 className="text-lg font-bold text-slate-900 mb-4 flex items-center gap-2">
              <IdentificationIcon className="w-5 h-5 text-emerald-600" /> Donation History & Receipts
            </h2>
            {donations.length === 0 ? (
              <p className="text-sm text-slate-400">No donations recorded yet.</p>
            ) : (
              <div className="space-y-3">
                {donations.map((d: any) => (
                  <div key={d.id} className="p-3 bg-slate-50 rounded-xl flex justify-between items-center text-sm">
                    <div>
                      <p className="font-semibold text-slate-900">{d.campaignName}</p>
                      <p className="text-xs text-slate-500">
                        {new Date(d.donationDate).toLocaleDateString()} • {d.paymentMethod || 'N/A'} {d.receiptNumber ? `• Receipt: ${d.receiptNumber}` : ''}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="font-bold text-slate-900">{d.currency} {d.amount.toLocaleString()}</p>
                      <div className="flex items-center justify-end gap-2">
                        <span className={`text-xs font-semibold ${d.status === 'SUCCESS' ? 'text-emerald-600' : 'text-amber-600'}`}>
                          {d.status}
                        </span>
                        {d.status === 'SUCCESS' && (
                          <button
                            onClick={() => downloadDonationReceiptPdf(d)}
                            className="text-xs text-emerald-700 hover:underline inline-flex items-center gap-0.5 font-semibold"
                          >
                            <ArrowDownTrayIcon className="w-3.5 h-3.5" /> PDF
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white p-6 rounded-2xl shadow-sm">
            <h2 className="text-lg font-bold text-slate-900 mb-4 flex items-center gap-2">
              <UsersIcon className="w-5 h-5 text-emerald-600" /> My Community Groups
            </h2>
            {groups.length === 0 ? (
              <div className="text-sm text-slate-400">
                <p>You haven&apos;t joined any community groups yet.</p>
                <Link href={`/site/${slug}/nonprofit/groups`} className="text-emerald-600 font-semibold hover:underline mt-2 inline-block">
                  Explore Community Groups →
                </Link>
              </div>
            ) : (
              <div className="space-y-3">
                {groups.map((g: any) => (
                  <div key={g.id} className="p-3 bg-slate-50 rounded-xl flex justify-between items-center text-sm">
                    <div>
                      <p className="font-semibold text-slate-900">{g.name}</p>
                      <p className="text-xs text-slate-500">{g.category} {g.region ? `• ${g.region}` : ''}</p>
                    </div>
                    <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-700">{g.status}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}


export default function ProfileWithDownloadsWrapper(props: any) {
  const _params = _useDownloadsParams();
  const _slug = String((_params as any)?.slug || "");
  return (
    <>
      <CommunityDashboard {...props} />
      {_slug && (
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
          <_CustomerDownloadsPanel slug={_slug} />
        </div>
      )}
    </>
  );
}
