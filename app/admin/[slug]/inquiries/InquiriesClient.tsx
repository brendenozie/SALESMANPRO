'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  ChatBubbleLeftRightIcon,
  MagnifyingGlassIcon,
  CheckCircleIcon,
  ArchiveBoxIcon,
  UserCircleIcon,
  BuildingOfficeIcon,
  CalendarDaysIcon,
  XMarkIcon,
  EyeIcon,
  SparklesIcon,
  TruckIcon,
  DocumentTextIcon,
  CurrencyDollarIcon,
} from '@heroicons/react/24/outline';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import toast from 'react-hot-toast';

const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL || "/api";

// --- Type Definitions ---
export type Inquiry = {
  id: string;
  clientName: string;
  clientEmail: string;
  clientPhone?: string;
  message: string;
  propertyId?: string;
  propertyName?: string;
  status: 'New' | 'Read' | 'Responded' | 'Archived';
  receivedAt: string; // ISO string
  assignedToAgentId?: string;
  assignedToAgentName?: string;
};

interface InquiriesClientProps {
  companyId: string;
  verticalKey?: string;
}

export default function InquiriesClient({ companyId, verticalKey }: InquiriesClientProps) {
  const isPublicSpeaking = verticalKey === "public-speaking";
  const params = useParams();
  const adminSlug = String(params?.slug || companyId);
  const [inquiries, setInquiries] = useState<Inquiry[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterStatus, setFilterStatus] = useState('All');
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Conversion state
  const [convertingInquiry, setConvertingInquiry] = useState<Inquiry | null>(null);
  const [converting, setConverting] = useState(false);
  const [deliveryForm, setDeliveryForm] = useState({
    pickupAddress: '',
    deliveryAddress: '',
    packageDescription: '',
    weightKg: '5',
    serviceType: 'STANDARD',
  });

  const handleConvertToDelivery = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!convertingInquiry) return;
    setConverting(true);
    try {
      const res = await fetch('/api/admin/deliveries', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          companyId,
          customerName: convertingInquiry.clientName,
          customerEmail: convertingInquiry.clientEmail,
          customerContact: convertingInquiry.clientPhone,
          pickupAddress: deliveryForm.pickupAddress,
          deliveryAddress: deliveryForm.deliveryAddress,
          packageDescription: deliveryForm.packageDescription,
          weightKg: Number(deliveryForm.weightKg) || 1,
          serviceType: deliveryForm.serviceType,
          notes: `Converted from Inquiry #${convertingInquiry.id}: ${convertingInquiry.message}`,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Failed to create delivery');

      await updateInquiryStatus(convertingInquiry.id, 'Responded');
      toast.success(`Delivery created! Tracking: ${data.data?.trackingNumber}`);
      setConvertingInquiry(null);
    } catch (err: any) {
      toast.error(err.message || 'Conversion failed');
    } finally {
      setConverting(false);
    }
  };

  const fetchInquiries = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await fetch(`${apiBaseUrl}/admin/inquiries?companyId=${encodeURIComponent(companyId)}`, {
        credentials: 'include',
      });
      if (!res.ok) {
        const errorData = await res.json();
        throw new Error(errorData.message || 'Failed to fetch inquiries.');
      }
      const responseData = await res.json();
      const data: Inquiry[] = responseData.data?.results || responseData.data;
      setInquiries(data.sort((a, b) => new Date(b.receivedAt).getTime() - new Date(a.receivedAt).getTime()));
    } catch (err: any) {
      setError(err.message || 'Failed to load inquiries.');
    } finally {
      setIsLoading(false);
    }
  }, [companyId]);

  useEffect(() => {
    fetchInquiries();
  }, [fetchInquiries]);

  const updateInquiryStatus = useCallback(
    async (id: string, newStatus: Inquiry['status']) => {
      setIsLoading(true);
      setError(null);
      try {
        const res = await fetch(`${apiBaseUrl}/admin/inquiries/${encodeURIComponent(id)}/status`, {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ status: newStatus }),
        });
        if (!res.ok) {
          const errorData = await res.json();
          throw new Error(errorData.message || 'Failed to update inquiry status.');
        }

        // Optimistically update UI
        setInquiries((prev) =>
          prev.map((inq) => (inq.id === id ? { ...inq, status: newStatus } : inq))
        );
        fetchInquiries();
      } catch (err: any) {
        setError(err.message || 'Failed to update status.');
      } finally {
        setIsLoading(false);
      }
    },
    [fetchInquiries]
  );

  const filteredInquiries = useMemo(() => {
    return inquiries.filter((inq) => {
      const matchesSearch =
        inq.clientName.toLowerCase().includes(searchTerm.toLowerCase()) ||
        inq.clientEmail.toLowerCase().includes(searchTerm.toLowerCase()) ||
        (inq.clientPhone?.toLowerCase().includes(searchTerm.toLowerCase()) || false) ||
        inq.message.toLowerCase().includes(searchTerm.toLowerCase()) ||
        (inq.propertyName?.toLowerCase().includes(searchTerm.toLowerCase()) || false) ||
        (inq.assignedToAgentName?.toLowerCase().includes(searchTerm.toLowerCase()) || false);
      const matchesStatus = filterStatus === 'All' || inq.status === filterStatus;
      return matchesSearch && matchesStatus;
    });
  }, [inquiries, searchTerm, filterStatus]);

  const uniqueStatuses = useMemo(() => {
    const statuses = Array.from(new Set(inquiries.map((i) => i.status)));
    const order: Inquiry['status'][] = ['New', 'Read', 'Responded', 'Archived'];
    return statuses.sort((a, b) => order.indexOf(a) - order.indexOf(b));
  }, [inquiries]);

  const getStatusBadgeClass = (status: Inquiry['status']) => {
    switch (status) {
      case 'New':
        return 'bg-indigo-100 text-indigo-800 ring-indigo-600/20 dark:bg-indigo-500/15 dark:text-indigo-300 dark:ring-indigo-500/30';
      case 'Read':
        return 'bg-blue-100 text-blue-800 ring-blue-600/20 dark:bg-blue-500/15 dark:text-blue-300 dark:ring-blue-500/30';
      case 'Responded':
        return 'bg-green-100 text-green-800 ring-green-600/20 dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-emerald-500/30';
      case 'Archived':
        return 'bg-gray-100 text-gray-800 ring-gray-600/20 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700';
      default:
        return 'bg-gray-100 text-gray-800 ring-gray-600/20 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700';
    }
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-8 bg-slate-50 dark:bg-slate-950 min-h-screen font-sans text-slate-900 dark:text-slate-100 transition-colors duration-300">
      {/* Header Section */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-6 mb-8">
        <div className="flex flex-col">
          <h1 className="text-3xl sm:text-4xl font-extrabold text-slate-900 dark:text-white tracking-tight leading-tight flex items-center">
            <ChatBubbleLeftRightIcon className="h-9 w-9 text-purple-600 dark:text-purple-400 mr-3" />
            Client Inquiries
          </h1>
          <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400 mt-2 max-w-2xl">
            Manage and respond to all incoming client questions and vehicle/listing leads.
          </p>
        </div>
      </div>

      {/* Loading and Error Indicators */}
      {isLoading && (
        <div className="flex flex-col items-center justify-center py-12 bg-white dark:bg-slate-900 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800">
          <svg className="animate-spin h-10 w-10 text-purple-500 mb-4" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
          </svg>
          <p className="text-lg font-medium text-purple-600 dark:text-purple-400">Loading client inquiries...</p>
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
          <button onClick={() => setError(null)} className="text-rose-600 dark:text-rose-400 hover:text-rose-900 focus:outline-none p-2 rounded-full hover:bg-rose-100 dark:hover:bg-rose-500/20">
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
                placeholder="Search by client name, email, listing, or message..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="block w-full pl-11 pr-4 py-2.5 border border-slate-200 dark:border-slate-700 rounded-xl leading-6 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-purple-500 text-sm transition-all duration-200"
              />
            </div>
            <div>
              <label htmlFor="filterStatus" className="block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">Filter by Status</label>
              <select
                id="filterStatus"
                value={filterStatus}
                onChange={(e) => setFilterStatus(e.target.value)}
                className="block w-full py-2.5 px-3 border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white rounded-xl focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-purple-500 text-sm transition-all duration-200"
              >
                <option value="All">All Statuses</option>
                {uniqueStatuses.map((status) => (
                  <option key={status} value={status}>{status}</option>
                ))}
              </select>
            </div>
          </div>

          {/* Inquiries List/Table */}
          <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
            {filteredInquiries.length === 0 ? (
              <div className="text-center text-slate-500 dark:text-slate-400 py-16 bg-white dark:bg-slate-900">
                <ChatBubbleLeftRightIcon className="mx-auto h-12 w-12 text-slate-300 dark:text-slate-600 mb-3" />
                <h3 className="mt-2 text-lg font-bold text-slate-900 dark:text-white">No inquiries found</h3>
                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                  Adjust your search filters or check back later for new client messages.
                </p>
              </div>
            ) : (
              <table className="min-w-full divide-y divide-slate-200 dark:divide-slate-800">
                <thead className="bg-slate-50 dark:bg-slate-800/60">
                  <tr>
                    <th scope="col" className="px-6 py-3.5 text-left text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                      Client
                    </th>
                    <th scope="col" className="px-6 py-3.5 text-left text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                      Message Summary
                    </th>
                    <th scope="col" className="px-6 py-3.5 text-left text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                      Interested Item
                    </th>
                    <th scope="col" className="px-6 py-3.5 text-left text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                      Status
                    </th>
                    <th scope="col" className="px-6 py-3.5 text-left text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                      Received
                    </th>
                    <th scope="col" className="relative px-6 py-3.5">
                      <span className="sr-only">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody className="bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredInquiries.map((inquiry) => (
                    <tr key={inquiry.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors duration-200">
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="flex items-center">
                          <UserCircleIcon className="h-9 w-9 text-slate-400 mr-3 flex-shrink-0" />
                          <div>
                            <div className="text-sm font-semibold text-slate-900 dark:text-white">{inquiry.clientName}</div>
                            <div className="text-xs text-slate-500 dark:text-slate-400">{inquiry.clientEmail}</div>
                            {inquiry.clientPhone && (
                              <div className="text-xs text-slate-400 dark:text-slate-500 flex items-center mt-0.5">
                                <CalendarDaysIcon className="h-3.5 w-3.5 mr-1" />
                                {inquiry.clientPhone}
                              </div>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-4 text-sm text-slate-700 dark:text-slate-300 max-w-xs overflow-hidden text-ellipsis whitespace-nowrap">
                        {inquiry.message}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-600 dark:text-slate-300">
                        <div className="flex items-center">
                          {inquiry.propertyName && <BuildingOfficeIcon className="h-4 w-4 mr-1 text-slate-400" />}
                          {inquiry.propertyName || 'General Inquiry'}
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <span className={`px-3 py-1 inline-flex text-xs leading-5 font-bold rounded-full ring-1 ring-inset ${getStatusBadgeClass(inquiry.status)}`}>
                          {inquiry.status}
                        </span>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-xs text-slate-500 dark:text-slate-400">
                        <div className="flex items-center">
                          <CalendarDaysIcon className="h-4 w-4 mr-1.5 text-slate-400" />
                          {new Date(inquiry.receivedAt).toLocaleString()}
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                        <div className="flex items-center justify-end space-x-1">
                          {isPublicSpeaking ? (
                            <>
                              <Link
                                href={`/admin/${adminSlug}/manage-events?new=1&clientName=${encodeURIComponent(inquiry.clientName || '')}&clientEmail=${encodeURIComponent(inquiry.clientEmail || '')}`}
                                className="text-amber-600 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-500/10 p-2 rounded-lg transition-colors"
                                title="Convert to Speaking Event"
                              >
                                <CalendarDaysIcon className="h-5 w-5" />
                              </Link>
                              <Link
                                href={`/admin/${adminSlug}/quotations?new=1&clientName=${encodeURIComponent(inquiry.clientName || '')}&clientEmail=${encodeURIComponent(inquiry.clientEmail || '')}`}
                                className="text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-500/10 p-2 rounded-lg transition-colors"
                                title="Create Proposal"
                              >
                                <DocumentTextIcon className="h-5 w-5" />
                              </Link>
                            </>
                          ) : (
                            <>
                              <Link
                                href={`/admin/${adminSlug}/showings?new=1&vehicleId=${encodeURIComponent(inquiry.propertyId || '')}&vehicleName=${encodeURIComponent(inquiry.propertyName || '')}&clientName=${encodeURIComponent(inquiry.clientName || '')}`}
                                className="text-amber-600 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-500/10 p-2 rounded-lg transition-colors"
                                title="Book Test Drive"
                              >
                                <CalendarDaysIcon className="h-5 w-5" />
                              </Link>
                              <Link
                                href={`/admin/${adminSlug}/quotations?new=1&vehicleName=${encodeURIComponent(inquiry.propertyName || '')}&clientName=${encodeURIComponent(inquiry.clientName || '')}`}
                                className="text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-500/10 p-2 rounded-lg transition-colors"
                                title="Create Quotation"
                              >
                                <DocumentTextIcon className="h-5 w-5" />
                              </Link>
                              <Link
                                href={`/admin/${adminSlug}/offers?new=1&vehicleId=${encodeURIComponent(inquiry.propertyId || '')}&vehicleName=${encodeURIComponent(inquiry.propertyName || '')}&clientName=${encodeURIComponent(inquiry.clientName || '')}`}
                                className="text-emerald-600 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-500/10 p-2 rounded-lg transition-colors"
                                title="Reserve / Create Offer"
                              >
                                <CurrencyDollarIcon className="h-5 w-5" />
                              </Link>
                              <button
                                onClick={() => {
                                  setConvertingInquiry(inquiry);
                                  setDeliveryForm({
                                    pickupAddress: '',
                                    deliveryAddress: '',
                                    packageDescription: inquiry.message || 'Logistics Consignment',
                                    weightKg: '5',
                                    serviceType: 'STANDARD',
                                  });
                                }}
                                className="text-cyan-600 dark:text-cyan-400 hover:bg-cyan-50 dark:hover:bg-cyan-500/10 p-2 rounded-lg transition-colors"
                                title="Convert to Delivery Dispatch"
                              >
                                <TruckIcon className="h-5 w-5" />
                              </button>
                            </>
                          )}
                          <Link
                            href={`/admin/${adminSlug}/inquiries/${inquiry.id}`}
                            className="text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-500/10 p-2 rounded-lg transition-colors"
                            title="View Details"
                          >
                            <EyeIcon className="h-5 w-5" />
                          </Link>
                          {inquiry.status !== 'Responded' && inquiry.status !== 'Archived' && (
                            <button
                              onClick={() => updateInquiryStatus(inquiry.id, 'Responded')}
                              className="text-green-600 hover:text-green-800 p-2.5 rounded-full hover:bg-green-50 transition-all duration-200 transform hover:scale-110"
                              title="Mark as Responded"
                              disabled={isLoading}
                            >
                              <CheckCircleIcon className="h-5 w-5" />
                            </button>
                          )}
                          {inquiry.status !== 'Archived' && (
                            <button
                              onClick={() => updateInquiryStatus(inquiry.id, 'Archived')}
                              className="text-gray-600 hover:text-gray-800 p-2.5 rounded-full hover:bg-gray-50 transition-all duration-200 transform hover:scale-110"
                              title="Archive Inquiry"
                              disabled={isLoading}
                            >
                              <ArchiveBoxIcon className="h-5 w-5" />
                            </button>
                          )}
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

      {/* Convert to Delivery Modal */}
      {convertingInquiry && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-8 max-w-lg w-full shadow-2xl space-y-6">
            <div className="flex justify-between items-center border-b border-slate-200 dark:border-slate-800 pb-4">
              <div>
                <h3 className="text-xl font-black text-slate-900 dark:text-white uppercase">Convert Inquiry to Delivery</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">Dispatch order for {convertingInquiry.clientName}</p>
              </div>
              <button onClick={() => setConvertingInquiry(null)} className="p-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200">
                <XMarkIcon className="w-6 h-6" />
              </button>
            </div>

            <form onSubmit={handleConvertToDelivery} className="space-y-4">
              <div>
                <label className="text-[10px] font-black uppercase text-slate-500 dark:text-slate-400 block mb-1">Pickup Address *</label>
                <input
                  type="text"
                  required
                  value={deliveryForm.pickupAddress}
                  onChange={(e) => setDeliveryForm({ ...deliveryForm, pickupAddress: e.target.value })}
                  className="w-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 rounded-xl px-3 py-2.5 text-xs text-slate-800 dark:text-slate-100 outline-none focus:ring-2 focus:ring-cyan-500"
                  placeholder="e.g. Warehouse 1, CBD"
                />
              </div>

              <div>
                <label className="text-[10px] font-black uppercase text-slate-500 dark:text-slate-400 block mb-1">Destination Address *</label>
                <input
                  type="text"
                  required
                  value={deliveryForm.deliveryAddress}
                  onChange={(e) => setDeliveryForm({ ...deliveryForm, deliveryAddress: e.target.value })}
                  className="w-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 rounded-xl px-3 py-2.5 text-xs text-slate-800 dark:text-slate-100 outline-none focus:ring-2 focus:ring-cyan-500"
                  placeholder="e.g. Client Office / Residence"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[10px] font-black uppercase text-slate-500 block mb-1">Weight (KG)</label>
                  <input
                    type="number"
                    step="0.5"
                    value={deliveryForm.weightKg}
                    onChange={(e) => setDeliveryForm({ ...deliveryForm, weightKg: e.target.value })}
                    className="w-full border rounded-xl px-3 py-2 text-xs text-slate-800 outline-none"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-black uppercase text-slate-500 block mb-1">Service Tier</label>
                  <select
                    value={deliveryForm.serviceType}
                    onChange={(e) => setDeliveryForm({ ...deliveryForm, serviceType: e.target.value })}
                    className="w-full border rounded-xl px-3 py-2 text-xs text-slate-800 outline-none"
                  >
                    <option value="STANDARD">Standard</option>
                    <option value="EXPRESS">Express</option>
                    <option value="SAME_DAY">Same Day</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="text-[10px] font-black uppercase text-slate-500 block mb-1">Notes / Description</label>
                <textarea
                  rows={2}
                  value={deliveryForm.packageDescription}
                  onChange={(e) => setDeliveryForm({ ...deliveryForm, packageDescription: e.target.value })}
                  className="w-full border rounded-xl p-3 text-xs text-slate-800 outline-none focus:ring-2 focus:ring-cyan-500"
                />
              </div>

              <div className="flex gap-3 pt-4 border-t">
                <button
                  type="button"
                  onClick={() => setConvertingInquiry(null)}
                  className="w-1/3 py-3 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={converting}
                  className="w-2/3 py-3 rounded-xl bg-cyan-600 hover:bg-cyan-700 text-white font-bold text-xs shadow-lg shadow-cyan-100 disabled:opacity-50"
                >
                  {converting ? 'Creating Delivery...' : 'Create Delivery Order'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}