"use client";

import { eventDate, eventTime } from "@/lib/events/format";
import ModalPortal from "@/components/admin/events/ModalPortal";
import React, { useState, useEffect, useCallback, ChangeEvent, FormEvent } from 'react';
import { useSearchParams } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import {
  CalendarIcon,
  PlusCircleIcon,
  PencilSquareIcon,
  TrashIcon,
  EyeIcon,
  MagnifyingGlassIcon,
  ArrowPathIcon, // For loading spinner
  ExclamationCircleIcon,
  CheckCircleIcon, // For success messages
  XCircleIcon, // For general errors/warnings
  DocumentDuplicateIcon,
  GlobeAltIcon,
} from '@heroicons/react/24/outline';
import { debounce } from 'lodash'; // For debouncing search input
import EventForm from './EventForm'; // Import the EventForm component
import EventTeamPanel from '@/components/admin/events/EventTeamPanel';

import {
  IEvent
} from '@/types/typings';



const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL || "/api";;//process.env.NEXT_PUBLIC_API_URL || "/api";


type Agent = {
  id: string;
  name: string;
   email: string
};

interface AdminEventsProps {

  slug?: string;
  allOrganizers?: Agent[]; 
  allEvents?: IEvent[];
  storeSlug?: string;
  categories?: { id: string; name: string }[];
  
  // Optional organizers prop
}

// --- Framer Motion Variants ---
const containerVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: 0.05,
    },
  },
};

const itemVariants = {
  hidden: { opacity: 0, y: 20 },
  visible: { opacity: 1, y: 0 },
};

const modalVariants = {
  hidden: { opacity: 0, scale: 0.95 },
  visible: { opacity: 1, scale: 1, transition: { type: "spring", damping: 20, stiffness: 300 } },
  exit: { opacity: 0, scale: 0.95, transition: { ease: "easeOut", duration: 0.2 } },
};

// --- Main AdminEvents Component ---
export default function AdminEventsClient({ slug, allOrganizers, allEvents, storeSlug, categories }: AdminEventsProps) {
  const searchParams = useSearchParams();
  const [events, setEvents] = useState<IEvent[]>(allEvents || []);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [viewingEvent, setViewingEvent] = useState<IEvent | null>(null);
  const [currentEvent, setCurrentEvent] = useState<IEvent | null>(null); // For edit/add
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false); // For modal save button

  // Debounced search term
  const debouncedSearchTerm = useCallback(
    debounce((nextValue: string) => {
      setSearchTerm(nextValue);
    }, 400),
    []
  );

  const handleSearchInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    debouncedSearchTerm(e.target.value);
  };

  const fetchEvents = useCallback(async () => {
    if (!slug) {
      setError("Admin slug is missing. Cannot fetch events.");
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        companyId: slug,
      });
      if (searchTerm.trim()) {
        params.append("search", searchTerm.trim());
      }
      if (statusFilter) {
        params.append("eventStatus", statusFilter);
      }

      const response = await fetch(`${apiBaseUrl}/admin/events?${params.toString()}`);

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || `HTTP error! status: ${response.status}`);
      }

      const resData = await response.json();
      const eventList = Array.isArray(resData.data) ? resData.data : (resData.data?.events || []);
      setEvents(eventList);
    } catch (err: any) {
      setError(err.message || "Failed to fetch events.");
    } finally {
      setIsLoading(false);
    }
  }, [slug, searchTerm, statusFilter]);

  // Open Create Event modal pre-filled when navigated from Inquiries (?new=1&clientName=...&clientEmail=...)
  useEffect(() => {
    if (searchParams?.get('new') === '1') {
      const clientName = searchParams.get('clientName') || '';
      const clientEmail = searchParams.get('clientEmail') || '';
      setCurrentEvent({
        title: clientName ? `Speaking Engagement — ${clientName}` : '',
        contactPerson: clientName,
        contactEmail: clientEmail,
      } as Partial<IEvent> as IEvent);
      setIsModalOpen(true);
    }
  }, [searchParams]);

  // Notifications about an event open it.
  useEffect(() => {
    const linked = searchParams?.get('eventId');
    const event = linked && (allEvents || []).find((e) => e.id === linked);
    if (event) setViewingEvent(event);
  }, [searchParams, allEvents]);

  // Synchronize initial prop
  useEffect(() => {
    if (allEvents && allEvents.length > 0 && events.length === 0 && !searchTerm && !statusFilter) {
      setEvents(allEvents);
    }
  }, [allEvents]);

  // Re-fetch when search term or status filter changes
  useEffect(() => {
    if (searchTerm || statusFilter) {
      fetchEvents();
    } else if (!allEvents || allEvents.length === 0) {
      fetchEvents();
    }
  }, [searchTerm, statusFilter, fetchEvents]);

  // Clear messages after a few seconds
  useEffect(() => {
    if (error && !isModalOpen) { // Only clear global error if modal isn't open
      const timer = setTimeout(() => setError(null), 5000);
      return () => clearTimeout(timer);
    }
    if (successMessage) {
      const timer = setTimeout(() => setSuccessMessage(null), 3000);
      return () => clearTimeout(timer);
    }
  }, [error, successMessage, isModalOpen]);

  const handleAddEdit = (event?: IEvent) => {
    setCurrentEvent(event || null);
    setError(null); // Clear previous errors when opening the modal
    setIsModalOpen(true);
  };

  const handleDelete = async (id: string) => {
    if (!slug) {
      setError("Admin slug is missing. Cannot delete event.");
      return;
    }
    if (!window.confirm("Delete this event? An event with ticket orders is cancelled instead, and everyone with a ticket is told.")) {
      return;
    }
    setIsLoading(true); // Show loading while deleting
    setError(null);
    setSuccessMessage(null);
    try {
      const response = await fetch(`${apiBaseUrl}/admin/events/${id}`, {
        method: 'DELETE',
      });
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || `HTTP error! status: ${response.status}`);
      }
      const result = await response.json().catch(() => null);
      setSuccessMessage(result?.data?.message || "Event deleted successfully!");
      await fetchEvents(); // Refetch to update the list
    } catch (err: any) {
      setError(err.message || "Failed to delete event.");
      // console.error("Delete event error:", err);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSaveEvent = async (eventData: Partial<IEvent>) => {
    if (!slug) {
      setError("Admin slug is missing. Cannot save event.");
      return;
    }
    setIsSaving(true);
    setError(null); // Clear errors specific to the modal save operation
    try {
      const method = eventData.id ? 'PUT' : 'POST';
      const url = eventData.id ? `${apiBaseUrl}/admin/events/${eventData.id}` : `${apiBaseUrl}/admin/events`;

      // Assign a placeholder organizerId. In a real app, this would come from auth context. organizerId: 'admin_user_placeholder_id'
      const payload = { ...eventData, companyId: slug, };

      const response = await fetch(url, {
        method: method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || `HTTP error! status: ${response.status}`);
      }

      setSuccessMessage(`Event ${eventData.id ? 'updated' : 'added'} successfully!`);
      setIsModalOpen(false);
      setCurrentEvent(null);
      await fetchEvents(); // Re-fetch events to update the list
    } catch (err: any) {
      setError(err.message || "Failed to save event."); // This error will be shown in the modal
      // console.error("Save event error:", err);
    } finally {
      setIsSaving(false);
    }
  };

  const handleCancelEvent = async (event: IEvent) => {
    if (!window.confirm(`Cancel "${event.title}"? Ticket sales stop, and everyone with a ticket or a duty is told. Payments are not refunded automatically.`)) return;
    setViewingEvent(null);
    await saveStatus(event, 'CANCELLED', 'cancelled');
  };

  const handleTogglePublish = async (event: IEvent) => {
    const sold = (event as any).ticketsSold || 0;
    if (event.eventStatus !== 'DRAFT' && sold > 0 && !window.confirm(`${sold} tickets are taken. Unpublishing hides the event and stops sales. Continue?`)) return;
    const publish = event.eventStatus === 'DRAFT';
    await saveStatus(event, publish ? 'SCHEDULED' : 'DRAFT', publish ? 'published' : 'moved to draft');
  };

  const saveStatus = async (event: IEvent, nextStatus: string, done: string) => {
    setIsLoading(true);
    setError(null);
    try {
      const response = await fetch(`${apiBaseUrl}/admin/events/${event.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ eventStatus: nextStatus, companyId: slug }),
      });
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || `HTTP error! status: ${response.status}`);
      }
      setSuccessMessage(`Event ${done}.`);
      await fetchEvents();
    } catch (err: any) {
      setError(err.message || "Failed to update event status.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleDuplicate = (event: IEvent) => {
    const { id, createdAt, updatedAt, tickets, ticketsSold, ticketsCount, ...rest } = event as any;
    setCurrentEvent({
      ...rest,
      title: `${event.title} (Copy)`,
      eventStatus: 'DRAFT' as any,
    });
    setIsModalOpen(true);
  };

  const filteredEvents = events.filter((ev) => {
    const matchesStatus = !statusFilter || ev.eventStatus === statusFilter;
    const q = searchTerm.trim().toLowerCase();
    const matchesSearch =
      !q ||
      ev.title?.toLowerCase().includes(q) ||
      ev.location?.toLowerCase().includes(q);
    return matchesStatus && matchesSearch;
  });

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 p-4 sm:p-8 lg:p-10 font-sans relative overflow-hidden">
      <div className="max-w-7xl mx-auto relative z-10">
        <motion.h1
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
          className="text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-900 dark:text-white mb-2"
        >
          Event <span className="text-indigo-600 dark:text-indigo-400">Hub</span>
        </motion.h1>
        <motion.p
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1, duration: 0.4 }}
          className="text-sm sm:text-base text-slate-500 dark:text-slate-400 mb-8"
        >
          Create, publish, duplicate, and monitor your events.
        </motion.p>

        <motion.div
          className="bg-white dark:bg-slate-900 p-5 sm:p-6 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800"
          initial="hidden"
          animate="visible"
          variants={containerVariants}
        >
          <div className="flex flex-col sm:flex-row justify-between items-center mb-6 gap-3">
            <div className="relative w-full sm:w-auto flex-grow">
              <input
                type="text"
                placeholder="Search events by title or location..."
                className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500 placeholder-slate-400 text-sm"
                onChange={handleSearchInputChange}
                aria-label="Search events"
              />
              <MagnifyingGlassIcon className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="w-full sm:w-44 py-2.5 px-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white text-sm focus:outline-none focus:border-indigo-500"
              aria-label="Filter by status"
            >
              <option value="">All Statuses</option>
              <option value="SCHEDULED">Published / Scheduled</option>
              <option value="DRAFT">Draft</option>
              <option value="POSTPONED">Postponed</option>
              <option value="COMPLETED">Completed</option>
              <option value="CANCELLED">Cancelled</option>
            </select>
            <button
              onClick={() => handleAddEdit()}
              className="inline-flex items-center px-5 py-2.5 bg-indigo-600 text-white text-sm font-semibold rounded-xl hover:bg-indigo-700 transition-colors shadow-sm w-full sm:w-auto justify-center"
            >
              <PlusCircleIcon className="w-5 h-5 mr-2" /> Add New Event
            </button>
          </div>

          <AnimatePresence>
            {error && !isModalOpen && (
              <motion.div
                initial={{ opacity: 0, y: -10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                className="bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 p-4 rounded-xl mb-6 flex items-center gap-3 text-sm"
              >
                <ExclamationCircleIcon className="w-5 h-5 flex-shrink-0" />
                <p><strong>Error:</strong> {error}</p>
              </motion.div>
            )}

            {successMessage && (
              <motion.div
                initial={{ opacity: 0, y: -10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                className="bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 p-4 rounded-xl mb-6 flex items-center gap-3 text-sm"
              >
                <CheckCircleIcon className="w-5 h-5 flex-shrink-0" />
                <p><strong>Success:</strong> {successMessage}</p>
              </motion.div>
            )}
          </AnimatePresence>

          {isLoading ? (
            <div className="text-center py-10">
              <ArrowPathIcon className="w-12 h-12 animate-spin text-indigo-500 mx-auto" />
              <p className="mt-4 text-sm text-slate-500 dark:text-slate-400">Fetching your events, please wait...</p>
            </div>
          ) : (
            <div className="overflow-x-auto custom-scrollbar">
              <table className="min-w-full divide-y divide-slate-200 dark:divide-slate-800">
                <thead className="bg-slate-50 dark:bg-slate-800/60 sticky top-0 z-10">
                  <tr>
                    <th scope="col" className="px-5 py-3 text-left text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Event Name</th>
                    <th scope="col" className="px-5 py-3 text-left text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Date</th>
                    <th scope="col" className="px-5 py-3 text-left text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Location</th>
                    <th scope="col" className="px-5 py-3 text-left text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Status</th>
                    <th scope="col" className="px-5 py-3 text-left text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Tickets Sold</th>
                    <th scope="col" className="px-5 py-3 text-right text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Actions</th>
                  </tr>
                </thead>
                <tbody className="bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredEvents.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-6 py-10 whitespace-nowrap text-center text-slate-500 dark:text-slate-400">
                        <div className="flex flex-col items-center justify-center">
                          <ExclamationCircleIcon className="w-10 h-10 mb-3 opacity-40" />
                          <p className="text-base font-medium">No events found.</p>
                          <p className="text-xs mt-1">Try adjusting your search filters or click &quot;Add New Event&quot; to create one.</p>
                        </div>
                      </td>
                    </tr>
                  ) : (
                    filteredEvents.map((event) => (
                      <tr
                        key={event.id}
                        className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                      >
                        <td className="px-5 py-4 whitespace-nowrap text-sm font-semibold text-slate-900 dark:text-white">{event.title}</td>
                        <td className="px-5 py-4 whitespace-nowrap text-xs text-slate-600 dark:text-slate-300">
                          <CalendarIcon className="inline-block w-4 h-4 mr-1 text-slate-400" />
                          {eventDate(event.startDateTime)}
                          {event.endDateTime && ` - ${eventDate(event.endDateTime)}`}
                        </td>
                        <td className="px-5 py-4 whitespace-nowrap text-xs text-slate-600 dark:text-slate-300">{event.location || 'Online / TBA'}</td>
                        <td className="px-5 py-4 whitespace-nowrap">
                          <span className={`px-2.5 py-0.5 inline-flex text-xs font-semibold rounded-full ${
                            event.eventStatus === 'SCHEDULED' ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300' :
                            event.eventStatus === 'DRAFT' ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300' :
                            event.eventStatus === 'COMPLETED' ? 'bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300' :
                            event.eventStatus === 'CANCELLED' ? 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300' :
                            'bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-300'
                          }`}>
                            {event.eventStatus === 'SCHEDULED' ? 'PUBLISHED' : event.eventStatus}
                          </span>
                        </td>
                        <td className="px-5 py-4 whitespace-nowrap text-xs text-slate-600 dark:text-slate-300 font-mono">
                          <span>{(event as any).ticketsSold?.toLocaleString() || '0'}<span className="text-slate-400">/{(event as any).totalCapacity || event.maxCapacity || '∞'}</span></span>
                        </td>
                        <td className="px-5 py-4 whitespace-nowrap text-right text-xs font-medium">
                          <div className="flex justify-end items-center space-x-1">
                            {(event.eventStatus === 'DRAFT' || event.eventStatus === 'SCHEDULED') && (
                              <button
                                onClick={() => handleTogglePublish(event)}
                                className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                                title={event.eventStatus === 'DRAFT' ? 'Publish Event' : 'Move to Draft'}
                              >
                                {event.eventStatus === 'DRAFT' ? 'Publish' : 'Unpublish'}
                              </button>
                            )}
                            <button
                              onClick={() => setViewingEvent(event)}
                              className="text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/50 p-2 rounded-lg transition"
                              title="View Details"
                              aria-label={`View details for ${event.title}`}
                            >
                              <EyeIcon className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => handleAddEdit(event)}
                              className="text-purple-600 dark:text-purple-400 hover:bg-purple-50 dark:hover:bg-purple-950/50 p-2 rounded-lg transition"
                              title="Edit Event"
                              aria-label={`Edit ${event.title}`}
                            >
                              <PencilSquareIcon className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => handleDuplicate(event)}
                              className="text-cyan-600 dark:text-cyan-400 hover:bg-cyan-50 dark:hover:bg-cyan-950/50 p-2 rounded-lg transition"
                              title="Duplicate Event"
                              aria-label={`Duplicate ${event.title}`}
                            >
                              <DocumentDuplicateIcon className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => handleDelete(event.id)}
                              className="text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 p-2 rounded-lg transition"
                              title="Delete Event"
                              aria-label={`Delete ${event.title}`}
                            >
                              <TrashIcon className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}
        </motion.div>

        {/* Event Details Modal */}
        {viewingEvent && (<ModalPortal>
          <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-[200] p-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl w-full max-w-2xl max-h-[90vh] overflow-y-auto p-6 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-xl font-bold text-slate-900 dark:text-white">{viewingEvent.title}</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {eventTime(viewingEvent.startDateTime)} · {viewingEvent.location || "Online / TBA"}
                  </p>
                </div>
                <button
                  onClick={() => setViewingEvent(null)}
                  className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                >
                  <XCircleIcon className="w-6 h-6" />
                </button>
              </div>
              <p className="text-sm text-slate-600 dark:text-slate-300">
                {viewingEvent.description || viewingEvent.summary || "No description provided."}
              </p>
              <div className="grid grid-cols-2 gap-3 text-xs bg-slate-50 dark:bg-slate-950 p-4 rounded-xl border border-slate-200 dark:border-slate-800">
                <div><span className="text-slate-400">Status:</span> <strong>{viewingEvent.eventStatus}</strong></div>
                <div><span className="text-slate-400">Type:</span> <strong>{viewingEvent.eventType}</strong></div>
                <div><span className="text-slate-400">Capacity:</span> <strong>{(viewingEvent as any).totalCapacity || viewingEvent.maxCapacity || "Unlimited"}</strong></div>
                <div><span className="text-slate-400">Tickets Sold:</span> <strong>{(viewingEvent as any).ticketsSold || 0}</strong></div>
              </div>
              <div className="flex flex-wrap gap-2 pt-2">
                <a
                  href={`/admin/${slug}/manage-tickets`}
                  className="px-3 py-2 text-xs font-semibold rounded-lg bg-indigo-600 text-white hover:bg-indigo-700"
                >
                  Manage Tickets
                </a>
                <a
                  href={`/admin/${slug}/manage-attendees`}
                  className="px-3 py-2 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  View Attendees
                </a>
                <a
                  href={`/admin/${slug}/manage-check-in`}
                  className="px-3 py-2 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Gate Check-In
                </a>
                <a
                  href={`/site/${storeSlug || slug}/events/products/${viewingEvent.id}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 px-3 py-2 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <GlobeAltIcon className="w-4 h-4" /> {viewingEvent.eventStatus === 'DRAFT' ? 'Publish to see it on the site' : 'See it on the site'}
                </a>
                {(viewingEvent.eventStatus === 'SCHEDULED' || viewingEvent.eventStatus === 'POSTPONED') && (
                  <button
                    type="button"
                    onClick={() => handleCancelEvent(viewingEvent)}
                    className="px-3 py-2 text-xs font-semibold rounded-lg border border-rose-200 dark:border-rose-900 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50"
                  >
                    Cancel event
                  </button>
                )}
              </div>
              <div className="pt-4 border-t border-slate-200 dark:border-slate-800">
                <EventTeamPanel eventId={viewingEvent.id} />
              </div>
            </div>
          </div>
        </ModalPortal>)}

        {/* Add/Edit Event Modal */}
        <ModalPortal>
        <AnimatePresence>
          {isModalOpen && (
            <EventForm
              event={currentEvent}
              onSave={handleSaveEvent}
              onClose={() => {
                setIsModalOpen(false);
                setCurrentEvent(null);
                setError(null); // Clear modal-specific errors on close
              }}
              companyId={slug || ''}
              allOrganizers={allOrganizers || []}
              categories={categories || []}
              // organizerId='admin_user_placeholder_id' // Placeholder, replace with actual user ID from auth context
              isSaving={isSaving}
              apiError={error} // Pass API error to the form
            />
          )}
        </AnimatePresence>
        </ModalPortal>
      </div>
    </div>
  );
}