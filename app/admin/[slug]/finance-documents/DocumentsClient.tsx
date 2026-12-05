'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  EyeIcon,
  ArrowDownTrayIcon,
  TrashIcon,
  PlusCircleIcon,
  MagnifyingGlassIcon,
  XMarkIcon,
  DocumentIcon,
} from '@heroicons/react/24/solid';
import { uploadMediaFile } from '@/lib/media/uploadClient';
import ConfirmDialog from '@/components/admin/ConfirmDialog';

const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL || "/api";

// Types
interface Uploader {
  id: string;
  name: string;
}

export interface DocumentItem {
  id: string;
  name: string;
  fileUrl: string;
  viewUrl?: string;
  downloadUrl?: string;
  mimeType: string;
  fileSize: number;
  createdAt: string; // ISO date string
  uploader?: Uploader | null;
  uploaderId: string;
  companyId: string;
}

interface UploadPayload {
  name: string;
  fileUrl: string;
  mimeType: string;
  fileSize: number;
  uploaderId: string;
  companyId: string;
}

interface DocumentsClientProps {
  companyId: string;
  userId: string;
}

// Helper function to format file size
const formatFileSize = (bytes: number): string => {
  if (bytes === 0) return '0 Bytes';
  const k = 1024;
  const sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
};

export default function DocumentsClient({ companyId, userId }: DocumentsClientProps) {
  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [showModal, setShowModal] = useState<boolean>(false);
  const [fileToUpload, setFileToUpload] = useState<File | null>(null);
  const [fileName, setFileName] = useState<string>('');
  const [uploading, setUploading] = useState<boolean>(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [page, setPage] = useState<number>(1);
  const [totalPages, setTotalPages] = useState<number>(1);
  const [totalCount, setTotalCount] = useState<number>(0);
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<boolean>(false);

  // ---------- API Fetchers ----------
  const fetchDocuments = useCallback(async (): Promise<void> => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const params = new URLSearchParams({
        companyId,
        page: String(page),
        limit: '20',
      });
      if (searchTerm.trim()) params.set('search', searchTerm.trim());
      const res = await fetch(`${apiBaseUrl}/admin/documents?${params.toString()}`, {
        method: 'GET',
        credentials: 'include',
      });
      const resJson = await res.json();
      if (!res.ok) {
        throw new Error(resJson?.message || resJson?.error || 'Failed to load documents');
      }
      const docsList: DocumentItem[] = Array.isArray(resJson) ? resJson : resJson?.data?.data || resJson?.data || [];
      setDocuments(docsList);
      setTotalPages(resJson?.data?.meta?.totalPages || 1);
      setTotalCount(resJson?.data?.meta?.total ?? docsList.length);
    } catch (error: any) {
      setErrorMsg(error?.message || 'Failed to load documents');
    } finally {
      setLoading(false);
    }
  }, [companyId, page, searchTerm]);

  useEffect(() => {
    fetchDocuments();
  }, [fetchDocuments]);

  // ---------- Handlers ----------
  const handleUpload = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!fileToUpload) return;

    setUploading(true);
    setUploadError(null);

    try {
      const uploadedUrl = await uploadMediaFile(fileToUpload, 'document', companyId);

      const newDocumentData: UploadPayload = {
        name: fileName || fileToUpload.name,
        fileUrl: uploadedUrl,
        mimeType: fileToUpload.type || 'application/octet-stream',
        fileSize: fileToUpload.size,
        uploaderId: userId,
        companyId: companyId,
      };

      const res = await fetch(`${apiBaseUrl}/admin/documents`, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(newDocumentData),
      });

      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        throw new Error(errJson?.message || 'Failed to save document metadata');
      }

      await fetchDocuments();
      setShowModal(false);
      setFileToUpload(null);
      setFileName('');
    } catch (error: any) {
      setUploadError(error?.message || 'Document upload failed');
    } finally {
      setUploading(false);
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
    const res = await fetch(`${apiBaseUrl}/admin/documents/${deleteTargetId}`, {
      method: 'DELETE',
      credentials: 'include',
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err?.message || err?.error || 'Failed to delete document');
    }
    setDeleteTargetId(null);
    await fetchDocuments();
  } catch (error: any) {
    setErrorMsg(error?.message || 'Failed to delete document');
  } finally {
    setDeleting(false);
  }
};

// ---------- Search Filter ----------
const filteredDocuments = useMemo(() => {
  if (!documents || documents.length === 0) return [];
  if (!searchTerm.trim()) return documents;

  const term = searchTerm.toLowerCase();
  return documents.filter((doc) => doc.name.toLowerCase().includes(term));
}, [documents, searchTerm]);

return (
  <motion.div
    initial={{ opacity: 0, y: 20 }}
    animate={{ opacity: 1, y: 0 }}
    transition={{ duration: 0.5 }}
    className="p-6 md:p-10 bg-slate-50 dark:bg-gray-900 min-h-screen text-slate-900 dark:text-gray-100"
  >
    <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-8">
      <div>
        <h1 className="text-3xl md:text-4xl font-extrabold text-blue-400 mb-2">
          Document Library
        </h1>
        <p className="text-slate-500 dark:text-gray-400">Manage and access all your company's documents.</p>
      </div>
      <button
        onClick={() => setShowModal(true)}
        className="mt-4 md:mt-0 bg-blue-600 hover:bg-blue-700 text-white font-semibold py-3 px-6 rounded-full transition-all duration-300 transform hover:scale-105 flex items-center shadow-lg"
      >
        <PlusCircleIcon className="h-5 w-5 mr-2" /> Upload New Document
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
        placeholder="Search documents by name..."
        className="w-full bg-white dark:bg-gray-800 border border-slate-200 dark:border-gray-700 rounded-full py-3 pl-12 pr-4 text-slate-800 dark:text-gray-200 placeholder-slate-400 dark:placeholder-gray-500 focus:outline-none focus:border-blue-500 transition-colors"
        value={searchTerm}
        onChange={(e) => {
          setSearchTerm(e.target.value);
          setPage(1);
        }}
      />
      <MagnifyingGlassIcon className="absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 text-gray-500" />
    </div>

    {loading ? (
      <div className="text-center text-slate-500 dark:text-gray-400 py-10">Loading documents...</div>
    ) : (
      <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-xl overflow-hidden border border-slate-200 dark:border-gray-700">
        {/* Table View for larger screens */}
        <div className="hidden md:block">
          <table className="min-w-full divide-y divide-slate-200 dark:divide-gray-700">
            <thead className="bg-slate-100 dark:bg-gray-700">
              <tr>
                <th scope="col" className="px-6 py-4 text-left text-xs font-semibold text-slate-500 dark:text-gray-400 uppercase tracking-wider">
                  Name
                </th>
                <th scope="col" className="px-6 py-4 text-left text-xs font-semibold text-slate-500 dark:text-gray-400 uppercase tracking-wider">
                  Type
                </th>
                <th scope="col" className="px-6 py-4 text-left text-xs font-semibold text-slate-500 dark:text-gray-400 uppercase tracking-wider">
                  Size
                </th>
                <th scope="col" className="px-6 py-4 text-left text-xs font-semibold text-slate-500 dark:text-gray-400 uppercase tracking-wider">
                  Upload Date
                </th>
                <th scope="col" className="px-6 py-4 text-left text-xs font-semibold text-slate-500 dark:text-gray-400 uppercase tracking-wider">
                  Uploader
                </th>
                <th scope="col" className="px-6 py-4 text-right text-xs font-semibold text-slate-500 dark:text-gray-400 uppercase tracking-wider">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-gray-700">
              <AnimatePresence>
                {filteredDocuments.map((doc) => (
                  <motion.tr
                    key={doc.id}
                    initial={{ opacity: 0, x: -20 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: 20 }}
                    transition={{ duration: 0.3 }}
                    className="hover:bg-slate-100 dark:hover:bg-gray-700/50 transition-colors"
                  >
                    <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-slate-900 dark:text-white">
                      {doc.name}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-700 dark:text-gray-300">
                      {doc.mimeType}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-700 dark:text-gray-300">
                      {formatFileSize(doc.fileSize)}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-700 dark:text-gray-300">
                      {new Date(doc.createdAt).toLocaleDateString()}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-700 dark:text-gray-300">
                      {doc.uploader?.name || 'N/A'}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                      <div className="flex justify-end space-x-3">
                        <motion.a
                          href={doc.viewUrl || `${apiBaseUrl}/admin/documents/${doc.id}/download?mode=view`}
                          target="_blank"
                          rel="noopener noreferrer"
                          whileHover={{ scale: 1.1 }}
                          whileTap={{ scale: 0.95 }}
                          className="text-blue-400 hover:text-blue-300 transition-colors"
                          title="View via authenticated signed URL"
                        >
                          <EyeIcon className="h-5 w-5" />
                        </motion.a>
                        <motion.a
                          href={doc.downloadUrl || `${apiBaseUrl}/admin/documents/${doc.id}/download?mode=download`}
                          whileHover={{ scale: 1.1 }}
                          whileTap={{ scale: 0.95 }}
                          className="text-green-400 hover:text-green-300 transition-colors"
                          title="Download via authenticated signed URL"
                        >
                          <ArrowDownTrayIcon className="h-5 w-5" />
                        </motion.a>
                        <motion.button
                          whileHover={{ scale: 1.1 }}
                          whileTap={{ scale: 0.95 }}
                          className="text-red-400 hover:text-red-300 transition-colors"
                          onClick={() => handleDelete(doc.id)}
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

        {/* Card View for mobile screens */}
        <div className="md:hidden p-4 space-y-4">
          <AnimatePresence>
            {filteredDocuments.map((doc) => (
              <motion.div
                key={doc.id}
                initial={{ opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 20 }}
                transition={{ duration: 0.3 }}
                className="bg-slate-100 dark:bg-gray-700 rounded-lg p-4 shadow-md flex justify-between items-center"
              >
                <div className="flex-1 min-w-0">
                  <div className="flex items-center mb-1">
                    <DocumentIcon className="h-5 w-5 text-slate-500 dark:text-gray-400 mr-2 flex-shrink-0" />
                    <h4 className="text-lg font-bold text-slate-900 dark:text-white truncate">{doc.name}</h4>
                  </div>
                  <p className="text-slate-500 dark:text-gray-400 text-sm truncate">
                    Size: {formatFileSize(doc.fileSize)}
                  </p>
                  <p className="text-slate-500 dark:text-gray-400 text-xs">
                    Uploaded: {new Date(doc.createdAt).toLocaleDateString()}
                  </p>
                  <p className="text-slate-500 dark:text-gray-400 text-xs">
                    Uploader: {doc.uploader?.name || 'N/A'}
                  </p>
                </div>
                <div className="flex-shrink-0 flex space-x-2 ml-4">
                  <motion.a
                    href={doc.viewUrl || `${apiBaseUrl}/admin/documents/${doc.id}/download?mode=view`}
                    target="_blank"
                    rel="noopener noreferrer"
                    whileHover={{ scale: 1.1 }}
                    whileTap={{ scale: 0.95 }}
                    className="p-2 rounded-full bg-slate-200 dark:bg-gray-600 text-blue-600 dark:text-blue-400 hover:opacity-80 transition-colors"
                  >
                    <EyeIcon className="h-5 w-5" />
                  </motion.a>
                  <motion.a
                    href={doc.downloadUrl || `${apiBaseUrl}/admin/documents/${doc.id}/download?mode=download`}
                    whileHover={{ scale: 1.1 }}
                    whileTap={{ scale: 0.95 }}
                    className="p-2 rounded-full bg-slate-200 dark:bg-gray-600 text-emerald-600 dark:text-green-400 hover:opacity-80 transition-colors"
                  >
                    <ArrowDownTrayIcon className="h-5 w-5" />
                  </motion.a>
                  <motion.button
                    whileHover={{ scale: 1.1 }}
                    whileTap={{ scale: 0.95 }}
                    className="p-2 rounded-full bg-gray-600 text-red-400 hover:text-red-300 transition-colors"
                    onClick={() => handleDelete(doc.id)}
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

    <div className="mt-4 flex items-center justify-between text-xs text-slate-500 dark:text-gray-400">
      <span>Showing page {page} of {totalPages} ({totalCount} total)</span>
      <div className="flex gap-2">
        <button
          type="button"
          disabled={page <= 1}
          onClick={() => setPage((p) => Math.max(1, p - 1))}
          className="px-3 py-1.5 rounded-lg bg-white dark:bg-gray-800 border border-slate-200 dark:border-gray-700 disabled:opacity-40 font-semibold"
        >
          Previous
        </button>
        <button
          type="button"
          disabled={page >= totalPages}
          onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
          className="px-3 py-1.5 rounded-lg bg-white dark:bg-gray-800 border border-slate-200 dark:border-gray-700 disabled:opacity-40 font-semibold"
        >
          Next
        </button>
      </div>
    </div>

    {/* Modal for Uploading New Document */}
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
              <h2 className="text-2xl font-bold text-blue-400">Upload New Document</h2>
              <button
                onClick={() => setShowModal(false)}
                className="p-1 rounded-full hover:bg-slate-200 dark:hover:bg-gray-700 transition-colors"
              >
                <XMarkIcon className="h-6 w-6 text-slate-500 dark:text-gray-400 hover:text-white" />
              </button>
            </div>
            <form onSubmit={handleUpload} className="space-y-4">
              <div>
                <label htmlFor="file" className="block text-sm font-medium text-slate-500 dark:text-gray-400">
                  Choose File
                </label>
                <input
                  type="file"
                  id="file"
                  onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
                    const file = e.target.files?.[0] ?? null;
                    setFileToUpload(file);
                  }}
                  className="mt-1 block w-full text-sm text-slate-700 dark:text-gray-300 file:mr-4 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-sm file:font-semibold file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100"
                  required
                />
              </div>
              {fileToUpload && (
                <div>
                  <label htmlFor="fileName" className="block text-sm font-medium text-slate-500 dark:text-gray-400">
                    Document Name (Optional)
                  </label>
                  <input
                    type="text"
                    id="fileName"
                    value={fileName}
                    onChange={(e) => setFileName(e.target.value)}
                    placeholder={fileToUpload.name}
                    className="mt-1 block w-full rounded-md bg-slate-100 dark:bg-gray-700 border-slate-300 dark:border-gray-600 text-slate-900 dark:text-white shadow-sm focus:border-blue-500 focus:ring-blue-500 sm:text-sm"
                  />
                </div>
              )}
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
                  className="px-4 py-2 text-sm font-medium rounded-md bg-blue-600 text-white hover:bg-blue-700 transition-colors disabled:bg-blue-400"
                  disabled={!fileToUpload}
                >
                  Upload Document
                </button>
              </div>
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>

    <ConfirmDialog
      open={Boolean(deleteTargetId)}
      title="Delete Document"
      message="Are you sure you want to permanently delete this document from the vault? This action cannot be undone."
      confirmLabel="Delete Document"
      loading={deleting}
      onConfirm={confirmDelete}
      onCancel={() => setDeleteTargetId(null)}
    />
  </motion.div>
);
}