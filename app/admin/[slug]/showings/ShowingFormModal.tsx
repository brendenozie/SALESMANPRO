'use client';

import React, { useState, useEffect } from 'react';
import {
  XMarkIcon,
  CalendarDaysIcon,
  HomeIcon,
  UserIcon,
  BriefcaseIcon,
  ClipboardDocumentListIcon,
  InformationCircleIcon,
  ClockIcon,
} from '@heroicons/react/24/outline';
import { Showing } from './ShowingsClient';
// import { Showing } from '@/app/admin/[adminSlug]/showings/page'; // Adjust path as needed

type ShowingFormModalProps = {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (data: Partial<Showing>) => Promise<void>;
  showing?: Showing; // Optional: if provided, it's edit mode
  isLoading: boolean;
  error: string | null;
  adminSlug: string; // To potentially fetch company-specific data if needed
};

export const ShowingFormModal: React.FC<ShowingFormModalProps> = ({
  isOpen,
  onClose,
  onSubmit,
  showing,
  isLoading,
  error,
  adminSlug,
}) => {
  const isEditMode = Boolean(showing && showing.id);
  const modalTitle = isEditMode ? 'Edit Property Showing' : 'Schedule New Showing';
  const submitButtonText = isEditMode ? 'Save Changes' : 'Create Showing';

  const [propertyId, setPropertyId] = useState(showing?.propertyId || '');
  const [propertyName, setPropertyName] = useState(showing?.propertyName || '');
  const [clientId, setClientId] = useState(showing?.clientId || '');
  const [clientName, setClientName] = useState(showing?.clientName || '');
  const [clientPhone, setClientPhone] = useState(showing?.clientPhone || '');
  const [agentId, setAgentId] = useState(showing?.agentId || '');
  const [agentName, setAgentName] = useState(showing?.agentName || '');
  const [dateTime, setDateTime] = useState(
    showing?.dateTime
      ? new Date(showing.dateTime).toISOString().slice(0, 16) // Format for datetime-local input
      : ''
  );
  const [status, setStatus] = useState<Showing['status']>(showing?.status || 'Scheduled');
  const [notes, setNotes] = useState(showing?.notes || '');
  const [validationError, setValidationError] = useState<string | null>(null);
  const [listings, setListings] = useState<{ id: string; name: string }[]>([]);
  const [agents, setAgents] = useState<{ id: string; name: string }[]>([]);

  useEffect(() => {
    if (!isOpen || !adminSlug) return;
    fetch(`/api/admin/my-market-place?companyId=${encodeURIComponent(adminSlug)}&limit=50`, { credentials: 'include' })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        const items = j?.data?.results || [];
        if (Array.isArray(items)) setListings(items.map((x: any) => ({ id: x.id, name: x.name })));
      })
      .catch(() => {});
    fetch(`/api/admin/sales-agents?companyId=${encodeURIComponent(adminSlug)}`, { credentials: 'include' })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        const items = j?.data?.results || j?.data || [];
        if (Array.isArray(items)) setAgents(items.map((x: any) => ({ id: x.id, name: x.name || x.user?.name || 'Agent' })));
      })
      .catch(() => {});
  }, [isOpen, adminSlug]);

  // Reset form fields when modal opens or 'showing' prop changes
  useEffect(() => {
    if (isOpen) {
      setPropertyId(showing?.propertyId || '');
      setPropertyName(showing?.propertyName || '');
      setClientId(showing?.clientId || '');
      setClientName(showing?.clientName || '');
      setClientPhone(showing?.clientPhone || '');
      setAgentId(showing?.agentId || '');
      setAgentName(showing?.agentName || '');
      setDateTime(
        showing?.dateTime
          ? new Date(showing.dateTime).toISOString().slice(0, 16)
          : ''
      );
      setStatus(showing?.status || 'Scheduled');
      setNotes(showing?.notes || '');
    }
  }, [isOpen, showing]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setValidationError(null);

    if (!propertyId || !propertyName || !clientName || !dateTime) {
      setValidationError('Please fill in all required fields: Listing/Vehicle, Client Name, and Date/Time.');
      return;
    }

    const showingData: Partial<Showing> = {
      propertyId,
      propertyName,
      clientId,
      clientName,
      ...(clientPhone.trim() ? { clientPhone: clientPhone.trim() } : {}),
      agentId,
      agentName,
      dateTime: new Date(dateTime).toISOString(), // Ensure ISO string for backend
      status,
      notes,
      // For create mode, add companyId
      ...(isEditMode ? {} : { companyId: adminSlug }),
    };

    await onSubmit(showingData);
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
      <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl p-6 sm:p-8 w-full max-w-2xl max-h-[90vh] overflow-y-auto border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100">
        <div className="flex justify-between items-center mb-6">
          <h2 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white flex items-center">
            <CalendarDaysIcon className="h-6 w-6 text-indigo-600 dark:text-indigo-400 mr-2.5" />
            {isEditMode ? 'Edit Appointment' : 'Schedule Test Drive / Viewing'}
          </h2>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-2 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            aria-label="Close modal"
          >
            <XMarkIcon className="h-6 w-6" />
          </button>
        </div>

        {(error || validationError) && (
          <div className="bg-rose-50 dark:bg-rose-500/10 border border-rose-300 dark:border-rose-500/30 text-rose-700 dark:text-rose-200 px-4 py-3 rounded-xl mb-4 text-sm" role="alert">
            <strong className="font-bold">Error:</strong> {validationError || error}
          </div>
        )}

        {listings.length > 0 && (
          <div className="mb-4">
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
              Quick-Select Vehicle / Listing
            </label>
            <select
              value={propertyId}
              onChange={(e) => {
                const chosen = listings.find((l) => l.id === e.target.value);
                if (chosen) {
                  setPropertyId(chosen.id);
                  setPropertyName(chosen.name);
                }
              }}
              className="block w-full border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white rounded-xl py-2 px-3 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            >
              <option value="">— Select from your listings —</option>
              {listings.map((l) => (
                <option key={l.id} value={l.id}>{l.name}</option>
              ))}
            </select>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-5">
          {/* Property Details */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label htmlFor="propertyId" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                <HomeIcon className="inline-block h-4 w-4 mr-1 text-slate-500 dark:text-slate-400" /> Listing / Vehicle ID <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                id="propertyId"
                value={propertyId}
                onChange={(e) => setPropertyId(e.target.value)}
                className="mt-1 block w-full border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white rounded-xl py-2 px-3 focus:outline-none focus:ring-2 focus:ring-indigo-500 sm:text-sm"
                required
              />
            </div>
            <div>
              <label htmlFor="propertyName" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                <HomeIcon className="inline-block h-4 w-4 mr-1 text-slate-500 dark:text-slate-400" /> Vehicle / Listing Name <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                id="propertyName"
                value={propertyName}
                onChange={(e) => setPropertyName(e.target.value)}
                className="mt-1 block w-full border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white rounded-xl py-2 px-3 focus:outline-none focus:ring-2 focus:ring-indigo-500 sm:text-sm"
                required
              />
            </div>
          </div>

          {/* Client Details */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label htmlFor="clientId" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                <UserIcon className="inline-block h-4 w-4 mr-1 text-slate-500 dark:text-slate-400" /> Client ID
              </label>
              <input
                type="text"
                id="clientId"
                value={clientId}
                onChange={(e) => setClientId(e.target.value)}
                placeholder="Optional or ObjectId"
                className="mt-1 block w-full border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white rounded-xl py-2 px-3 focus:outline-none focus:ring-2 focus:ring-indigo-500 sm:text-sm"
              />
            </div>
            <div>
              <label htmlFor="clientName" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                <UserIcon className="inline-block h-4 w-4 mr-1 text-slate-500 dark:text-slate-400" /> Client Name <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                id="clientName"
                value={clientName}
                onChange={(e) => setClientName(e.target.value)}
                className="mt-1 block w-full border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white rounded-xl py-2 px-3 focus:outline-none focus:ring-2 focus:ring-indigo-500 sm:text-sm"
                required
              />
            </div>
          </div>

          <div>
            <label htmlFor="clientPhone" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
              Client WhatsApp / Phone (Optional — sends test-drive confirmation)
            </label>
            <input
              type="tel"
              id="clientPhone"
              value={clientPhone}
              onChange={(e) => setClientPhone(e.target.value)}
              placeholder="e.g. +254712345678"
              className="mt-1 block w-full border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white rounded-xl py-2 px-3 focus:outline-none focus:ring-2 focus:ring-indigo-500 sm:text-sm"
            />
          </div>

          {/* Agent Details */}
          {agents.length > 0 && (
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
                Quick-Select Sales Agent
              </label>
              <select
                value={agentId}
                onChange={(e) => {
                  const chosen = agents.find((a) => a.id === e.target.value);
                  if (chosen) {
                    setAgentId(chosen.id);
                    setAgentName(chosen.name);
                  }
                }}
                className="block w-full border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white rounded-xl py-2 px-3 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                <option value="">— Select agent (optional) —</option>
                {agents.map((a) => (
                  <option key={a.id} value={a.id}>{a.name}</option>
                ))}
              </select>
            </div>
          )}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label htmlFor="agentId" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                <BriefcaseIcon className="inline-block h-4 w-4 mr-1 text-slate-500 dark:text-slate-400" /> Agent ID
              </label>
              <input
                type="text"
                id="agentId"
                value={agentId}
                onChange={(e) => setAgentId(e.target.value)}
                className="mt-1 block w-full border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white rounded-xl py-2 px-3 focus:outline-none focus:ring-2 focus:ring-indigo-500 sm:text-sm"
              />
            </div>
            <div>
              <label htmlFor="agentName" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                <BriefcaseIcon className="inline-block h-4 w-4 mr-1 text-slate-500 dark:text-slate-400" /> Agent Name
              </label>
              <input
                type="text"
                id="agentName"
                value={agentName}
                onChange={(e) => setAgentName(e.target.value)}
                className="mt-1 block w-full border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white rounded-xl py-2 px-3 focus:outline-none focus:ring-2 focus:ring-indigo-500 sm:text-sm"
              />
            </div>
          </div>

          {/* Date, Time & Status */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label htmlFor="dateTime" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                <ClockIcon className="inline-block h-4 w-4 mr-1 text-slate-500 dark:text-slate-400" /> Date & Time <span className="text-rose-500">*</span>
              </label>
              <input
                type="datetime-local"
                id="dateTime"
                value={dateTime}
                onChange={(e) => setDateTime(e.target.value)}
                className="mt-1 block w-full border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white rounded-xl py-2 px-3 focus:outline-none focus:ring-2 focus:ring-indigo-500 sm:text-sm"
                required
              />
            </div>
            <div>
              <label htmlFor="status" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                <InformationCircleIcon className="inline-block h-4 w-4 mr-1 text-slate-500 dark:text-slate-400" /> Status
              </label>
              <select
                id="status"
                value={status}
                onChange={(e) => setStatus(e.target.value as Showing['status'])}
                className="mt-1 block w-full border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white rounded-xl py-2 px-3 focus:outline-none focus:ring-2 focus:ring-indigo-500 sm:text-sm"
              >
                <option value="Scheduled">Scheduled</option>
                <option value="Completed">Completed</option>
                <option value="Canceled">Canceled</option>
              </select>
            </div>
          </div>

          {/* Notes */}
          <div>
            <label htmlFor="notes" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
              <ClipboardDocumentListIcon className="inline-block h-4 w-4 mr-1 text-slate-500 dark:text-slate-400" /> Notes
            </label>
            <textarea
              id="notes"
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="mt-1 block w-full border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white rounded-xl py-2 px-3 focus:outline-none focus:ring-2 focus:ring-indigo-500 sm:text-sm"
            ></textarea>
          </div>

          {/* Submit Button */}
          <div className="flex justify-end pt-4">
            <button
              type="submit"
              className="inline-flex items-center px-6 py-3 border border-transparent text-base font-medium rounded-md shadow-sm text-white bg-indigo-600 hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              disabled={isLoading}
            >
              {isLoading ? (
                <svg className="animate-spin -ml-1 mr-3 h-5 w-5 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                </svg>
              ) : (
                <CalendarDaysIcon className="-ml-1 mr-3 h-5 w-5" aria-hidden="true" />
              )}
              {submitButtonText}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};