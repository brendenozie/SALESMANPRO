"use client";

import React, { useState, useEffect, useCallback } from 'react';
import {
  PhoneIcon,
  PlusCircleIcon,
  UserCircleIcon,
  CalendarDaysIcon,
  ArrowPathIcon,
  PencilIcon,
  TrashIcon,
  CheckCircleIcon,
  CreditCardIcon,
  MagnifyingGlassIcon,
} from '@heroicons/react/24/outline';
import { motion } from 'framer-motion';
import Image from 'next/image';
import ConfirmationModal from '@/components/ConfirmationModal';
import ClientModal, { ClientData } from './ClientModal';
import toast from 'react-hot-toast';

const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL || "/api";

const customLoader = ({ src, width, quality }: { src: string; width: number; quality?: number }) => {
  return `${src}?w=${width}&q=${quality || 75}`;
};

// Variants for the main container
const containerVariants = {
  visible: {
    transition: {
      staggerChildren: 0.1,
    },
  },
};

// Variants for individual client cards
const clientCardVariants = {
  hidden: { opacity: 0, y: 50, scale: 0.95 },
  visible: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: {
      duration: 0.5,
      ease: "easeOut",
    },
  },
  hover: {
    scale: 1.03,
    boxShadow: "0 15px 30px rgba(0, 0, 0, 0.3)",
    transition: {
      duration: 0.2,
    },
  },
};

// Reusable component for a single client's card
const ClientCard = ({
  client,
  onEdit,
  onDelete,
}: {
  client: ClientData;
  onEdit: (client: ClientData) => void;
  onDelete: (client: ClientData) => void;
}) => {
  const statusColors: Record<string, string> = {
    ACTIVE: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-green-600/30 dark:text-green-300 dark:border-green-600',
    EXPIRED: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-red-600/30 dark:text-red-300 dark:border-red-600',
    FROZEN: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-yellow-400/30 dark:text-yellow-300 dark:border-yellow-400',
    PENDING: 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-600/30 dark:text-blue-300 dark:border-blue-600',
  };

  const statusIcons: Record<string, React.ReactNode> = {
    ACTIVE: <CheckCircleIcon className="w-4 h-4 mr-2" />,
    EXPIRED: <ArrowPathIcon className="w-4 h-4 mr-2" />,
    FROZEN: <ArrowPathIcon className="w-4 h-4 mr-2" />,
    PENDING: <ArrowPathIcon className="w-4 h-4 mr-2" />,
  };

  const formattedStatus = client.membershipStatus
    .replace('_', ' ')
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase());

  return (
    <motion.div
      className="bg-white dark:bg-zinc-900 p-6 rounded-2xl shadow-sm hover:shadow-md flex flex-col relative border border-slate-200 dark:border-zinc-800 transition-all duration-300"
      variants={clientCardVariants}
      whileHover="hover"
      initial="hidden"
      animate="visible"
    >
      {/* Client Profile */}
      <div className="flex items-center gap-4 mb-4">
        <div className="w-16 h-16 rounded-full overflow-hidden flex-shrink-0 border-2 border-indigo-500 bg-slate-100 dark:bg-zinc-800 flex items-center justify-center text-indigo-500 dark:text-indigo-400 text-3xl">
          {client.photoUrl ? (
            <Image
              src={client.photoUrl}
              alt={client.name || 'Client'}
              width={64}
              height={64}
              style={{ objectFit: 'cover' }}
              className="transition-transform duration-300 hover:scale-110"
              loader={customLoader}
              onError={(e) => {
                e.currentTarget.style.display = 'none';
              }}
            />
          ) : (
            <UserCircleIcon className="w-full h-full" />
          )}
        </div>
        <div className="flex-grow min-w-0">
          <h4 className="text-lg font-bold text-slate-900 dark:text-white leading-tight truncate">{client.name}</h4>
          <p className="text-sm text-slate-500 dark:text-zinc-400 truncate">{client.email}</p>
        </div>
      </div>

      {/* Membership Details */}
      <div className="border-t border-slate-100 dark:border-zinc-800 pt-4 mt-auto">
        <div className={`px-3 py-1.5 mb-4 rounded-xl text-xs font-bold flex items-center justify-center border ${statusColors[client.membershipStatus] || statusColors.PENDING}`}>
          {statusIcons[client.membershipStatus] || statusIcons.PENDING}
          <span>{(client.membershipStatus as string) === 'NONE' ? 'No membership' : formattedStatus}</span>
        </div>

        <div className="space-y-2.5 text-sm text-slate-500 dark:text-zinc-400">
          <div className="flex items-center">
            <CreditCardIcon className="w-4 h-4 mr-2.5 text-emerald-600 dark:text-cyan-400 shrink-0" />
            <p className="font-medium text-slate-600 dark:text-zinc-300 truncate">
              Membership: <span className="font-semibold text-slate-900 dark:text-white">{client.membershipType}</span>
            </p>
          </div>
          <div className="flex items-center">
            <CalendarDaysIcon className="w-4 h-4 mr-2.5 text-emerald-600 dark:text-cyan-400 shrink-0" />
            <p className="font-medium text-slate-600 dark:text-zinc-300">
              Joined: <span className="font-semibold text-slate-900 dark:text-white">{client.joinDate}</span>
            </p>
          </div>
          <div className="flex items-center">
            <ArrowPathIcon className="w-4 h-4 mr-2.5 text-emerald-600 dark:text-cyan-400 shrink-0" />
            <p className="font-medium text-slate-600 dark:text-zinc-300">
              Last Active: <span className="font-semibold text-slate-900 dark:text-white">{client.lastActive}</span>
            </p>
          </div>
          <div className="flex items-center">
            <PhoneIcon className="w-4 h-4 mr-2.5 text-emerald-600 dark:text-cyan-400 shrink-0" />
            <p className="font-medium text-slate-600 dark:text-zinc-300 truncate">
              Phone: <span className="font-semibold text-slate-900 dark:text-white">{client.phone || 'N/A'}</span>
            </p>
          </div>
        </div>
      </div>

      {/* Action Buttons */}
      <div className="flex gap-3 mt-5 pt-4 border-t border-slate-100 dark:border-zinc-800">
        <motion.button
          onClick={() => onEdit(client)}
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.98 }}
          className="flex-1 py-2.5 bg-indigo-600 text-white rounded-xl text-sm font-semibold hover:bg-indigo-700 transition-colors flex items-center justify-center gap-1.5"
        >
          <PencilIcon className="w-4 h-4" /> Edit
        </motion.button>
        <motion.button
          onClick={() => onDelete(client)}
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.98 }}
          className="flex-1 py-2.5 bg-rose-50 text-rose-700 hover:bg-rose-100 dark:bg-red-600/20 dark:text-red-400 dark:hover:bg-red-600/30 rounded-xl text-sm font-semibold transition-colors flex items-center justify-center gap-1.5"
        >
          <TrashIcon className="w-4 h-4" /> Delete
        </motion.button>
      </div>
    </motion.div>
  );
};

// Skeleton Loader Component
const ClientCardSkeleton = () => (
  <div className="bg-white dark:bg-zinc-900 p-6 rounded-2xl shadow-sm flex flex-col relative border border-slate-200 dark:border-zinc-800 animate-pulse h-[380px]">
    <div className="flex items-center gap-4 mb-4">
      <div className="w-16 h-16 rounded-full bg-slate-200 dark:bg-zinc-800"></div>
      <div className="flex-grow space-y-2">
        <div className="h-5 bg-slate-200 dark:bg-zinc-800 rounded-lg w-3/4"></div>
        <div className="h-4 bg-slate-200 dark:bg-zinc-800 rounded-lg w-1/2"></div>
      </div>
    </div>
    <div className="border-t border-slate-100 dark:border-zinc-800 pt-4 mt-auto space-y-3">
      <div className="h-9 bg-slate-200 dark:bg-zinc-800 rounded-xl"></div>
      <div className="h-4 bg-slate-200 dark:bg-zinc-800 rounded-lg w-full"></div>
      <div className="h-4 bg-slate-200 dark:bg-zinc-800 rounded-lg w-2/3"></div>
      <div className="h-4 bg-slate-200 dark:bg-zinc-800 rounded-lg w-1/2"></div>
    </div>
    <div className="flex gap-3 mt-5 pt-4 border-t border-slate-100 dark:border-zinc-800">
      <div className="h-10 bg-slate-200 dark:bg-zinc-800 rounded-xl flex-1"></div>
      <div className="h-10 bg-slate-200 dark:bg-zinc-800 rounded-xl flex-1"></div>
    </div>
  </div>
);

interface ClientsClientProps {
  companyId: string;
  slug: string;
}

export default function ClientsClient({ companyId, slug }: ClientsClientProps) {
  const [clients, setClients] = useState<ClientData[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isClientModalOpen, setIsClientModalOpen] = useState(false);
  const [currentClient, setCurrentClient] = useState<ClientData | null>(null);
  const [isConfirmModalOpen, setIsConfirmModalOpen] = useState(false);
  const [clientToDelete, setClientToDelete] = useState<ClientData | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');

  const fetchClients = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch(`${apiBaseUrl}/admin/fitness-clients?companyId=${companyId}`, {
        method: 'GET',
        credentials: 'include',
      });
      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }
      const data: ClientData[] = (await response.json()).data || [];
      setClients(data);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [companyId]);

  useEffect(() => {
    fetchClients();
  }, [fetchClients]);

  const openAddModal = () => {
    setCurrentClient(null);
    setIsClientModalOpen(true);
  };

  const openEditModal = (client: ClientData) => {
    setCurrentClient(client);
    setIsClientModalOpen(true);
  };

  const handleSaveClient = (savedClient: ClientData) => {
    if (currentClient) {
      setClients((prevClients) =>
        prevClients.map((c) => (c.id === savedClient.id ? savedClient : c))
      );
      toast.success(`Member "${savedClient.name}" updated successfully.`);
    } else {
      setClients((prevClients) => [savedClient, ...prevClients]);
      toast.success(`Member "${savedClient.name}" added successfully.`);
    }
    setIsClientModalOpen(false);
  };

  const handleDeleteClientClick = (client: ClientData) => {
    setClientToDelete(client);
    setIsConfirmModalOpen(true);
  };

  const confirmDeleteClient = async () => {
    if (!clientToDelete) return;

    setIsConfirmModalOpen(false);
    const toastId = toast.loading(`Deleting member "${clientToDelete.name}"...`);

    try {
      const response = await fetch(`${apiBaseUrl}/admin/fitness-clients/${clientToDelete.id}`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || `Failed to delete member "${clientToDelete.name}".`);
      }

      setClients((prevClients) => prevClients.filter((c) => c.id !== clientToDelete.id));
      toast.success(`Member "${clientToDelete.name}" deleted successfully.`, { id: toastId });
    } catch (err: any) {
      setError(err.message);
      toast.error(`Error: ${err.message}`, { id: toastId });
    } finally {
      setLoading(false);
      setClientToDelete(null);
    }
  };

  const filteredClients = clients.filter((c) => {
    if (statusFilter !== 'ALL' && c.membershipStatus !== statusFilter) return false;
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      (c.name || '').toLowerCase().includes(q) ||
      (c.email || '').toLowerCase().includes(q) ||
      (c.phone || '').toLowerCase().includes(q) ||
      (c.membershipType || '').toLowerCase().includes(q)
    );
  });

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-zinc-950 p-6 md:p-8 text-slate-900 dark:text-white font-sans">
      <div className="max-w-screen-xl mx-auto">
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 mb-8">
          <div>
            <h1 className="text-2xl md:text-3xl font-extrabold text-slate-900 dark:text-white">
              Clients & Members
            </h1>
            <p className="text-sm text-slate-500 dark:text-zinc-400 mt-1">
              Oversee all gym members, track their membership status, and manage profiles.
            </p>
          </div>
          <motion.button
            onClick={openAddModal}
            className="flex items-center gap-2 px-5 py-2.5 rounded-xl font-semibold bg-emerald-600 hover:bg-emerald-500 text-white shadow-sm transition-all"
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
          >
            <PlusCircleIcon className="h-5 w-5" />
            <span>Add New Member</span>
          </motion.button>
        </div>

        <div className="flex flex-col sm:flex-row gap-3 justify-between mb-6">
          <div className="relative max-w-sm w-full">
            <MagnifyingGlassIcon className="w-4 h-4 text-slate-400 dark:text-zinc-400 absolute left-3 top-3" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search name, email, phone, or plan..."
              className="w-full pl-9 pr-4 py-2 rounded-xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-zinc-100 text-sm outline-none focus:border-emerald-500"
            />
          </div>
          <div className="flex flex-wrap gap-2">
            {['ALL', 'ACTIVE', 'RENEWAL_DUE', 'PENDING', 'FROZEN', 'EXPIRED', 'NONE'].map((st) => (
              <button
                key={st}
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition ${
                  statusFilter === st
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-600/20 dark:text-emerald-400 dark:border-emerald-500/40'
                    : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300 dark:bg-zinc-900 dark:text-zinc-400 dark:border-zinc-800'
                }`}
              >
                {({ NONE: 'NO MEMBERSHIP', RENEWAL_DUE: 'RENEWAL DUE' } as Record<string, string>)[st] || st}
              </button>
            ))}
          </div>
        </div>

        {loading && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[...Array(6)].map((_, i) => (
              <ClientCardSkeleton key={i} />
            ))}
          </div>
        )}

        {error && (
          <div className="bg-rose-50 dark:bg-red-900/30 text-rose-700 dark:text-red-300 p-6 rounded-2xl text-center mb-8 border border-rose-200 dark:border-red-800">
            <p className="font-bold text-lg">Error loading members:</p>
            <p className="text-sm">{error}</p>
            <p className="mt-2 text-xs">Please try refreshing the page or contact support.</p>
          </div>
        )}

        {!loading && !error && filteredClients.length === 0 ? (
          <div className="text-center py-16 bg-white dark:bg-zinc-900 rounded-2xl border border-slate-200 dark:border-zinc-800">
            <p className="text-base text-slate-500 dark:text-zinc-400">
              {clients.length === 0 ? 'No members found. Start by adding one!' : 'No members match your search/filter.'}
            </p>
          </div>
        ) : (
          <motion.div
            className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6"
            variants={containerVariants}
            initial="hidden"
            animate="visible"
          >
            {filteredClients.map((client) => (
              <ClientCard
                key={client.id}
                client={client}
                onEdit={openEditModal}
                onDelete={handleDeleteClientClick}
              />
            ))}
          </motion.div>
        )}
      </div>

      {/* Add/Edit Client Modal */}
      <ClientModal
        isOpen={isClientModalOpen}
        onClose={() => setIsClientModalOpen(false)}
        onSave={handleSaveClient}
        client={currentClient}
        companyId={companyId}
      />

      {/* Confirmation Modal for Deletion */}
      <ConfirmationModal
        isOpen={isConfirmModalOpen}
        onClose={() => setIsConfirmModalOpen(false)}
        onConfirm={confirmDeleteClient}
        title="Confirm Deletion"
        message={`Are you sure you want to delete member "${clientToDelete?.name || 'N/A'}"? This action cannot be undone.`}
        confirmText="Delete"
      />
    </div>
  );
}