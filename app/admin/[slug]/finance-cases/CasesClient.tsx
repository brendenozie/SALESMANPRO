'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  PencilIcon,
  TrashIcon,
  PlusCircleIcon,
  MagnifyingGlassIcon,
  XMarkIcon,
} from '@heroicons/react/24/solid';
import ConfirmDialog from '@/components/admin/ConfirmDialog';

const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL || "/api";

type CaseStatus = 'ACTIVE' | 'ON_HOLD' | 'CLOSED';
type CaseType = 'FINANCE' | string;

interface User {
  id: string;
  name: string;
}

interface Client {
  id: string;
  user: User;
}

interface Case {
  id: string;
  title: string;
  description: string;
  clientId: string;
  assignedToUserId: string;
  caseType: CaseType;
  status: CaseStatus;
  client: Client;
  assignedTo: User;
}

interface FormState {
  title: string;
  description: string;
  clientId: string;
  assignedToUserId: string;
  caseType: CaseType;
  status: CaseStatus;
}

interface CasesClientProps {
  companyId: string;
}

export default function CasesClient({ companyId }: CasesClientProps) {
  const [cases, setCases] = useState<Case[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [showModal, setShowModal] = useState<boolean>(false);
  const [isEditing, setIsEditing] = useState<boolean>(false);
  const [currentCase, setCurrentCase] = useState<Case | null>(null);
  const [clients, setClients] = useState<Client[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<boolean>(false);
  const [formState, setFormState] = useState<FormState>({
    title: '',
    description: '',
    clientId: '',
    assignedToUserId: '',
    caseType: 'FINANCE',
    status: 'ACTIVE',
  });

  // ---------- API Fetchers ----------
  const fetchCases = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`${apiBaseUrl}/admin/cases?companyId=${companyId}`, {
        credentials: "include",
      });
      const dataRes = await res.json();
      if (!res.ok) {
        throw new Error(dataRes?.message || dataRes?.error || 'Failed to load cases');
      }
      const data = Array.isArray(dataRes) ? dataRes : dataRes?.data || [];
      setCases(data);
    } catch (error: any) {
      setErrorMsg(error?.message || 'Failed to load cases');
    } finally {
      setLoading(false);
    }
  }, [companyId]);

  const fetchClientsAndUsers = useCallback(async () => {
    try {
      const [clientsRes, usersRes] = await Promise.all([
        fetch(`${apiBaseUrl}/admin/finance-clients?companyId=${companyId}`, {
          credentials: "include",
        }),
        fetch(`${apiBaseUrl}/admin/experts?companyId=${companyId}`, {
          credentials: "include",
        }),
      ]);

      if (clientsRes.ok) {
        const clientsData: Client[] = (await clientsRes.json()).data || [];
        setClients(clientsData);
      }

      if (usersRes.ok) {
        const usersData: User[] = (await usersRes.json()).data?.data || [];
        setUsers(usersData);
      }
    } catch (error: any) {
      setErrorMsg(error?.message || 'Failed to load clients or experts');
    }
  }, [companyId]);

  useEffect(() => {
    fetchCases();
    fetchClientsAndUsers();
  }, [fetchCases, fetchClientsAndUsers]);

  // ---------- Handlers ----------
  const handleCreateOrUpdate = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const url = isEditing
      ? `${apiBaseUrl}/admin/cases/${currentCase?.id}`
      : `${apiBaseUrl}/admin/cases`;
    const method = isEditing ? 'PUT' : 'POST';

    try {
      const res = await fetch(url, {
        method,
        credentials: "include",
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...formState, companyId }),
      });

      if (!res.ok) {
        throw new Error('API request failed');
      }

      await fetchCases();
      setShowModal(false);
      setIsEditing(false);
      setCurrentCase(null);
      setFormState({
        title: '',
        description: '',
        clientId: '',
        assignedToUserId: '',
        caseType: 'FINANCE',
        status: 'ACTIVE',
      });
    } catch (error: any) {
      setErrorMsg(error?.message || 'Failed to save case');
    }
  };

  const handleDelete = (id: string) => {
    setDeleteTargetId(id);
  };

  const confirmDelete = async () => {
    if (!deleteTargetId) return;
    setDeleting(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`${apiBaseUrl}/admin/cases/${deleteTargetId}`, {
        method: 'DELETE',
        credentials: "include",
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err?.message || err?.error || 'Failed to delete case');
      }
      setDeleteTargetId(null);
      await fetchCases();
    } catch (error: any) {
      setErrorMsg(error?.message || 'Failed to delete case');
    } finally {
      setDeleting(false);
    }
  };

  const handleEditClick = (caseItem: Case) => {
    setCurrentCase(caseItem);
    setIsEditing(true);
    setFormState({
      title: caseItem.title,
      description: caseItem.description || '',
      clientId: caseItem.clientId,
      assignedToUserId: caseItem.assignedToUserId,
      caseType: caseItem.caseType,
      status: caseItem.status,
    });
    setShowModal(true);
  };

  const handleAddClick = () => {
    setIsEditing(false);
    setCurrentCase(null);
    setFormState({
      title: '',
      description: '',
      clientId: '',
      assignedToUserId: '',
      caseType: 'FINANCE',
      status: 'ACTIVE',
    });
    setShowModal(true);
  };

  // ---------- Search Filter ----------
  const filteredCases = useMemo(() => {
    if (!searchTerm.trim()) return cases;
    const term = searchTerm.toLowerCase();
    return cases.filter((caseItem) => {
      const titleMatch = caseItem.title?.toLowerCase().includes(term);
      const clientMatch = caseItem.client?.user?.name?.toLowerCase().includes(term);
      const assignedMatch = caseItem.assignedTo?.name?.toLowerCase().includes(term);
      return titleMatch || clientMatch || assignedMatch;
    });
  }, [cases, searchTerm]);

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5 }}
      className="p-6 md:p-10 bg-slate-50 dark:bg-gray-900 min-h-screen text-slate-900 dark:text-gray-100 font-sans"
    >
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-8">
        <div>
          <h1 className="text-3xl md:text-4xl font-extrabold text-blue-400 mb-2">Case Management</h1>
          <p className="text-slate-500 dark:text-gray-400">View, manage, and add new legal cases.</p>
        </div>
        <button
          onClick={handleAddClick}
          className="mt-4 md:mt-0 bg-blue-600 hover:bg-blue-700 text-white font-semibold py-3 px-6 rounded-full transition-all duration-300 transform hover:scale-105 flex items-center shadow-lg"
        >
          <PlusCircleIcon className="h-5 w-5 mr-2" /> Add New Case
        </button>
      </div>

      {errorMsg && (
        <div className="mb-4 p-3 rounded-xl bg-rose-50 dark:bg-rose-900/40 border border-rose-200 dark:border-rose-500/40 text-rose-900 dark:text-rose-200 text-sm">
          {errorMsg}
        </div>
      )}
      <div className="relative mb-6">
        <input
          type="text"
          placeholder="Search cases by title, client, or assignee..."
          className="w-full bg-white dark:bg-gray-800 border border-slate-200 dark:border-gray-700 rounded-full py-3 pl-12 pr-4 text-slate-800 dark:text-gray-200 placeholder-slate-400 dark:placeholder-gray-500 focus:outline-none focus:border-blue-500 transition-colors"
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
        />
        <MagnifyingGlassIcon className="absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 text-gray-500" />
      </div>

      {loading ? (
        <div className="text-center text-slate-500 dark:text-gray-400 py-10">Loading cases...</div>
      ) : (
        <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-xl overflow-hidden border border-slate-200 dark:border-gray-700">
          {/* Table View for Desktop */}
          <div className="hidden md:block">
            <table className="min-w-full divide-y divide-slate-200 dark:divide-gray-700">
              <thead className="bg-slate-100 dark:bg-gray-700">
                <tr>
                  <th scope="col" className="px-6 py-4 text-left text-xs font-semibold text-slate-500 dark:text-gray-400 uppercase tracking-wider">
                    Case ID
                  </th>
                  <th scope="col" className="px-6 py-4 text-left text-xs font-semibold text-slate-500 dark:text-gray-400 uppercase tracking-wider">
                    Title
                  </th>
                  <th scope="col" className="px-6 py-4 text-left text-xs font-semibold text-slate-500 dark:text-gray-400 uppercase tracking-wider">
                    Client
                  </th>
                  <th scope="col" className="px-6 py-4 text-left text-xs font-semibold text-slate-500 dark:text-gray-400 uppercase tracking-wider">
                    Assigned To
                  </th>
                  <th scope="col" className="px-6 py-4 text-left text-xs font-semibold text-slate-500 dark:text-gray-400 uppercase tracking-wider">
                    Status
                  </th>
                  <th scope="col" className="px-6 py-4 text-right text-xs font-semibold text-slate-500 dark:text-gray-400 uppercase tracking-wider">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-gray-700">
                <AnimatePresence>
                  {filteredCases.map((caseItem) => (
                    <motion.tr
                      key={caseItem.id}
                      initial={{ opacity: 0, x: -20 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: 20 }}
                      transition={{ duration: 0.3 }}
                      className="hover:bg-slate-100 dark:hover:bg-gray-700/50 transition-colors"
                    >
                      <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-slate-900 dark:text-white">
                        {caseItem.id}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-700 dark:text-gray-300">
                        {caseItem.title}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-700 dark:text-gray-300">
                        {caseItem.client?.user?.name ?? 'N/A'}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-700 dark:text-gray-300">
                        {caseItem.assignedTo?.name ?? 'N/A'}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <span
                          className={`px-3 py-1 inline-flex text-xs leading-5 font-bold rounded-full ${
                            caseItem.status === 'ACTIVE'
                              ? 'bg-green-500/20 text-green-400'
                              : caseItem.status === 'ON_HOLD'
                              ? 'bg-yellow-500/20 text-yellow-400'
                              : 'bg-gray-500/20 text-slate-500 dark:text-gray-400'
                          }`}
                        >
                          {caseItem.status}
                        </span>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                        <div className="flex justify-end space-x-3">
                          <motion.button
                            whileHover={{ scale: 1.1 }}
                            whileTap={{ scale: 0.95 }}
                            className="text-blue-400 hover:text-blue-300 transition-colors"
                            onClick={() => handleEditClick(caseItem)}
                          >
                            <PencilIcon className="h-5 w-5" />
                          </motion.button>
                          <motion.button
                            whileHover={{ scale: 1.1 }}
                            whileTap={{ scale: 0.95 }}
                            className="text-red-400 hover:text-red-300 transition-colors"
                            onClick={() => handleDelete(caseItem.id)}
                          >
                            <TrashIcon className="h-5 w-5" />
                          </motion.button>
                        </div>
                      </td>
                    </motion.tr>
                  ))}
                </AnimatePresence>
              </tbody>
            </table>
          </div>

          {/* Card View for Mobile */}
          <div className="md:hidden p-4 space-y-4">
            <AnimatePresence>
              {filteredCases.map((caseItem) => (
                <motion.div
                  key={caseItem.id}
                  initial={{ opacity: 0, x: -20 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: 20 }}
                  transition={{ duration: 0.3 }}
                  className="bg-slate-100 dark:bg-gray-700 rounded-lg p-4 shadow-md"
                >
                  <div className="flex justify-between items-start mb-2">
                    <div>
                      <h4 className="text-lg font-bold text-slate-900 dark:text-white">{caseItem.title}</h4>
                      <p className="text-slate-500 dark:text-gray-400 text-sm">
                        Client: {caseItem.client?.user?.name ?? 'N/A'}
                      </p>
                      <p className="text-slate-500 dark:text-gray-400 text-sm">
                        Assigned: {caseItem.assignedTo?.name ?? 'N/A'}
                      </p>
                    </div>
                    <span
                      className={`px-3 py-1 inline-flex text-xs leading-5 font-bold rounded-full ${
                        caseItem.status === 'ACTIVE'
                          ? 'bg-green-500/20 text-green-400'
                          : caseItem.status === 'ON_HOLD'
                          ? 'bg-yellow-500/20 text-yellow-400'
                          : 'bg-gray-500/20 text-slate-500 dark:text-gray-400'
                      }`}
                    >
                      {caseItem.status}
                    </span>
                  </div>
                  <div className="flex justify-end space-x-2 border-t border-slate-300 dark:border-gray-600 pt-3">
                    <motion.button
                      whileHover={{ scale: 1.1 }}
                      whileTap={{ scale: 0.95 }}
                      className="p-2 rounded-full bg-gray-600 text-blue-400 hover:text-blue-300 transition-colors"
                      onClick={() => handleEditClick(caseItem)}
                    >
                      <PencilIcon className="h-5 w-5" />
                    </motion.button>
                    <motion.button
                      whileHover={{ scale: 1.1 }}
                      whileTap={{ scale: 0.95 }}
                      className="p-2 rounded-full bg-gray-600 text-red-400 hover:text-red-300 transition-colors"
                      onClick={() => handleDelete(caseItem.id)}
                    >
                      <TrashIcon className="h-5 w-5" />
                    </motion.button>
                  </div>
                </motion.div>
              ))}
            </AnimatePresence>
          </div>
        </div>
      )}

      {/* Modal for Add/Edit Case */}
      <AnimatePresence>
        {showModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4 z-50"
          >
            <motion.div
              initial={{ scale: 0.9, y: 20 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.9, y: 20 }}
              className="bg-white dark:bg-gray-800 rounded-lg shadow-xl p-8 max-w-lg w-full text-slate-900 dark:text-gray-100 border border-slate-200 dark:border-gray-700"
            >
              <div className="flex justify-between items-center mb-6">
                <h2 className="text-2xl font-bold text-blue-400">
                  {isEditing ? 'Edit Case' : 'Add New Case'}
                </h2>
                <button
                  onClick={() => setShowModal(false)}
                  className="p-1 rounded-full hover:bg-slate-200 dark:hover:bg-gray-700 transition-colors"
                >
                  <XMarkIcon className="h-6 w-6 text-slate-500 dark:text-gray-400 hover:text-white" />
                </button>
              </div>
              <form onSubmit={handleCreateOrUpdate} className="space-y-4">
                <div>
                  <label htmlFor="title" className="block text-sm font-medium text-slate-500 dark:text-gray-400">
                    Case Title
                  </label>
                  <input
                    type="text"
                    id="title"
                    value={formState.title}
                    onChange={(e) => setFormState({ ...formState, title: e.target.value })}
                    className="mt-1 block w-full rounded-md bg-slate-100 dark:bg-gray-700 border-slate-300 dark:border-gray-600 text-slate-900 dark:text-white shadow-sm focus:border-blue-500 focus:ring-blue-500 sm:text-sm"
                    required
                  />
                </div>
                <div>
                  <label htmlFor="description" className="block text-sm font-medium text-slate-500 dark:text-gray-400">
                    Description
                  </label>
                  <textarea
                    id="description"
                    rows={3}
                    value={formState.description}
                    onChange={(e) => setFormState({ ...formState, description: e.target.value })}
                    className="mt-1 block w-full rounded-md bg-slate-100 dark:bg-gray-700 border-slate-300 dark:border-gray-600 text-slate-900 dark:text-white shadow-sm focus:border-blue-500 focus:ring-blue-500 sm:text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="clientId" className="block text-sm font-medium text-slate-500 dark:text-gray-400">
                    Client
                  </label>
                  <select
                    id="clientId"
                    value={formState.clientId}
                    onChange={(e) => setFormState({ ...formState, clientId: e.target.value })}
                    className="mt-1 block w-full rounded-md bg-slate-100 dark:bg-gray-700 border-slate-300 dark:border-gray-600 text-slate-900 dark:text-white shadow-sm focus:border-blue-500 focus:ring-blue-500 sm:text-sm"
                    required
                  >
                    <option value="">Select a client</option>
                    {clients.map((client) => (
                      <option key={client.id} value={client.id}>
                        {client.user.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="assignedToUserId" className="block text-sm font-medium text-slate-500 dark:text-gray-400">
                    Assigned To
                  </label>
                  <select
                    id="assignedToUserId"
                    value={formState.assignedToUserId}
                    onChange={(e) => setFormState({ ...formState, assignedToUserId: e.target.value })}
                    className="mt-1 block w-full rounded-md bg-slate-100 dark:bg-gray-700 border-slate-300 dark:border-gray-600 text-slate-900 dark:text-white shadow-sm focus:border-blue-500 focus:ring-blue-500 sm:text-sm"
                    required
                  >
                    <option value="">Select a user</option>
                    {users.map((user) => (
                      <option key={user.id} value={user.id}>
                        {user.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="status" className="block text-sm font-medium text-slate-500 dark:text-gray-400">
                    Status
                  </label>
                  <select
                    id="status"
                    value={formState.status}
                    onChange={(e) =>
                      setFormState({
                        ...formState,
                        status: e.target.value as CaseStatus,
                      })
                    }
                    className="mt-1 block w-full rounded-md bg-slate-100 dark:bg-gray-700 border-slate-300 dark:border-gray-600 text-slate-900 dark:text-white shadow-sm focus:border-blue-500 focus:ring-blue-500 sm:text-sm"
                  >
                    <option value="ACTIVE">Active</option>
                    <option value="ON_HOLD">On Hold</option>
                    <option value="CLOSED">Closed</option>
                  </select>
                </div>
                <div className="flex justify-end space-x-3 pt-4">
                  <button
                    type="button"
                    onClick={() => setShowModal(false)}
                    className="px-4 py-2 text-sm font-medium rounded-md text-slate-700 dark:text-gray-300 hover:bg-slate-200 dark:hover:bg-gray-700 transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-2 text-sm font-medium rounded-md bg-blue-600 text-white hover:bg-blue-700 transition-colors"
                  >
                    {isEditing ? 'Save Changes' : 'Add Case'}
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <ConfirmDialog
        open={Boolean(deleteTargetId)}
        title="Delete Case / Matter"
        message="Are you sure you want to permanently delete this case? This action cannot be undone."
        confirmLabel="Delete Case"
        loading={deleting}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTargetId(null)}
      />
    </motion.div>
  );
}