'use client';

import React, { useState, useMemo, useCallback, useRef } from 'react';
import Link from 'next/link';
import {
  PuzzlePieceIcon,
  PlusIcon,
  PencilSquareIcon,
  TrashIcon,
  MagnifyingGlassIcon,
  PlayIcon,
  CheckCircleIcon,
  XCircleIcon,
  ArrowTopRightOnSquareIcon,
} from '@heroicons/react/24/outline';
import { clientFetchJson } from '@/lib/api/clientFetch';
import {
  formatTimeSec,
  formatTimeShort,
  getYouTubeEmbedUrl,
  isVideoSource,
  parseLyricsInput,
  TimedLyric,
} from '@/lib/school/lyricsUtils';

export interface ActivityTypeItem {
  id: string;
  name: string;
  slug: string;
  description?: string | null;
  icon?: string | null;
  color?: string | null;
  ageMin?: number | null;
  ageMax?: number | null;
  _count?: { activities: number };
}

export interface ActivityItem {
  id: string;
  title: string;
  description?: string | null;
  instructions?: string | null;
  activityTypeId: string;
  activityType?: {
    id: string;
    name: string;
    slug: string;
    icon?: string | null;
    color?: string | null;
  };
  durationMin?: number | null;
  points?: number | null;
  isPublished: boolean;
  ageGroup?: string | null;
  tags: string[];
  content?: any;
  mediaAsset?: { id: string; url: string; type?: string } | null;
  createdAt: string;
  _count?: {
    assignments?: number;
  };
}

interface AdminActivitiesClientProps {
  initialActivities: ActivityItem[];
  activityTypes: ActivityTypeItem[];
  companyId: string;
  schoolSlug: string;
  initialTypeFilter?: string;
}

export default function AdminActivitiesClient({
  initialActivities,
  activityTypes,
  companyId,
  schoolSlug,
  initialTypeFilter = 'ALL',
}: AdminActivitiesClientProps) {
  const [activities, setActivities] = useState<ActivityItem[]>(initialActivities);
  const [types, setTypes] = useState<ActivityTypeItem[]>(activityTypes);
  const [selectedType, setSelectedType] = useState<string>(initialTypeFilter);
  const [searchTerm, setSearchTerm] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Modal State
  const [showModal, setShowModal] = useState(false);
  const [editingActivity, setEditingActivity] = useState<ActivityItem | null>(null);
  const [formTitle, setFormTitle] = useState('');
  const [formDescription, setFormDescription] = useState('');
  const [formInstructions, setFormInstructions] = useState('');
  const [formTypeId, setFormTypeId] = useState('');
  const [formDuration, setFormDuration] = useState('15');
  const [formPoints, setFormPoints] = useState('10');
  const [formAgeGroup, setFormAgeGroup] = useState('EARLY_YEARS');
  const [formIsPublished, setFormIsPublished] = useState(true);

  // Sing-Along & Video Media Studio State
  const [formMediaType, setFormMediaType] = useState<'audio' | 'video'>('audio');
  const [formMediaUrl, setFormMediaUrl] = useState('');
  const [formLyricsText, setFormLyricsText] = useState('');
  const [lyricsSyncMode, setLyricsSyncMode] = useState<'plain' | 'timed'>('plain');
  const [formTimedLyrics, setFormTimedLyrics] = useState<TimedLyric[]>([]);

  // Word-to-Image Matching Puzzle State
  const [formMatchPairs, setFormMatchPairs] = useState<Array<{ id: string; word: string; image: string; imageUrl?: string }>>([
    { id: '1', word: 'Lion', image: '🦁' },
    { id: '2', word: 'Elephant', image: '🐘' },
    { id: '3', word: 'Apple', image: '🍎' },
    { id: '4', word: 'Sun', image: '☀️' },
  ]);
  const [syncLineIndex, setSyncLineIndex] = useState(0);
  const [previewCurrentTime, setPreviewCurrentTime] = useState(0);
  const [previewDuration, setPreviewDuration] = useState(0);
  const [isPreviewPlaying, setIsPreviewPlaying] = useState(false);
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);
  const previewVideoRef = useRef<HTMLVideoElement | null>(null);

  const refreshActivities = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const typeParam = selectedType && selectedType !== 'ALL' ? `&type=${encodeURIComponent(selectedType)}` : '';
      const res = await clientFetchJson<any>(
        `/api/admin/activities?companyId=${encodeURIComponent(companyId)}${typeParam}`
      );
      if (res.success && res.data) {
        if (Array.isArray(res.data)) {
          setActivities(res.data);
        } else if (Array.isArray(res.data.activities)) {
          setActivities(res.data.activities);
        }
      } else {
        setError(res.message || 'Failed to refresh activities');
      }
    } catch (err: any) {
      setError(err.message || 'Error refreshing activities');
    } finally {
      setIsLoading(false);
    }
  }, [companyId, selectedType]);

  const filteredActivities = useMemo(() => {
    return activities.filter((a) => {
      const matchesSearch =
        a.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
        (a.description || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
        (a.activityType?.name || '').toLowerCase().includes(searchTerm.toLowerCase());

      const matchesType =
        selectedType === 'ALL' ||
        a.activityTypeId === selectedType ||
        a.activityType?.slug === selectedType;

      return matchesSearch && matchesType;
    });
  }, [activities, searchTerm, selectedType]);

  const openCreateModal = () => {
    setEditingActivity(null);
    setFormTitle('');
    setFormDescription('');
    setFormInstructions('');
    setFormTypeId(types[0]?.id || '');
    setFormDuration('15');
    setFormPoints('10');
    setFormAgeGroup('EARLY_YEARS');
    setFormIsPublished(true);
    setFormMediaType('audio');
    setFormMediaUrl('');
    setFormLyricsText('');
    setFormTimedLyrics([]);
    setLyricsSyncMode('plain');
    setFormMatchPairs([
      { id: '1', word: 'Lion', image: '🦁' },
      { id: '2', word: 'Elephant', image: '🐘' },
      { id: '3', word: 'Apple', image: '🍎' },
      { id: '4', word: 'Sun', image: '☀️' },
    ]);

    setSyncLineIndex(0);
    setPreviewCurrentTime(0);
    setIsPreviewPlaying(false);
    setShowModal(true);
  };

  const openEditModal = (activity: ActivityItem) => {
    setEditingActivity(activity);
    setFormTitle(activity.title);
    setFormDescription(activity.description || '');
    setFormInstructions(activity.instructions || '');
    setFormTypeId(activity.activityTypeId);
    setFormDuration(activity.durationMin?.toString() || '15');
    setFormPoints(activity.points?.toString() || '10');
    setFormAgeGroup(activity.ageGroup || 'EARLY_YEARS');
    setFormIsPublished(activity.isPublished);

    const content = (activity as any).content || {};
    const mediaUrl = content.videoUrl || content.audioUrl || activity.mediaAsset?.url || '';
    setFormMediaUrl(mediaUrl);
    setFormMediaType(content.mediaType || (content.videoUrl ? 'video' : 'audio'));

    if (Array.isArray(content.timedLyrics) && content.timedLyrics.length > 0) {
      setFormTimedLyrics(content.timedLyrics);
      setFormLyricsText(content.timedLyrics.map((t: TimedLyric) => `[${formatTimeSec(t.time)}] ${t.text}`).join('\n'));
      setLyricsSyncMode('timed');
    } else if (Array.isArray(content.lyrics) && content.lyrics.length > 0) {
      setFormLyricsText(content.lyrics.join('\n'));
      setFormTimedLyrics(content.lyrics.map((line: string, i: number) => ({ time: i * 4, text: line })));
      setLyricsSyncMode('plain');
    } else {
      setFormLyricsText('');
      setFormTimedLyrics([]);
      setLyricsSyncMode('plain');
    }

    setSyncLineIndex(0);
    setPreviewCurrentTime(0);
    setIsPreviewPlaying(false);
    setShowModal(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formTitle.trim() || !formTypeId) {
      setError('Title and Activity Type are required.');
      return;
    }

    setIsLoading(true);
    setError(null);
    try {
      // Determine activity type
      const selectedTypeObj = types.find((t) => t.id === formTypeId || t.slug === formTypeId);
      const isSingAlong = selectedTypeObj?.slug === 'sing-along';
      const isPuzzle = selectedTypeObj?.slug === 'puzzle-play';

      // Build content payload
      let contentPayload = (editingActivity as any)?.content || {};
      const autoSlug = formTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');

      if (isPuzzle) {
        contentPayload = {
          ...contentPayload,
          slug: contentPayload.slug || autoSlug,
          type: 'word-image-match',
          pairs: formMatchPairs.filter((p) => p.word.trim()),
        };
      } else if (isSingAlong || formMediaUrl.trim() || formLyricsText.trim()) {
        const parsed = parseLyricsInput(formLyricsText);
        const autoSlug = formTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
        contentPayload = {
          ...contentPayload,
          slug: contentPayload.slug || autoSlug,
          mediaType: formMediaType,
          audioUrl: formMediaType === 'audio' ? formMediaUrl.trim() : formMediaUrl.trim(),
          videoUrl: formMediaType === 'video' ? formMediaUrl.trim() : null,
          lyrics: parsed.lines.length > 0 ? parsed.lines : formTimedLyrics.map((t) => t.text),
          timedLyrics: lyricsSyncMode === 'timed' && formTimedLyrics.length > 0
            ? formTimedLyrics
            : (parsed.timed.length > 0 ? parsed.timed : []),
        };
      }

      const payload = {
        title: formTitle.trim(),
        description: formDescription.trim() || null,
        instructions: formInstructions.trim() || null,
        activityTypeId: formTypeId,
        durationMins: parseInt(formDuration, 10) || 15,
        durationMin: parseInt(formDuration, 10) || 15,
        points: parseInt(formPoints, 10) || 10,
        ageGroup: formAgeGroup,
        isPublished: formIsPublished,
        companyId,
        content: contentPayload,
      };

      const url = editingActivity
        ? `/api/admin/activities/${editingActivity.id}?companyId=${encodeURIComponent(companyId)}`
        : '/api/admin/activities';

      const method = editingActivity ? 'PATCH' : 'POST';

      const res = await clientFetchJson(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (res.success) {
        setShowModal(false);
        await refreshActivities();
      } else {
        setError(res.message || 'Failed to save activity');
      }
    } catch (err: any) {
      setError(err.message || 'Error saving activity');
    } finally {
      setIsLoading(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Are you sure you want to delete this activity? All student attempts will be removed.')) {
      return;
    }

    setIsLoading(true);
    setError(null);
    try {
      const res = await clientFetchJson(`/api/admin/activities/${id}?companyId=${encodeURIComponent(companyId)}`, {
        method: 'DELETE',
      });
      if (res.success) {
        await refreshActivities();
      } else {
        setError(res.message || 'Failed to delete activity');
      }
    } catch (err: any) {
      setError(err.message || 'Error deleting activity');
    } finally {
      setIsLoading(false);
    }
  };

  const handleTogglePublish = async (activity: ActivityItem) => {
    try {
      const res = await clientFetchJson(`/api/admin/activities/${activity.id}?companyId=${encodeURIComponent(companyId)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isPublished: !activity.isPublished }),
      });
      if (res.success) {
        await refreshActivities();
      }
    } catch (err: any) {
      setError(err.message || 'Failed to toggle publish status');
    }
  };

  const getActivityPlayUrl = (act: ActivityItem) => {
    const typeSlug = act.activityType?.slug || 'drawing';
    const content = (act as any).content;
    const itemSlug = content?.slug || act.id;
    return `/admin/${schoolSlug}/play/${typeSlug}/${itemSlug}`;
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 p-4 sm:p-6 lg:p-8 space-y-6">
      {/* Top Banner Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-white dark:bg-slate-900 p-6 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800">
        <div className="flex items-center gap-4">
          <div className="h-12 w-12 rounded-xl bg-indigo-600 text-white flex items-center justify-center shadow-md">
            <PuzzlePieceIcon className="h-7 w-7" />
          </div>
          <div>
            <h1 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white tracking-tight">
              Activities & Early Learning Management
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Curate, assign, and track engaging interactive play and learning modules for students
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3 w-full sm:w-auto">
          <Link
            href={`/admin/${schoolSlug}/play`}
            target="_blank"
            className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 text-sm font-medium transition shadow-sm"
          >
            <PlayIcon className="h-4 w-4 text-emerald-600" />
            Pupil Play Hub
            <ArrowTopRightOnSquareIcon className="h-3.5 w-3.5 opacity-60" />
          </Link>
          <button
            onClick={openCreateModal}
            className="flex items-center justify-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white px-5 py-2.5 rounded-xl text-sm font-bold shadow-md shadow-indigo-600/20 transition active:scale-95"
          >
            <PlusIcon className="h-4 w-4 stroke-[3]" />
            New Activity
          </button>
        </div>
      </div>

      {/* Error alert */}
      {error && (
        <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300 text-sm flex items-center justify-between">
          <span>{error}</span>
          <button onClick={() => setError(null)} className="font-bold ml-4">✕</button>
        </div>
      )}

      {/* Type Pill Filter Bar */}
      <div className="flex items-center gap-2 overflow-x-auto pb-2">
        <button
          onClick={() => setSelectedType('ALL')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition whitespace-nowrap ${
            selectedType === 'ALL'
              ? 'bg-indigo-600 text-white shadow-sm'
              : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-100 border border-slate-200 dark:border-slate-800'
          }`}
        >
          All Types ({activities.length})
        </button>
        {types.map((t) => (
          <button
            key={t.id}
            onClick={() => setSelectedType(t.slug || t.id)}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-1.5 whitespace-nowrap ${
              selectedType === t.slug || selectedType === t.id
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-100 border border-slate-200 dark:border-slate-800'
            }`}
          >
            <span>{t.icon || '🎯'}</span>
            <span>{t.name}</span>
          </button>
        ))}
      </div>

      {/* Search and Filters */}
      <div className="flex items-center gap-3 bg-white dark:bg-slate-900 p-3 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
        <MagnifyingGlassIcon className="h-5 w-5 text-slate-400 ml-2" />
        <input
          type="text"
          placeholder="Search activities by title, description, or keyword..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          className="w-full bg-transparent border-none text-sm text-slate-900 dark:text-white focus:outline-none"
        />
      </div>

      {/* Activity Grid */}
      {filteredActivities.length === 0 ? (
        <div className="text-center py-16 bg-white dark:bg-slate-900 rounded-2xl border border-dashed border-slate-300 dark:border-slate-800">
          <PuzzlePieceIcon className="h-12 w-12 text-slate-300 mx-auto mb-3" />
          <h3 className="text-base font-bold text-slate-700 dark:text-slate-300">No activities found</h3>
          <p className="text-xs text-slate-400 mt-1">
            {searchTerm ? 'Try adjusting your search filter.' : 'Click "New Activity" above to create your first activity.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredActivities.map((act) => (
            <div
              key={act.id}
              className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800 shadow-sm hover:shadow-md transition flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between gap-2 mb-3">
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                    <span>{act.activityType?.icon || '🎯'}</span>
                    <span>{act.activityType?.name || 'General Activity'}</span>
                  </span>
                  <button
                    onClick={() => handleTogglePublish(act)}
                    className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold transition ${
                      act.isPublished
                        ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400'
                        : 'bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-400'
                    }`}
                  >
                    {act.isPublished ? (
                      <>
                        <CheckCircleIcon className="h-3.5 w-3.5" /> Published
                      </>
                    ) : (
                      <>
                        <XCircleIcon className="h-3.5 w-3.5" /> Draft
                      </>
                    )}
                  </button>
                </div>

                <h3 className="text-base font-bold text-slate-900 dark:text-white line-clamp-1">{act.title}</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 line-clamp-2">
                  {act.description || 'No description provided.'}
                </p>

                <div className="flex items-center gap-4 text-xs text-slate-500 mt-4 pt-3 border-t border-slate-100 dark:border-slate-800">
                  <span>⏱ {act.durationMin || 15} mins</span>
                  <span>⭐ {act.points || 10} pts</span>
                  <span>👶 {act.ageGroup?.replace('_', ' ') || 'All Ages'}</span>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 mt-4 pt-3 border-t border-slate-100 dark:border-slate-800">
                <Link
                  href={getActivityPlayUrl(act)}
                  target="_blank"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/40 dark:hover:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300 text-xs font-bold transition"
                >
                  <PlayIcon className="h-3.5 w-3.5" />
                  Play / Preview
                </Link>
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => openEditModal(act)}
                    className="p-2 text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 dark:hover:bg-slate-800 rounded-lg transition"
                    title="Edit Activity"
                  >
                    <PencilSquareIcon className="h-4 w-4" />
                  </button>
                  <button
                    onClick={() => handleDelete(act.id)}
                    className="p-2 text-slate-500 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-slate-800 rounded-lg transition"
                    title="Delete Activity"
                  >
                    <TrashIcon className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Modal Form */}
      {showModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 sm:p-8 w-full max-w-2xl shadow-2xl border border-slate-200 dark:border-slate-800 max-h-[90vh] overflow-y-auto">
            <h2 className="text-xl font-bold text-slate-900 dark:text-white mb-4">
              {editingActivity ? 'Edit Activity' : 'Create New Activity'}
            </h2>
            <form onSubmit={handleSave} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Title *
                </label>
                <input
                  type="text"
                  required
                  value={formTitle}
                  onChange={(e) => setFormTitle(e.target.value)}
                  placeholder="e.g. Colorful Safari Animals"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Activity Type *
                </label>
                <select
                  value={formTypeId}
                  onChange={(e) => setFormTypeId(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500"
                >
                  {types.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.icon || '🎯'} {t.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Description
                </label>
                <textarea
                  rows={2}
                  value={formDescription}
                  onChange={(e) => setFormDescription(e.target.value)}
                  placeholder="Brief summary of what pupils will do..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Duration (Minutes)
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={formDuration}
                    onChange={(e) => setFormDuration(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Points
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={formPoints}
                    onChange={(e) => setFormPoints(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              {/* Sing-Along Song, Video & Karaoke Studio */}
              {types.find((t) => t.id === formTypeId)?.slug === 'sing-along' && (
                <div className="p-4 rounded-2xl bg-amber-50/80 dark:bg-amber-950/20 border-2 border-amber-200 dark:border-amber-900/60 space-y-4">
                  <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 border-b border-amber-200/60 pb-3">
                    <div className="flex items-center gap-2">
                      <span className="text-2xl">🎵</span>
                      <div>
                        <h4 className="text-sm font-bold text-amber-950 dark:text-amber-200">
                          Sing-Along Media & Lyrics Studio
                        </h4>
                        <p className="text-xs text-amber-800/80 dark:text-amber-300/80">
                          Add a song track, MP4 video, or YouTube link with synchronized lyrics
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1 bg-amber-100 dark:bg-amber-900/40 p-1 rounded-xl text-xs font-bold">
                      <button
                        type="button"
                        onClick={() => setFormMediaType('audio')}
                        className={`px-3 py-1 rounded-lg transition ${
                          formMediaType === 'audio'
                            ? 'bg-white dark:bg-amber-800 text-amber-900 dark:text-white shadow-sm'
                            : 'text-amber-700 dark:text-amber-300'
                        }`}
                      >
                        🎵 Audio Track
                      </button>
                      <button
                        type="button"
                        onClick={() => setFormMediaType('video')}
                        className={`px-3 py-1 rounded-lg transition ${
                          formMediaType === 'video'
                            ? 'bg-white dark:bg-amber-800 text-amber-900 dark:text-white shadow-sm'
                            : 'text-amber-700 dark:text-amber-300'
                        }`}
                      >
                        🎬 Video / YouTube
                      </button>
                    </div>
                  </div>

                  {/* Media URL Input */}
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      {formMediaType === 'video' ? 'Video URL (YouTube or MP4/WebM)' : 'Audio Track URL (MP3 / Audio URL)'}
                    </label>
                    <input
                      type="text"
                      value={formMediaUrl}
                      onChange={(e) => setFormMediaUrl(e.target.value)}
                      placeholder={
                        formMediaType === 'video'
                          ? 'e.g. https://www.youtube.com/watch?v=yCjJyiqpAuU or https://cdn.example.com/song.mp4'
                          : 'e.g. /audio/twinkle.mp3 or https://cdn.example.com/music.mp3'
                      }
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                    />
                  </div>

                  {/* Quick Presets */}
                  <div className="flex flex-wrap items-center gap-1.5 text-xs">
                    <span className="text-slate-500 font-bold">Presets:</span>
                    <button
                      type="button"
                      onClick={() => {
                        setFormMediaType('audio');
                        setFormMediaUrl('/audio/twinkle.mp3');
                        setFormLyricsText("Twinkle, twinkle, little star,\nHow I wonder what you are.\nUp above the world so high,\nLike a diamond in the sky.");
                        setFormTimedLyrics([
                          { time: 0, text: "Twinkle, twinkle, little star," },
                          { time: 4.5, text: "How I wonder what you are." },
                          { time: 9.0, text: "Up above the world so high," },
                          { time: 13.5, text: "Like a diamond in the sky." },
                        ]);
                      }}
                      className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 border hover:border-amber-400 text-xs text-slate-700 dark:text-slate-200"
                    >
                      🌟 Twinkle Twinkle
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setFormMediaType('audio');
                        setFormMediaUrl('/audio/wheels.mp3');
                        setFormLyricsText("The wheels on the bus go round and round,\nRound and round, round and round.\nThe wheels on the bus go round and round,\nAll through the town.");
                        setFormTimedLyrics([
                          { time: 0, text: "The wheels on the bus go round and round," },
                          { time: 3.5, text: "Round and round, round and round." },
                          { time: 7.0, text: "The wheels on the bus go round and round," },
                          { time: 10.5, text: "All through the town." },
                        ]);
                      }}
                      className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 border hover:border-amber-400 text-xs text-slate-700 dark:text-slate-200"
                    >
                      🚌 Wheels on Bus
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setFormMediaType('video');
                        setFormMediaUrl('https://www.youtube.com/watch?v=yCjJyiqpAuU');
                        setFormLyricsText("A B C D E F G\nH I J K L M N O P\nQ R S, T U V\nW X, Y and Z");
                        setFormTimedLyrics([
                          { time: 0, text: "A B C D E F G" },
                          { time: 4.0, text: "H I J K L M N O P" },
                          { time: 8.5, text: "Q R S, T U V" },
                          { time: 12.0, text: "W X, Y and Z" },
                        ]);
                      }}
                      className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 border hover:border-amber-400 text-xs text-slate-700 dark:text-slate-200"
                    >
                      🎬 ABC Phonics (YouTube)
                    </button>
                  </div>

                  {/* Lyrics Sync Modes */}
                  <div className="border-t border-amber-200/60 pt-3 space-y-3">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                        Lyrics & Karaoke Timing
                      </label>
                      <div className="flex items-center gap-1 text-xs">
                        <button
                          type="button"
                          onClick={() => setLyricsSyncMode('plain')}
                          className={`px-2.5 py-1 rounded-lg font-bold transition ${
                            lyricsSyncMode === 'plain'
                              ? 'bg-amber-600 text-white shadow-sm'
                              : 'bg-white dark:bg-slate-800 text-slate-600 border'
                          }`}
                        >
                          📝 Plain Lines / LRC
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (formTimedLyrics.length === 0 && formLyricsText.trim()) {
                              const parsed = parseLyricsInput(formLyricsText);
                              if (parsed.timed.length > 0) {
                                setFormTimedLyrics(parsed.timed);
                              } else {
                                setFormTimedLyrics(parsed.lines.map((text, i) => ({ time: i * 4, text })));
                              }
                            }
                            setLyricsSyncMode('timed');
                          }}
                          className={`px-2.5 py-1 rounded-lg font-bold transition ${
                            lyricsSyncMode === 'timed'
                              ? 'bg-amber-600 text-white shadow-sm'
                              : 'bg-white dark:bg-slate-800 text-slate-600 border'
                          }`}
                        >
                          ⏱️ 1-Click Karaoke Matcher
                        </button>
                      </div>
                    </div>

                    {lyricsSyncMode === 'plain' ? (
                      <div>
                        <textarea
                          rows={4}
                          value={formLyricsText}
                          onChange={(e) => {
                            setFormLyricsText(e.target.value);
                            const parsed = parseLyricsInput(e.target.value);
                            if (parsed.timed.length > 0) {
                              setFormTimedLyrics(parsed.timed);
                            }
                          }}
                          placeholder={"Type or paste lyrics, one line per verse.\nSupports standard LRC tags like [00:04.5] Twinkle twinkle"}
                          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-mono text-slate-900 dark:text-white"
                        />
                        <p className="text-[11px] text-slate-500 mt-1">
                          Tip: Switch to "1-Click Karaoke Matcher" to synchronize each line with audio/video playback!
                        </p>
                      </div>
                    ) : (
                      /* 1-Click Karaoke Synchronization Studio */
                      <div className="space-y-3 bg-white dark:bg-slate-800 p-3.5 rounded-xl border border-amber-300 dark:border-slate-700">
                        {/* Audio Preview & Stamp Bar */}
                        {formMediaUrl && !getYouTubeEmbedUrl(formMediaUrl) && (
                          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-amber-100/60 dark:bg-slate-900 p-3 rounded-xl border border-amber-200">
                            <div className="flex items-center gap-3 w-full sm:w-auto">
                              <button
                                type="button"
                                onClick={() => {
                                  if (previewAudioRef.current) {
                                    if (isPreviewPlaying) {
                                      previewAudioRef.current.pause();
                                      setIsPreviewPlaying(false);
                                    } else {
                                      previewAudioRef.current.play().catch(() => {});
                                      setIsPreviewPlaying(true);
                                    }
                                  }
                                }}
                                className="px-3 py-1.5 bg-amber-600 text-white rounded-lg font-bold text-xs flex items-center gap-1 shadow-sm"
                              >
                                {isPreviewPlaying ? '⏸️ Pause' : '▶️ Play Preview'}
                              </button>
                              <span className="text-xs font-mono font-bold text-amber-900 dark:text-amber-300">
                                {formatTimeShort(previewCurrentTime)} / {formatTimeShort(previewDuration)}
                              </span>
                            </div>

                            {/* 1-Click Stamp Button */}
                            <button
                              type="button"
                              onClick={() => {
                                if (syncLineIndex < formTimedLyrics.length) {
                                  const updated = [...formTimedLyrics];
                                  updated[syncLineIndex].time = parseFloat(previewCurrentTime.toFixed(1));
                                  setFormTimedLyrics(updated);
                                  setSyncLineIndex(Math.min(syncLineIndex + 1, formTimedLyrics.length - 1));
                                }
                              }}
                              className="w-full sm:w-auto px-4 py-2 bg-gradient-to-r from-emerald-600 to-teal-600 text-white font-bold text-xs rounded-xl shadow-md hover:from-emerald-700 hover:to-teal-700 flex items-center justify-center gap-1.5 transition active:scale-95"
                            >
                              <span>⏱️ Stamp Line #{syncLineIndex + 1} at {formatTimeSec(previewCurrentTime)}</span>
                            </button>

                            <audio
                              ref={previewAudioRef}
                              src={formMediaUrl}
                              onTimeUpdate={(e) => setPreviewCurrentTime(e.currentTarget.currentTime)}
                              onLoadedMetadata={(e) => setPreviewDuration(e.currentTarget.duration)}
                              onEnded={() => setIsPreviewPlaying(false)}
                              className="hidden"
                            />
                          </div>
                        )}

                        {/* Timed Lyrics List */}
                        <div className="max-h-48 overflow-y-auto space-y-2 pr-1 custom-scrollbar">
                          {formTimedLyrics.length === 0 ? (
                            <p className="text-xs text-slate-400 text-center py-4">
                              No lyrics added yet. Switch to "Plain Lines" to paste lyrics or click "+ Add Line" below.
                            </p>
                          ) : (
                            formTimedLyrics.map((item, idx) => (
                              <div
                                key={idx}
                                className={`flex items-center gap-2 p-2 rounded-lg border transition ${
                                  idx === syncLineIndex
                                    ? 'bg-amber-100/70 border-amber-400 dark:bg-amber-900/30'
                                    : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700'
                                }`}
                              >
                                <button
                                  type="button"
                                  onClick={() => setSyncLineIndex(idx)}
                                  className="w-6 h-6 rounded-full bg-amber-600 text-white text-[11px] font-bold flex items-center justify-center flex-shrink-0"
                                  title="Select line for stamping"
                                >
                                  {idx + 1}
                                </button>
                                <input
                                  type="number"
                                  step="0.1"
                                  min="0"
                                  value={item.time}
                                  onChange={(e) => {
                                    const val = parseFloat(e.target.value) || 0;
                                    const updated = [...formTimedLyrics];
                                    updated[idx].time = val;
                                    setFormTimedLyrics(updated);
                                  }}
                                  className="w-16 px-2 py-1 rounded bg-white dark:bg-slate-800 border text-xs font-mono text-center"
                                  title="Time in seconds"
                                />
                                <span className="text-[10px] text-slate-400">sec</span>
                                <input
                                  type="text"
                                  value={item.text}
                                  onChange={(e) => {
                                    const updated = [...formTimedLyrics];
                                    updated[idx].text = e.target.value;
                                    setFormTimedLyrics(updated);
                                  }}
                                  placeholder="Lyric line text..."
                                  className="flex-grow px-2 py-1 rounded bg-white dark:bg-slate-800 border text-xs text-slate-900 dark:text-white"
                                />
                                {formMediaUrl && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      if (previewAudioRef.current) {
                                        previewAudioRef.current.currentTime = item.time;
                                        previewAudioRef.current.play().catch(() => {});
                                        setIsPreviewPlaying(true);
                                      }
                                    }}
                                    className="px-2 py-1 rounded bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold"
                                    title="Play from this time"
                                  >
                                    ▶ Test
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => {
                                    const updated = formTimedLyrics.filter((_, i) => i !== idx);
                                    setFormTimedLyrics(updated);
                                    setSyncLineIndex(Math.max(0, syncLineIndex - 1));
                                  }}
                                  className="text-rose-500 hover:text-rose-700 px-1 text-sm font-bold"
                                  title="Delete line"
                                >
                                  ✕
                                </button>
                              </div>
                            ))
                          )}
                        </div>

                        {/* Add line button */}
                        <div className="flex items-center justify-between pt-1">
                          <button
                            type="button"
                            onClick={() => {
                              const lastTime = formTimedLyrics.length > 0 ? formTimedLyrics[formTimedLyrics.length - 1].time + 4 : 0;
                              setFormTimedLyrics([...formTimedLyrics, { time: lastTime, text: '' }]);
                              setSyncLineIndex(formTimedLyrics.length);
                            }}
                            className="px-3 py-1.5 rounded-lg border border-dashed border-amber-400 text-amber-700 dark:text-amber-300 text-xs font-bold hover:bg-amber-100/50"
                          >
                            + Add Lyric Line
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setFormTimedLyrics(formTimedLyrics.map((item, i) => ({ ...item, time: i * 4 })));
                              setSyncLineIndex(0);
                            }}
                            className="text-xs text-slate-500 hover:text-slate-700 underline"
                          >
                            Space Evenly (4s intervals)
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Word & Image Matching Puzzle Studio */}
              {types.find((t) => t.id === formTypeId)?.slug === 'puzzle-play' && (
                <div className="p-4 rounded-2xl bg-teal-50/80 dark:bg-teal-950/20 border-2 border-teal-200 dark:border-teal-900/60 space-y-4">
                  <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 border-b border-teal-200/60 pb-3">
                    <div className="flex items-center gap-2">
                      <span className="text-2xl">🧩</span>
                      <div>
                        <h4 className="text-sm font-bold text-teal-950 dark:text-teal-200">
                          Word / Letter to Image Matching Studio
                        </h4>
                        <p className="text-xs text-teal-800/80 dark:text-teal-300/80">
                          Create pairs for children to match: word/letter on one side, image or emoji on the other!
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Preset Quick Pairs */}
                  <div className="flex flex-wrap items-center gap-1.5 text-xs">
                    <span className="text-slate-500 font-bold">Quick Themes:</span>
                    <button
                      type="button"
                      onClick={() => setFormMatchPairs([
                        { id: '1', word: 'Lion', image: '🦁' },
                        { id: '2', word: 'Elephant', image: '🐘' },
                        { id: '3', word: 'Monkey', image: '🐒' },
                        { id: '4', word: 'Zebra', image: '🦓' },
                      ])}
                      className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 border hover:border-teal-400 text-xs text-slate-700 dark:text-slate-200"
                    >
                      🦁 Safari Animals (Lion, Elephant...)
                    </button>
                    <button
                      type="button"
                      onClick={() => setFormMatchPairs([
                        { id: '1', word: 'Letter L', image: '🦁' },
                        { id: '2', word: 'Letter A', image: '🍎' },
                        { id: '3', word: 'Letter S', image: '☀️' },
                        { id: '4', word: 'Letter M', image: '🐒' },
                      ])}
                      className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 border hover:border-teal-400 text-xs text-slate-700 dark:text-slate-200"
                    >
                      🔤 Letter Phonics (L → 🦁, A → 🍎)
                    </button>
                    <button
                      type="button"
                      onClick={() => setFormMatchPairs([
                        { id: '1', word: 'Apple', image: '🍎' },
                        { id: '2', word: 'Banana', image: '🍌' },
                        { id: '3', word: 'Carrot', image: '🥕' },
                        { id: '4', word: 'Strawberry', image: '🍓' },
                      ])}
                      className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 border hover:border-teal-400 text-xs text-slate-700 dark:text-slate-200"
                    >
                      🍎 Fruits & Veggies
                    </button>
                  </div>

                  {/* Pairs Editor */}
                  <div className="space-y-2.5 max-h-56 overflow-y-auto pr-1 custom-scrollbar">
                    {formMatchPairs.map((pair, idx) => (
                      <div
                        key={idx}
                        className="flex items-center gap-2.5 p-2.5 rounded-xl bg-white dark:bg-slate-800 border border-teal-200 dark:border-teal-900 shadow-sm"
                      >
                        <span className="w-6 h-6 rounded-full bg-teal-600 text-white text-[11px] font-bold flex items-center justify-center flex-shrink-0">
                          {idx + 1}
                        </span>

                        {/* Word or Letter input */}
                        <div className="flex-1">
                          <label className="block text-[10px] font-bold text-slate-500 uppercase">
                            Word or Letter
                          </label>
                          <input
                            type="text"
                            required
                            value={pair.word}
                            onChange={(e) => {
                              const updated = [...formMatchPairs];
                              updated[idx].word = e.target.value;
                              setFormMatchPairs(updated);
                            }}
                            placeholder="e.g. Lion or Letter L"
                            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-bold text-slate-900 dark:text-white"
                          />
                        </div>

                        {/* Emoji or Image */}
                        <div className="w-24">
                          <label className="block text-[10px] font-bold text-slate-500 uppercase">
                            Emoji Icon
                          </label>
                          <input
                            type="text"
                            value={pair.image}
                            onChange={(e) => {
                              const updated = [...formMatchPairs];
                              updated[idx].image = e.target.value;
                              setFormMatchPairs(updated);
                            }}
                            placeholder="🦁"
                            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-base text-center"
                          />
                        </div>

                        {/* Optional Image URL */}
                        <div className="flex-1">
                          <label className="block text-[10px] font-bold text-slate-500 uppercase">
                            Or Image URL (optional)
                          </label>
                          <input
                            type="url"
                            value={pair.imageUrl || ''}
                            onChange={(e) => {
                              const updated = [...formMatchPairs];
                              updated[idx].imageUrl = e.target.value;
                              setFormMatchPairs(updated);
                            }}
                            placeholder="https://...jpg"
                            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs text-slate-900 dark:text-white"
                          />
                        </div>

                        {/* Delete button */}
                        <button
                          type="button"
                          onClick={() => {
                            if (formMatchPairs.length > 1) {
                              setFormMatchPairs(formMatchPairs.filter((_, i) => i !== idx));
                            }
                          }}
                          className="text-rose-500 hover:text-rose-700 font-bold px-2 pt-3"
                          title="Remove pair"
                        >
                          ✕
                        </button>
                      </div>
                    ))}
                  </div>

                  {/* Add Pair Button */}
                  <div className="pt-1 flex items-center justify-between">
                    <button
                      type="button"
                      onClick={() => setFormMatchPairs([
                        ...formMatchPairs,
                        { id: String(Date.now()), word: '', image: '⭐' }
                      ])}
                      className="px-3.5 py-1.5 rounded-xl border border-dashed border-teal-500 text-teal-700 dark:text-teal-300 text-xs font-bold hover:bg-teal-100/50 flex items-center gap-1.5"
                    >
                      <span>+ Add Word-Image Pair</span>
                    </button>
                    <span className="text-xs text-slate-500 font-medium">
                      {formMatchPairs.length} pairs configured
                    </span>
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Age Group
                </label>
                <select
                  value={formAgeGroup}
                  onChange={(e) => setFormAgeGroup(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
                >
                  <option value="PLAYGROUP">Playgroup (Age 2-3)</option>
                  <option value="EARLY_YEARS">Early Years / Pre-K (Age 3-5)</option>
                  <option value="PRIMARY">Primary Grade 1-3 (Age 6-8)</option>
                  <option value="ALL_AGES">All Ages</option>
                </select>
              </div>

              <div className="flex items-center gap-2 pt-2">
                <input
                  type="checkbox"
                  id="formIsPublished"
                  checked={formIsPublished}
                  onChange={(e) => setFormIsPublished(e.target.checked)}
                  className="h-4 w-4 text-indigo-600 rounded"
                />
                <label htmlFor="formIsPublished" className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                  Publish immediately (accessible to pupils)
                </label>
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2.5 text-sm font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl"
                  disabled={isLoading}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isLoading}
                  className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold rounded-xl shadow-md transition disabled:opacity-50"
                >
                  {isLoading ? 'Saving...' : editingActivity ? 'Save Changes' : 'Create Activity'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
