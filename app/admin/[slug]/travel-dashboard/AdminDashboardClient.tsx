"use client";

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  QuestionMarkCircleIcon,
  UsersIcon,
  CalendarDaysIcon,
  GlobeAltIcon,
  CurrencyDollarIcon,
  BriefcaseIcon,
} from '@heroicons/react/24/solid';
import { motion } from 'framer-motion';

interface AdminDashboardClientProps {
  slug: string;
  companyId: string;
}

export default function AdminDashboardClient({ slug }: AdminDashboardClientProps) {
  const adminSlug = slug;
  const [loading, setLoading] = useState(true);
  const [statsData, setStatsData] = useState({
    currency: 'KES',
    totalDestinations: 0,
    totalBookings: 0,
    monthlyRevenue: 0,
    grossBookingValue: 0,
    amountCollected: 0,
    outstandingBalance: 0,
    totalRefunds: 0,
    activeTourGuides: 0,
    upcomingTours: 0,
  });

  useEffect(() => {
    if (!slug) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`/api/admin/dashboard/travel/${slug}`, {
          credentials: 'include',
        });
        const json = await res.json();
        if (!cancelled && json?.success && json?.data?.stats) {
          setStatsData(json.data.stats);
        }
      } catch (err) {
        console.error('Failed to load travel dashboard stats:', err);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [slug]);

  const currency = statsData.currency || 'KES';
  const stats = [
    {
      id: 1,
      name: 'Total Bookings',
      value: loading ? '...' : statsData.totalBookings.toLocaleString(),
      icon: CalendarDaysIcon,
      color: 'text-blue-500',
    },
    {
      id: 2,
      name: 'Amount Collected',
      value: loading ? '...' : `${currency} ${Number(statsData.amountCollected || 0).toLocaleString()}`,
      icon: CurrencyDollarIcon,
      color: 'text-green-500',
    },
    {
      id: 3,
      name: 'Outstanding Balance',
      value: loading ? '...' : `${currency} ${Number(statsData.outstandingBalance || 0).toLocaleString()}`,
      icon: CurrencyDollarIcon,
      color: 'text-amber-500',
    },
    {
      id: 4,
      name: 'Upcoming Tours',
      value: loading ? '...' : statsData.upcomingTours.toLocaleString(),
      icon: BriefcaseIcon,
      color: 'text-purple-500',
    },
  ];

  const quickLinks = [
    { label: 'Manage Bookings', href: `/admin/${adminSlug}/travel-bookings`, icon: CalendarDaysIcon },
    { label: 'Tour Packages', href: `/admin/${adminSlug}/travel-packages`, icon: BriefcaseIcon },
    { label: 'Destinations', href: `/admin/${adminSlug}/travel-destinations`, icon: GlobeAltIcon },
    { label: 'View Inquiries', href: `/admin/${adminSlug}/inquiries`, icon: QuestionMarkCircleIcon },
    { label: 'Travel Users', href: `/admin/${adminSlug}/travel-users`, icon: UsersIcon },
  ];

  return (
    <div className="min-h-screen bg-gray-100 p-8">
      <motion.h1
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
        className="text-3xl font-extrabold text-gray-900 mb-8"
      >
        Travel &amp; Tourism Dashboard
      </motion.h1>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-10">
        {stats.map((stat) => (
          <motion.div
            key={stat.id}
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.3, delay: stat.id * 0.05 }}
            className="bg-white rounded-xl shadow-md p-6 flex items-center space-x-4"
          >
            <div className="p-3 rounded-full bg-slate-100">
              <stat.icon className={`h-7 w-7 ${stat.color}`} />
            </div>
            <div>
              <p className="text-gray-500 text-sm font-medium">{stat.name}</p>
              <p className="text-2xl font-bold text-gray-900">{stat.value}</p>
            </div>
          </motion.div>
        ))}
      </div>

      <div className="bg-white rounded-xl shadow-md p-6">
        <h2 className="text-lg font-bold text-gray-900 mb-4">Quick Operations</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          {quickLinks.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="flex items-center gap-3 p-4 rounded-xl border border-slate-200 hover:border-indigo-500 hover:bg-indigo-50/40 transition-colors"
            >
              <link.icon className="h-5 w-5 text-indigo-600 shrink-0" />
              <span className="font-semibold text-sm text-slate-800">{link.label}</span>
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}
