// app/admin/[slug]/showings/ShowingDetailsModal.tsx
'use client';

import React from 'react';
import {
  XMarkIcon,
  HomeIcon,
  UserIcon,
  BriefcaseIcon,
  CalendarDaysIcon,
  ClockIcon,
  ClipboardDocumentListIcon,
  SparklesIcon,
} from '@heroicons/react/24/outline';

import { Showing, SHOWING_LABELS, type ShowingWords } from './ShowingsClientPage';
import LeadHistory from '@/components/admin/property/LeadHistory';


type ShowingDetailsModalProps = {
  isOpen: boolean;
  onClose: () => void;
  showing: Showing | null; // The showing to display
  words: ShowingWords;
  onNote: (id: string, note: string) => Promise<boolean>;
};

export const ShowingDetailsModal: React.FC<ShowingDetailsModalProps> = ({ isOpen, onClose, showing, words, onNote }) => {
  const [note, setNote] = React.useState('');
  if (!isOpen || !showing) return null;

  // Helper to get status badge class
  const getStatusBadgeClass = (status: Showing['status']) => {
    switch (status) {
      case 'Scheduled': return 'bg-blue-100 text-blue-800 ring-blue-600/20';
      case 'Completed': return 'bg-green-100 text-green-800 ring-green-600/20';
      case 'Canceled': return 'bg-red-100 text-red-800 ring-red-600/20';
      default: return 'bg-gray-100 dark:bg-slate-800 text-gray-800 dark:text-slate-100 ring-gray-600/20';
    }
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-60 flex items-center justify-center z-50 p-4 animate-fade-in">
      <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl p-8 w-full max-w-lg max-h-[90vh] overflow-y-auto transform transition-all duration-300 scale-100 opacity-100 border border-gray-200 dark:border-slate-800">
        <div className="flex justify-between items-center mb-6">
          <h2 className="text-2xl font-bold text-gray-900 dark:text-white flex items-center">
            <CalendarDaysIcon className="h-7 w-7 text-green-600 mr-3" />
            {words.visit}
          </h2>
          <button
            onClick={onClose}
            className="text-gray-500 dark:text-slate-400 hover:text-gray-700 p-2 rounded-full hover:bg-gray-100 transition-colors"
            aria-label="Close modal"
          >
            <XMarkIcon className="h-6 w-6" />
          </button>
        </div>

        <div className="space-y-4 text-gray-700 dark:text-slate-300">
          {/* Status Badge */}
          <div className="mb-4">
            <span className={`px-3.5 py-1.5 inline-flex text-sm leading-5 font-bold rounded-full shadow-sm ring-1 ring-inset ${getStatusBadgeClass(showing.status)}`}>
              {SHOWING_LABELS[showing.status]}
            </span>
          </div>

          {/* Property */}
          <div className="flex items-center">
            <HomeIcon className="h-5 w-5 text-gray-500 dark:text-slate-400 mr-3" />
            <p><strong className="font-semibold">{words.listing}:</strong> {showing.propertyName}</p>
          </div>

          {/* Client */}
          <div className="flex items-center">
            <UserIcon className="h-5 w-5 text-gray-500 dark:text-slate-400 mr-3" />
            <p><strong className="font-semibold">Client:</strong> {showing.clientName}{showing.clientEmail ? `, ${showing.clientEmail}` : ""}{showing.clientPhone ? `, ${showing.clientPhone}` : ""}</p>
          </div>

          {/* Agent */}
          <div className="flex items-center">
            <BriefcaseIcon className="h-5 w-5 text-gray-500 dark:text-slate-400 mr-3" />
            <p><strong className="font-semibold">Agent:</strong> {showing.agentName || "Unassigned"}</p>
          </div>

          {/* Date & Time */}
          <div className="flex items-center">
            <ClockIcon className="h-5 w-5 text-gray-500 dark:text-slate-400 mr-3" />
            <p><strong className="font-semibold">Date & Time:</strong> {new Date(showing.dateTime).toLocaleString()}</p>
          </div>

          {/* Notes */}
          <div>
            <div className="flex items-start">
              <ClipboardDocumentListIcon className="h-5 w-5 text-gray-500 dark:text-slate-400 mr-3 flex-shrink-0 mt-1" />
              <p><strong className="font-semibold">Notes:</strong> {showing.notes || 'No notes provided.'}</p>
            </div>
          </div>

          <div>
            <form onSubmit={async (e) => { e.preventDefault(); if (note.trim() && (await onNote(showing.id, note.trim()))) setNote(''); }} className="mb-4 flex gap-2">
              <input value={note} onChange={(e) => setNote(e.target.value)} aria-label="Add a note" placeholder="How did it go? Only your team sees this" className="flex-1 rounded-xl border border-gray-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm" />
              <button type="submit" disabled={!note.trim()} className="rounded-xl bg-indigo-600 px-4 text-sm font-semibold text-white disabled:opacity-50">Add</button>
            </form>
            <h4 className="mb-2 font-semibold">History</h4>
            <LeadHistory activity={showing.activity} />
          </div>

          {/* Timestamps */}
          <div className="text-xs text-gray-500 dark:text-slate-400 pt-4 border-t border-gray-100 dark:border-slate-800 mt-4">
            <p><strong>Created At:</strong> {new Date(showing.createdAt).toLocaleString()}</p>
            <p><strong>Last Updated:</strong> {new Date(showing.updatedAt).toLocaleString()}</p>
          </div>

        
          {/* Action Button (Optional, e.g., link to edit) */}
          <div className="flex justify-end pt-4">
            {/* You could add an edit button here that opens the edit modal */}
            {/* <button className="inline-flex items-center px-4 py-2 text-sm font-medium text-white bg-indigo-600 rounded-md hover:bg-indigo-700">
                <PencilSquareIcon className="-ml-1 mr-2 h-4 w-4" /> Edit Showing
            </button> */}
          </div>
        </div>
      </div>
    </div>
  );
};