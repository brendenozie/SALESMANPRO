// app/admin/[adminSlug]/videos/VideoGalleryClient.tsx
"use client";

import React, { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { PlusIcon, PencilIcon, TrashIcon, FilmIcon, ArrowPathIcon, XMarkIcon } from '@heroicons/react/24/solid';
import Image, { ImageLoaderProps } from 'next/image';
import Link from 'next/link';
import { uploadMediaFile } from '@/lib/media/uploadClient';

const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL || "/api";

// --- Type Definitions ---
interface Video {
  id: string;
  url: string;
  thumbnailUrl: string;
  duration: string;
  status: 'PROCESSING' | 'READY' | 'ERROR';
}

interface VideoAlbum {
  id: string;
  title: string;
  description: string;
  videos: Video[];
}

interface VideoGalleryClientProps {
  companyId: string;
  slug?: string;
}

interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  size?: 'sm' | 'md' | 'lg' | 'xl';
}

interface VideoAlbumFormProps {
  album?: Omit<VideoAlbum, 'videos'>;
  onSubmit: (albumData: Omit<VideoAlbum, 'id' | 'videos'>, files?: File[]) => Promise<void>;
  onCancel: () => void;
  isSubmitting: boolean;
}

interface DeleteConfirmationModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => Promise<void>;
  item: VideoAlbum | Video | null;
  isSubmitting: boolean;
  isAlbum: boolean;
}

interface VideoAlbumCardProps {
  album: VideoAlbum;
  onEdit: (album: VideoAlbum) => void;
  onDelete: (album: VideoAlbum) => void;
  onViewAlbum: (album: VideoAlbum) => void;
}

interface ViewAlbumModalProps {
  isOpen: boolean;
  onClose: () => void;
  album: VideoAlbum | null;
  onVideoDelete: (video: Video) => void;
}

const AdminLayout: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 p-8 font-['Inter']">
    <div className="max-w-7xl mx-auto">
      {children}
    </div>
  </div>
);

const loader = ({ src, width, quality }: ImageLoaderProps) => `${src}?w=${width}&q=${quality || 75}`;

const Modal: React.FC<ModalProps> = ({ isOpen, onClose, title, children, size = 'md' }) => {
  if (!isOpen) return null;
  
  const sizeClasses = {
    sm: 'max-w-xl',
    md: 'max-w-3xl',
    lg: 'max-w-5xl',
    xl: 'max-w-7xl'
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black bg-opacity-75 flex items-center justify-center p-4 backdrop-blur-sm">
      <motion.div
        initial={{ scale: 0.9, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        exit={{ scale: 0.9, opacity: 0 }}
        className={`relative bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl w-full ${sizeClasses[size]} p-8 transform-gpu`}
      >
        <div className="flex justify-between items-center pb-4 border-b border-slate-200 dark:border-slate-700 mb-6">
          <h3 className="text-3xl font-extrabold text-slate-900 dark:text-white">{title}</h3>
          <button onClick={onClose} className="text-slate-500 dark:text-slate-400 hover:text-white transition-colors p-2 rounded-full hover:bg-slate-100 dark:bg-slate-800">
            <XMarkIcon className="h-6 w-6" />
          </button>
        </div>
        {children}
      </motion.div>
    </div>
  );
};

const VideoAlbumForm: React.FC<VideoAlbumFormProps> = ({ album, onSubmit, onCancel, isSubmitting }) => {
  const [form, setForm] = useState<Omit<VideoAlbum, 'videos'>>(album || { title: '', description: '', id: '' });
  const [files, setFiles] = useState<File[]>([]);
  const isEditing = !!album;

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setForm(prev => ({ ...prev, [name]: value }));
  };
  
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      setFiles(Array.from(e.target.files));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isEditing) {
      await onSubmit(form);
    } else {
      await onSubmit(form, files);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div>
        <label htmlFor="title" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Album Title</label>
        <input
          type="text"
          id="title"
          name="title"
          value={form.title}
          onChange={handleChange}
          required
          className="mt-1 block w-full rounded-xl bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-white shadow-sm focus:border-teal-500 focus:ring-teal-500 p-3 transition-colors"
        />
      </div>
      <div>
        <label htmlFor="description" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Description</label>
        <textarea
          id="description"
          name="description"
          value={form.description}
          onChange={handleChange}
          rows={3}
          className="mt-1 block w-full rounded-xl bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-white shadow-sm focus:border-teal-500 focus:ring-teal-500 p-3 transition-colors"
        />
      </div>
      {!isEditing && (
        <div>
          <label htmlFor="files" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">Videos (Select one or more)</label>
          <input
            type="file"
            id="files"
            name="files"
            onChange={handleFileChange}
            multiple
            required
            className="mt-1 block w-full text-sm text-slate-500 dark:text-slate-400 file:mr-4 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-sm file:font-semibold file:bg-teal-50 file:text-teal-700 hover:file:bg-teal-100 transition-colors"
          />
        </div>
      )}
      <div className="flex justify-end space-x-4 mt-8">
        <button
          type="button"
          onClick={onCancel}
          className="px-6 py-3 rounded-full bg-slate-200 dark:bg-slate-700 text-white hover:bg-gray-600 transition-colors font-semibold"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={isSubmitting || (!isEditing && files.length === 0)}
          className={`px-6 py-3 rounded-full font-semibold transition-colors ${
            isSubmitting ? 'bg-teal-800 text-slate-500 dark:text-slate-400 cursor-not-allowed' : 'bg-teal-600 hover:bg-teal-700 text-white'
          }`}
        >
          {isSubmitting ? 'Saving...' : 'Save'}
        </button>
      </div>
    </form>
  );
};

const DeleteConfirmationModal: React.FC<DeleteConfirmationModalProps> = ({ isOpen, onClose, onConfirm, item, isSubmitting, isAlbum }) => {
  if (!isOpen) return null;

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Confirm Deletion">
      <p className="text-slate-700 dark:text-slate-300 mb-6 text-lg">
        Are you sure you want to delete this {isAlbum ? 'album' : 'video'}{isAlbum ? ' and all its contents' : ''}? This action cannot be undone.
        <br />
        <strong className="text-white mt-2 block">"{item && 'title' in item ? item.title : 'Selected video'}"</strong>
      </p>
      <div className="flex justify-end space-x-4">
        <button
          onClick={onClose}
          className="px-6 py-3 rounded-full bg-slate-200 dark:bg-slate-700 text-white hover:bg-gray-600 transition-colors font-semibold"
        >
          Cancel
        </button>
        <button
          onClick={onConfirm}
          disabled={isSubmitting}
          className={`px-6 py-3 rounded-full font-semibold transition-colors ${
            isSubmitting ? 'bg-red-800 text-slate-500 dark:text-slate-400 cursor-not-allowed' : 'bg-red-600 hover:bg-red-700 text-white'
          }`}
        >
          {isSubmitting ? 'Deleting...' : 'Delete'}
        </button>
      </div>
    </Modal>
  );
};

const VideoAlbumCard: React.FC<VideoAlbumCardProps> = ({ album, onEdit, onDelete, onViewAlbum }) => {
  const coverImage = album.videos?.[0]?.thumbnailUrl || 'https://placehold.co/800x600/1e293b/d1d5db?text=No+Videos';
  
  return (
    <motion.div
      layout
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.95 }}
      transition={{ duration: 0.3 }}
      className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-xl overflow-hidden relative group transform hover:scale-105 transition-transform duration-300 ease-in-out"
    >
      <div className="relative w-full h-56 cursor-pointer" onClick={() => onViewAlbum(album)}>
        <Image 
          src={coverImage} 
          alt={album.title} 
          fill 
          className="object-cover transition-opacity duration-300 group-hover:opacity-60"
          loader={loader}
        />
        <div className="absolute inset-0 bg-black bg-opacity-50 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity duration-300">
          <span className="text-slate-900 dark:text-white text-lg font-bold">View Album ({album.videos?.length || 0})</span>
        </div>
        <div className="absolute top-4 right-4 flex space-x-2 opacity-0 group-hover:opacity-100 transition-opacity duration-300">
          <motion.button
            onClick={(e: React.MouseEvent) => { e.stopPropagation(); onEdit(album); }}
            className="p-2 rounded-full bg-white dark:bg-slate-900/70 backdrop-blur-sm text-indigo-400 hover:bg-indigo-900/50 transition-colors"
            whileHover={{ scale: 1.1 }}
            whileTap={{ scale: 0.9 }}
            aria-label={`Edit ${album.title}`}
          >
            <PencilIcon className="h-5 w-5" />
          </motion.button>
          <motion.button
            onClick={(e: React.MouseEvent) => { e.stopPropagation(); onDelete(album); }}
            className="p-2 rounded-full bg-white dark:bg-slate-900/70 backdrop-blur-sm text-red-400 hover:bg-red-900/50 transition-colors"
            whileHover={{ scale: 1.1 }}
            whileTap={{ scale: 0.9 }}
            aria-label={`Delete ${album.title}`}
          >
            <TrashIcon className="h-5 w-5" />
          </motion.button>
        </div>
      </div>
      <div className="p-6">
        <h3 className="text-xl font-bold text-slate-900 dark:text-white mb-2">{album.title}</h3>
        <p className="text-sm text-slate-500 dark:text-slate-400 line-clamp-2">{album.description}</p>
      </div>
    </motion.div>
  );
};

const ViewAlbumModal: React.FC<ViewAlbumModalProps> = ({ isOpen, onClose, album, onVideoDelete }) => {
  if (!isOpen || !album) return null;
  
  return (
    <Modal isOpen={isOpen} onClose={onClose} title={album.title} size="lg">
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {album.videos?.map(video => (
          <div key={video.id} className="relative group overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800">
            <video
              src={video.url}
              controls
              poster={video.thumbnailUrl}
              className="w-full h-full object-cover"
            />
            <div className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 transition-opacity duration-300">
              <motion.button
                onClick={() => onVideoDelete(video)}
                className="p-2 rounded-full bg-white dark:bg-slate-900/70 backdrop-blur-sm text-red-400 hover:bg-red-900/50 transition-colors"
                whileHover={{ scale: 1.1 }}
                whileTap={{ scale: 0.9 }}
                aria-label="Delete Video"
              >
                <TrashIcon className="h-4 w-4" />
              </motion.button>
            </div>
          </div>
        ))}
      </div>
    </Modal>
  );
};

export default function VideoGalleryClient({ companyId, slug }: VideoGalleryClientProps) {
  const [videoAlbums, setVideoAlbums] = useState<VideoAlbum[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [isUploadModalOpen, setIsUploadModalOpen] = useState<boolean>(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState<boolean>(false);
  const [isAlbumDeleteModalOpen, setIsAlbumDeleteModalOpen] = useState<boolean>(false);
  const [isVideoDeleteModalOpen, setIsVideoDeleteModalOpen] = useState<boolean>(false);
  const [selectedAlbum, setSelectedAlbum] = useState<VideoAlbum | null>(null);
  const [selectedVideo, setSelectedVideo] = useState<Video | null>(null);

  const fetchVideoAlbums = useCallback(async () => {
    setIsLoading(true);
    try {
      const response = await fetch(`${apiBaseUrl}/admin/video-albums?companyId=${companyId}`, {
        method: 'GET',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
      });
      if (!response.ok) {
        throw new Error('Failed to fetch video albums');
      }
      const fetchedAlbums: VideoAlbum[] = (await response.json()).data || [];
      setVideoAlbums(fetchedAlbums);
    } catch {
      setVideoAlbums([]);
    } finally {
      setIsLoading(false);
    }
  }, [companyId]);

  useEffect(() => {
    if (companyId) {
      fetchVideoAlbums();
    }
  }, [companyId, fetchVideoAlbums]);

  const handleUploadAlbum = () => {
    setSelectedAlbum(null);
    setIsUploadModalOpen(true);
  };

  const handleAddVideoAlbum = async (albumData: Omit<VideoAlbum, 'id' | 'videos'>, files?: File[]) => {
    if (!files || files.length === 0) return;
    setIsSubmitting(true);
    try {
      const videoDetails = [];
      for (const file of files) {
        const uploadedUrl = await uploadMediaFile(file, "video", companyId);
        videoDetails.push({
          url: uploadedUrl,
          thumbnailUrl: uploadedUrl, // Default poster is the video URL or frame
          duration: '60',
          status: 'READY' as const,
        });
      }
      
      const response = await fetch(`${apiBaseUrl}/admin/video-albums`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ ...albumData, videoDetails, companyId }),
      });

      if (!response.ok) {
        const errData = await response.json().catch(() => ({}));
        throw new Error(errData.error || 'Failed to add video album');
      }
      const resJson = await response.json();
      const addedAlbum: VideoAlbum = resJson.data || resJson;
      setVideoAlbums(prev => [...prev, addedAlbum]);
      setIsUploadModalOpen(false);
    } catch (err: any) {
      console.error("Error creating video album:", err);
      alert(err.message || 'Error uploading videos to album');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleEditAlbum = (album: VideoAlbum) => {
    setSelectedAlbum(album);
    setIsEditModalOpen(true);
  };

  const handleUpdateVideoAlbum = async (updatedAlbumData: Omit<VideoAlbum, 'id' | 'videos'>) => {
    if (!selectedAlbum) return;
    setIsSubmitting(true);
    try {
      const response = await fetch(`${apiBaseUrl}/admin/video-albums/${selectedAlbum.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(updatedAlbumData),
      });

      if (!response.ok) {
        throw new Error('Failed to update video album');
      }
      const updatedAlbum: VideoAlbum = (await response.json()).data;
      setVideoAlbums(prev => prev.map(a => a.id === updatedAlbum.id ? updatedAlbum : a));
      setIsEditModalOpen(false);
    } catch {
      // Handle error
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteAlbum = (album: VideoAlbum) => {
    setSelectedAlbum(album);
    setIsAlbumDeleteModalOpen(true);
  };
  
  const handleConfirmDeleteAlbum = async () => {
    if (!selectedAlbum) return;
    setIsSubmitting(true);
    try {
      const response = await fetch(`${apiBaseUrl}/admin/video-albums/${selectedAlbum.id}`, {
        method: 'DELETE',
        credentials: 'include',
      });

      if (!response.ok) {
        throw new Error('Failed to delete video album');
      }

      setVideoAlbums(prev => prev.filter(a => a.id !== selectedAlbum.id));
      setIsAlbumDeleteModalOpen(false);
      setSelectedAlbum(null);
    } catch {
      // Handle error
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleViewAlbum = (album: VideoAlbum) => {
    setSelectedAlbum(album);
  };
  
  const handleCloseViewAlbumModal = () => {
    setSelectedAlbum(null);
  };

  const handleDeleteVideo = (video: Video) => {
    setSelectedVideo(video);
    setIsVideoDeleteModalOpen(true);
  };
  
  const handleConfirmDeleteVideo = async () => {
    if (!selectedVideo || !selectedAlbum) return;
    setIsSubmitting(true);
    try {
      const response = await fetch(`${apiBaseUrl}/admin/videos/${selectedVideo.id}`, {
        method: 'DELETE',
        credentials: 'include',
      });

      if (!response.ok) {
        throw new Error('Failed to delete video');
      }

      setVideoAlbums(prev =>
        prev.map(album => ({
          ...album,
          videos: album.videos.filter(v => v.id !== selectedVideo.id)
        }))
      );
      setIsVideoDeleteModalOpen(false);
      setSelectedVideo(null);
    } catch {
      // Handle error
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <AdminLayout>
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-12">
        <h1 className="text-4xl md:text-5xl font-extrabold text-slate-900 dark:text-white leading-tight mb-4 sm:mb-0">
          Video <span className="bg-clip-text text-transparent bg-gradient-to-r from-teal-400 to-cyan-600">Gallery</span>
        </h1>
        <div className="flex flex-wrap gap-3">
          {slug && (
            <Link
              href={`/site/${slug}/media/products`}
              target="_blank"
              className="inline-flex items-center px-5 py-3 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold rounded-full shadow-lg transition-colors duration-200 hover:bg-slate-200 dark:hover:bg-slate-700"
            >
              View on Storefront
            </Link>
          )}
          <motion.button
            onClick={fetchVideoAlbums}
            className="inline-flex items-center px-6 py-3 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold rounded-full shadow-lg transition-colors duration-200 focus:outline-none focus:ring-4 focus:ring-gray-700/50 hover:bg-slate-200 dark:bg-slate-700"
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
          >
            <ArrowPathIcon className="h-5 w-5 mr-2" /> Refresh
          </motion.button>
          <motion.button
            onClick={handleUploadAlbum}
            className="inline-flex items-center px-8 py-3 bg-teal-600 hover:bg-teal-700 text-white font-bold rounded-full shadow-lg transition-colors duration-200 focus:outline-none focus:ring-4 focus:ring-teal-500/50"
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
          >
            <PlusIcon className="h-5 w-5 mr-2" /> Create New Album
          </motion.button>
        </div>
      </div>

      <div className="bg-white dark:bg-slate-900 rounded-3xl shadow-2xl p-6">
        {isLoading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
            {[...Array(8)].map((_, index) => (
              <div key={index} className="bg-slate-100 dark:bg-slate-800 rounded-3xl animate-pulse h-64"></div>
            ))}
          </div>
        ) : videoAlbums.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-64 text-center">
            <FilmIcon className="h-24 w-24 text-gray-700 mb-4" />
            <h2 className="text-2xl text-slate-500 dark:text-slate-400 font-semibold mb-2">Your video gallery is empty.</h2>
            <p className="text-gray-500">Upload your first album to get started!</p>
          </div>
        ) : (
          <motion.div
            layout
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6"
          >
            <AnimatePresence>
              {videoAlbums.map((album) => (
                <VideoAlbumCard
                  key={album.id}
                  album={album}
                  onEdit={handleEditAlbum}
                  onDelete={handleDeleteAlbum}
                  onViewAlbum={handleViewAlbum}
                />
              ))}
            </AnimatePresence>
          </motion.div>
        )}
      </div>

      <AnimatePresence>
        <Modal isOpen={isUploadModalOpen} onClose={() => setIsUploadModalOpen(false)} title="Create New Album">
          <VideoAlbumForm onSubmit={handleAddVideoAlbum} onCancel={() => setIsUploadModalOpen(false)} isSubmitting={isSubmitting} />
        </Modal>
        <Modal isOpen={isEditModalOpen} onClose={() => setIsEditModalOpen(false)} title="Edit Album Details">
          <VideoAlbumForm album={selectedAlbum || undefined} onSubmit={(data) => handleUpdateVideoAlbum(data as Omit<VideoAlbum, 'id' | 'videos'>)} onCancel={() => setIsEditModalOpen(false)} isSubmitting={isSubmitting} />
        </Modal>
        <DeleteConfirmationModal 
          isOpen={isAlbumDeleteModalOpen} 
          onClose={() => setIsAlbumDeleteModalOpen(false)} 
          onConfirm={handleConfirmDeleteAlbum} 
          item={selectedAlbum} 
          isSubmitting={isSubmitting}
          isAlbum={true}
        />
        <ViewAlbumModal 
          isOpen={!!selectedAlbum && !isEditModalOpen && !isAlbumDeleteModalOpen} 
          onClose={handleCloseViewAlbumModal} 
          album={selectedAlbum} 
          onVideoDelete={handleDeleteVideo}
        />
        <DeleteConfirmationModal 
          isOpen={isVideoDeleteModalOpen} 
          onClose={() => setIsVideoDeleteModalOpen(false)} 
          onConfirm={handleConfirmDeleteVideo} 
          item={selectedVideo} 
          isSubmitting={isSubmitting}
          isAlbum={false}
        />
      </AnimatePresence>
    </AdminLayout>
  );
}