import React from 'react';
import { notFound } from 'next/navigation';
import { getAuthSession } from "@/lib/auth";
import { findCompanyCached } from "@/lib/company-fetcher";
import { requireAdminPage } from "@/lib/rbac/adminPageGuard";
import PropertiesSettingsClient from './PropertiesSettingsClient';

interface PageProps {
  params: Promise<{ slug: string }>;
}

export default async function PropertiesSettingsPage({ params }: PageProps) {
  const { slug } = await params;
  if (!slug) notFound();

  const session = await getAuthSession();
  const identifier = slug || session?.user?.id || '';
  const company = await findCompanyCached(identifier, "page");

  if (!company) {
    return <div className="p-8 text-center text-slate-500">Company not found</div>;
  }
  await requireAdminPage(company, "properties-settings");

      const stored = ((company as any).serviceBookingPolicies?.propertySettings || { }) as Record<string, any>;
      const initialSettings = {
        checkInTime: stored.checkInTime || "15:00",
      checkOutTime: stored.checkOutTime || "11:00",
      cleaningFeePercent: stored.cleaningFeePercent ?? 15,
      holdTimeoutMinutes: stored.holdTimeoutMinutes ?? 30,
      currency: company.currency || stored.currency || "KES",
      depositRule: stored.depositRule || "1month",
      enforceZeroDoubleBooking: stored.enforceZeroDoubleBooking ?? true,
      autoNotifyAgent: stored.autoNotifyAgent ?? true,
  };

  return <PropertiesSettingsClient companyId={company.id} initialSettings={initialSettings} />;
}
