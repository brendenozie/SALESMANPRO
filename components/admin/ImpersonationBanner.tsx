'use client';

import React, { useState, useEffect } from 'react';
import { ArrowRightOnRectangleIcon, ShieldExclamationIcon } from '@heroicons/react/24/outline';

export default function ImpersonationBanner() {
  const [impersonation, setImpersonation] = useState<{
    impersonatedName: string;
    impersonatedSlug: string;
    superAdminEmail: string;
  } | null>(null);

  useEffect(() => {
    // Read cookie directly on client
    const cookies = document.cookie.split(';');
    const match = cookies.find((c) => c.trim().startsWith('salesmanpro_impersonation='));
    if (match) {
      try {
        const value = decodeURIComponent(match.split('=')[1]);
        const parsed = JSON.parse(value);
        setImpersonation(parsed);
      } catch (e) {
        setImpersonation(null);
      }
    }
  }, []);

  if (!impersonation) return null;

  const handleExit = async () => {
    try {
      await fetch('/api/admin/impersonate/exit', { method: 'POST' });
      window.location.href = '/admin/ghuba/companies-full-site';
    } catch {
      window.location.href = '/admin/ghuba/companies-full-site';
    }
  };

  return (
    <div className="bg-gradient-to-r from-amber-600 via-orange-600 to-rose-600 text-white px-4 py-2.5 text-xs font-bold sticky top-0 z-[9999] shadow-lg flex items-center justify-between">
      <div className="flex items-center gap-2">
        <ShieldExclamationIcon className="w-4 h-4 animate-pulse text-amber-200" />
        <span>
          <strong>SUPER ADMIN IMPERSONATION ACTIVE:</strong> Viewing workspace as{' '}
          <span className="underline decoration-white/50">{impersonation.impersonatedName}</span> ({impersonation.impersonatedSlug}).
        </span>
      </div>

      <button
        onClick={handleExit}
        className="px-3 py-1 bg-black/40 hover:bg-black/60 rounded-lg text-white font-black text-[11px] uppercase tracking-wider flex items-center gap-1.5 transition border border-white/20"
      >
        <ArrowRightOnRectangleIcon className="w-3.5 h-3.5" />
        Exit Impersonation
      </button>
    </div>
  );
}

