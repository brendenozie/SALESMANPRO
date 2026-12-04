// app/admin/[slug]/showings/ShowingsClient.tsx
'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  CalendarDaysIcon,
  PlusCircleIcon,
  MagnifyingGlassIcon,
  PencilSquareIcon,
  TrashIcon,
  EyeIcon,
  CheckCircleIcon,
  ClockIcon,
  XMarkIcon,
  HomeIcon,
  UserIcon,
  BriefcaseIcon,
  SparklesIcon,
  CurrencyDollarIcon,
  DocumentTextIcon,
} from '@heroicons/react/24/outline';

// Import the modal components
import { ShowingFormModal } from './ShowingFormModal';
import { ShowingDetailsModal } from './ShowingDetailsModal';

const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL || "/api";

// --- Type Definitions ---
export type Showing = {
  id: string;
  propertyId: string;
  propertyName: string;
  clientId: string;
  clientName: string;
  clientPhone?: string;
  agentId: string;
  agentName: string;
  dateTime: string;
  status: 'Scheduled' | 'Completed' | 'Canceled';
  notes?: string;
  createdAt: string;
  updatedAt: string;
};

interface ShowingsClientProps {
  companyId: string;
  slug: string;
}

export default function ShowingsClient({ companyId, slug }: ShowingsClientProps) {
  const searchParams = useSearchParams();
  const [showings, setShowings] = useState<Showing[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterStatus, setFilterStatus] = useState('All');
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // State for Modals
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [showingToDelete, setShowingToDelete] = useState<Showing | null>(null);
  const [showCreateEditModal, setShowCreateEditModal] = useState(false);
  const [showingToEdit, setShowingToEdit] = useState<Showing | null>(null);
  const [showDetailsModal, setShowDetailsModal] = useState(false);
  const [showingToView, setShowingToView] = useState<Showing | null>(null);

  const fetchShowings = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await fetch(`${apiBaseUrl}/admin/showings?companyId=${encodeURIComponent(companyId)}`, { credentials: 'include' });
      if (!res.ok) {
        const errorData = await res.json();
        throw new Error(errorData.message || 'Failed to fetch showings.');
      }
      const data = (await res.json()).data;
      setShowings(data.sort((a: Showing, b: Showing) => new Date(b.dateTime).getTime() - new Date(a.dateTime).getTime()));
    } catch (err: any) {
      console.error("Error fetching showings:", err);
      setError(err.message || "Failed to load showings.");
    } finally {
      setIsLoading(false);
    }
  }, [companyId]);

  useEffect(() => {
    fetchShowings();
  }, [fetchShowings]);

  useEffect(() => {
    if (searchParams?.get('new') === '1') {
      const vId = searchParams.get('vehicleId') || '';
      const vName = searchParams.get('vehicleName') || '';
      const cName = searchParams.get('clientName') || '';
      setShowingToEdit({
        id: '',
        propertyId: vId,
        propertyName: vName,
        clientId: '',
        clientName: cName,
        agentId: '',
        agentName: '',
        dateTime: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
        status: 'Scheduled',
        notes: '',
        createdAt: '',
        updatedAt: '',
      });
      setShowCreateEditModal(true);
    }
  }, [searchParams]);

  // --- Showing Actions ---
  const handleCreateNewShowing = () => {
    setShowingToEdit(null);
    setShowCreateEditModal(true);
  };

  const handleEditClick = (showing: Showing) => {
    setShowingToEdit(showing);
    setShowCreateEditModal(true);
  };

  const handleViewDetailsClick = (showing: Showing) => {
    setShowingToView(showing);
    setShowDetailsModal(true);
  };

  const handleDeleteClick = (showing: Showing) => {
    setShowingToDelete(showing);
    setShowDeleteModal(true);
  };

  const confirmDelete = async () => {
    if (!showingToDelete) return;

    setIsLoading(true);
    setError(null);
    try {
      const res = await fetch(`${apiBaseUrl}/admin/showings/${encodeURIComponent(showingToDelete.id)}`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
      });
      if (!res.ok) {
        const errorData = await res.json();
        throw new Error(errorData.message || 'Failed to delete showing.');
      }
      setShowings(prev => prev.filter(s => s.id !== showingToDelete.id));
      setShowDeleteModal(false);
      setShowingToDelete(null);
      await fetchShowings();
    } catch (err: any) {
      setError(err.message || "Failed to delete showing.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleFormSubmit = async (formData: Partial<Showing>) => {
    setIsLoading(true);
    setError(null);
    try {
      let res;
      if (showingToEdit && showingToEdit.id) {
        res = await fetch(`${apiBaseUrl}/admin/showings/${encodeURIComponent(showingToEdit.id)}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify(formData),
        });
      } else {
        res = await fetch(`${apiBaseUrl}/admin/showings`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify(formData),
        });
      }

      if (!res.ok) {
        const errorData = await res.json();
        throw new Error(errorData.message || `Failed to ${showingToEdit ? 'update' : 'create'} showing.`);
      }

      setShowCreateEditModal(false);
      setShowingToEdit(null);
      await fetchShowings();
    } catch (err: any) {
      setError(err.message || `Failed to ${showingToEdit ? 'update' : 'create'} showing.`);
    } finally {
      setIsLoading(false);
    }
  };

  const updateShowingStatus = async (showingId: string, newStatus: Showing['status']) => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await fetch(`${apiBaseUrl}/admin/showings/${encodeURIComponent(showingId)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ status: newStatus }),
      });
      if (!res.ok) {
        const errorData = await res.json();
        throw new Error(errorData.message || `Failed to update showing status.`);
      }
      await fetchShowings();
    } catch (err: any) {
      setError(err.message || `Failed to update showing status.`);
    } finally {
      setIsLoading(false);
    }
  };

  const filteredShowings = useMemo(() => {
    return showings.filter(showing => {
      const matchesSearch = showing.propertyName.toLowerCase().includes(searchTerm.toLowerCase()) ||
        showing.clientName.toLowerCase().includes(searchTerm.toLowerCase()) ||
        showing.agentName.toLowerCase().includes(searchTerm.toLowerCase()) ||
        (showing.notes?.toLowerCase().includes(searchTerm.toLowerCase()) || false);
      const matchesStatus = filterStatus === 'All' || showing.status === filterStatus;
      return matchesSearch && matchesStatus;
    });
  }, [showings, searchTerm, filterStatus]);

  const uniqueStatuses = useMemo(() => {
    const statuses = Array.from(new Set(showings.map(s => s.status)));
    const order: Showing['status'][] = ['Scheduled', 'Completed', 'Canceled'];
    return statuses.sort((a, b) => order.indexOf(a) - order.indexOf(b));
  }, [showings]);

  const getStatusBadgeClass = (status: Showing['status']) => {
    switch (status) {
      case 'Scheduled': return 'bg-blue-100 text-blue-800 ring-blue-600/20 dark:bg-blue-500/15 dark:text-blue-300 dark:ring-blue-500/30';
      case 'Completed': return 'bg-green-100 text-green-800 ring-green-600/20 dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-emerald-500/30';
      case 'Canceled': return 'bg-red-100 text-red-800 ring-red-600/20 dark:bg-rose-500/15 dark:text-rose-300 dark:ring-rose-500/30';
      default: return 'bg-gray-100 text-gray-800 ring-gray-600/20 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700';
    }
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-8 bg-slate-50 dark:bg-slate-950 min-h-screen font-sans text-slate-900 dark:text-slate-100 transition-colors duration-300">
      {/* Header Section */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-6 mb-8">
        <div className="flex flex-col">
          <h1 className="text-3xl sm:text-4xl font-extrabold text-slate-900 dark:text-white tracking-tight leading-tight flex items-center">
            <CalendarDaysIcon className="h-9 w-9 text-indigo-600 dark:text-indigo-400 mr-3" />
            Test Drives &amp; Viewings
          </h1>
          <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400 mt-2 max-w-2xl">
            Schedule, track, and manage all test drives, viewings, and client appointments.
          </p>
        </div>
        <button
          onClick={handleCreateNewShowing}
          className="inline-flex items-center px-6 py-3 border border-transparent text-base font-medium rounded-xl shadow-lg text-white bg-indigo-600 hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-indigo-500 transition-all duration-300 transform hover:scale-105"
        >
          <PlusCircleIcon className="-ml-1 mr-3 h-5 w-5" aria-hidden="true" />
          Schedule New Showing
        </button>
      </div>

      {/* Loading and Error Indicators */}
      {isLoading && (
        <div className="flex flex-col items-center justify-center py-12 bg-white dark:bg-slate-900 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800">
          <svg className="animate-spin h-10 w-10 text-indigo-500 mb-4" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
          </svg>
          <p className="text-lg font-medium text-indigo-600 dark:text-indigo-400">Loading schedule...</p>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">Getting your appointments ready!</p>
        </div>
      )}
      {error && (
        <div className="bg-rose-50 dark:bg-rose-500/10 border border-rose-300 dark:border-rose-500/30 text-rose-800 dark:text-rose-200 px-6 py-4 rounded-2xl relative shadow-sm flex items-center justify-between">
          <div className="flex items-center">
            <XMarkIcon className="h-6 w-6 text-rose-600 dark:text-rose-400 mr-3" />
            <div>
              <strong className="font-bold">Error:</strong>
              <span className="block sm:inline ml-2 text-sm">{error}</span>
            </div>
          </div>
          <button onClick={() => setError(null)} className="text-rose-600 dark:text-rose-400 hover:text-rose-900 focus:outline-none p-2 rounded-full hover:bg-rose-100 dark:hover:bg-rose-500/20 transition-colors duration-200">
            <XMarkIcon className="h-5 w-5" />
          </button>
        </div>
      )}

      {/* Search and Filters Section */}
      {!isLoading && !error && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800 p-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5 mb-6">
            <div className="relative col-span-full md:col-span-2">
              <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                <MagnifyingGlassIcon className="h-5 w-5 text-slate-400" />
              </div>
              <input
                type="text"
                placeholder="Search by vehicle/listing, client, agent, or notes..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="block w-full pl-11 pr-4 py-2.5 border border-slate-200 dark:border-slate-700 rounded-xl leading-6 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 text-sm transition-all duration-200"
              />
            </div>
            <div>
              <label htmlFor="filterStatus" className="block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">Filter by Status</label>
              <select
                id="filterStatus"
                value={filterStatus}
                onChange={(e) => setFilterStatus(e.target.value)}
                className="block w-full py-2.5 px-3 border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white rounded-xl focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 text-sm transition-all duration-200"
              >
                <option value="All">All Statuses</option>
                {uniqueStatuses.map(status => (
                  <option key={status} value={status}>{status}</option>
                ))}
              </select>
            </div>
          </div>

          {/* Showings Table */}
          <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
            {filteredShowings.length === 0 ? (
              <div className="text-center text-slate-500 dark:text-slate-400 py-16 bg-white dark:bg-slate-900">
                <CalendarDaysIcon className="mx-auto h-12 w-12 text-slate-300 dark:text-slate-600 mb-3" />
                <h3 className="mt-2 text-lg font-bold text-slate-900 dark:text-white">No appointments found</h3>
                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                  Adjust your search filters or schedule a new test drive / viewing.
                </p>
              </div>
            ) : (
              <table className="min-w-full divide-y divide-slate-200 dark:divide-slate-800">
                <thead className="bg-slate-50 dark:bg-slate-800/60">
                  <tr>
                    <th scope="col" className="px-6 py-3.5 text-left text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Vehicle / Listing</th>
                    <th scope="col" className="px-6 py-3.5 text-left text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Client</th>
                    <th scope="col" className="px-6 py-3.5 text-left text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Agent</th>
                    <th scope="col" className="px-6 py-3.5 text-left text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Date & Time</th>
                    <th scope="col" className="px-6 py-3.5 text-left text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Status</th>
                    <th scope="col" className="relative px-6 py-3.5"><span className="sr-only">Actions</span></th>
                  </tr>
                </thead>
                <tbody className="bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredShowings.map((showing) => (
                    <tr key={showing.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors duration-200">
                      <td className="px-6 py-4 whitespace-nowrap text-sm font-semibold text-slate-900 dark:text-white">
                        <div className="flex items-center gap-2">
                          <HomeIcon className="h-4 w-4 text-slate-400 flex-shrink-0" />
                          <span className="truncate max-w-[180px]">{showing.propertyName}</span>
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-600 dark:text-slate-300">
                        <div className="flex items-center gap-2">
                          <UserIcon className="h-4 w-4 text-slate-400 flex-shrink-0" /> {showing.clientName}
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-600 dark:text-slate-300">
                        <div className="flex items-center gap-2">
                          <BriefcaseIcon className="h-4 w-4 text-slate-400 flex-shrink-0" /> {showing.agentName || 'Unassigned'}
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-600 dark:text-slate-300">
                        <div className="flex items-center gap-2">
                          <ClockIcon className="h-4 w-4 text-slate-400 flex-shrink-0" />
                          {new Date(showing.dateTime).toLocaleString()}
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <span className={`px-3 py-1 inline-flex text-xs leading-5 font-bold rounded-full ring-1 ring-inset ${getStatusBadgeClass(showing.status)}`}>
                          {showing.status}
                        </span>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                        <div className="flex items-center justify-end space-x-1">
                          <Link
                            href={`/admin/${slug}/offers?new=1&vehicleId=${encodeURIComponent(showing.propertyId || '')}&vehicleName=${encodeURIComponent(showing.propertyName || '')}&clientName=${encodeURIComponent(showing.clientName || '')}`}
                            className="text-emerald-600 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-500/10 p-2 rounded-lg transition-colors"
                            title="Convert to Offer / Deal"
                          >
                            <CurrencyDollarIcon className="h-5 w-5" />
                          </Link>
                          <Link
                            href={`/admin/${slug}/quotations?new=1&vehicleName=${encodeURIComponent(showing.propertyName || '')}&clientName=${encodeURIComponent(showing.clientName || '')}`}
                            className="text-sky-600 dark:text-sky-400 hover:bg-sky-50 dark:hover:bg-sky-500/10 p-2 rounded-lg transition-colors"
                            title="Create Quotation"
                          >
                            <DocumentTextIcon className="h-5 w-5" />
                          </Link>
                          <button
                            onClick={() => handleViewDetailsClick(showing)}
                            className="text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-500/10 p-2 rounded-lg transition-colors"
                            title="View Details"
                          >
                            <EyeIcon className="h-5 w-5" />
                          </button>
                          {showing.status === 'Scheduled' && (
                            <>
                              <button
                                onClick={() => updateShowingStatus(showing.id, 'Completed')}
                                className="text-emerald-600 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-500/10 p-2 rounded-lg transition-colors"
                                title="Mark as Completed"
                              >
                                <CheckCircleIcon className="h-5 w-5" />
                              </button>
                              <button
                                onClick={() => handleEditClick(showing)}
                                className="text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-500/10 p-2 rounded-lg transition-colors"
                                title="Edit Appointment"
                              >
                                <PencilSquareIcon className="h-5 w-5" />
                              </button>
                              <button
                                onClick={() => updateShowingStatus(showing.id, 'Canceled')}
                                className="text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 p-2 rounded-lg transition-colors"
                                title="Cancel Appointment"
                              >
                                <XMarkIcon className="h-5 w-5" />
                              </button>
                            </>
                          )}
                          <button
                            onClick={() => handleDeleteClick(showing)}
                            className="text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-slate-100 dark:hover:bg-slate-800 p-2 rounded-lg transition-colors"
                            title="Delete Appointment"
                          >
                            <TrashIcon className="h-5 w-5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {showDeleteModal && showingToDelete && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl p-6 w-full max-w-md border border-slate-200 dark:border-slate-800">
            <h3 className="text-xl font-bold text-slate-900 dark:text-white mb-3 flex items-center">
              <TrashIcon className="h-6 w-6 text-rose-500 mr-2.5" /> Confirm Deletion
            </h3>
            <p className="text-sm text-slate-600 dark:text-slate-300 mb-6">
              Are you sure you want to delete the appointment for "<span className="font-semibold">{showingToDelete.propertyName}</span>" with "<span className="font-semibold">{showingToDelete.clientName}</span>" on <span className="font-semibold">{new Date(showingToDelete.dateTime).toLocaleDateString()}</span>?
              This action <span className="font-bold text-rose-600 dark:text-rose-400">cannot be undone</span>.
            </p>
            <div className="flex justify-end space-x-3">
              <button
                onClick={() => {
                  setShowDeleteModal(false);
                  setShowingToDelete(null);
                }}
                className="px-4 py-2 text-sm font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 rounded-xl hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
                disabled={isLoading}
              >
                Cancel
              </button>
              <button
                onClick={confirmDelete}
                className="px-4 py-2 text-sm font-semibold text-white bg-rose-600 rounded-xl hover:bg-rose-700 transition-colors flex items-center"
                disabled={isLoading}
              >
                <TrashIcon className="h-4 w-4 mr-1.5" />
                {isLoading ? 'Deleting...' : 'Delete Permanently'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Create/Edit Showing Modal */}
      <ShowingFormModal
        isOpen={showCreateEditModal}
        onClose={() => {
          setShowCreateEditModal(false);
          setShowingToEdit(null);
          setError(null);
        }}
        onSubmit={handleFormSubmit}
        showing={showingToEdit ?? undefined}
        isLoading={isLoading}
        error={error}
        adminSlug={companyId}
      />

      {/* View Showing Details Modal */}
      <ShowingDetailsModal
        isOpen={showDetailsModal}
        onClose={() => {
          setShowDetailsModal(false);
          setShowingToView(null);
        }}
        showing={showingToView}
      />
    </div>
  );
}