'use client';

import React, { useState, useMemo, useCallback, useRef, useEffect } from 'react';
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
  UserGroupIcon,
  SparklesIcon,
  DocumentArrowUpIcon,
  ChatBubbleBottomCenterTextIcon,
  ClockIcon,
  BookOpenIcon,
  CalendarDaysIcon,
  PhotoIcon,
  ArrowPathIcon,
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
import MediaManagerModal, { MediaItemDisplay } from '@/components/media/MediaManagerModal';
import { ACTIVITY_TEMPLATES, ActivityTemplate } from '@/lib/school/activityTemplates';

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
  isAiGenerated?: boolean;
  ageGroup?: string | null;
  tags?: string[];
  content?: any;
  mediaAssetId?: string | null;
  mediaAsset?: { id: string; url: string; type?: string } | null;
  createdAt: string;
  _count?: {
    assignments?: number;
  };
}

export interface ClassroomItem {
  id: string;
  name: string;
}

export interface StudentItem {
  id: string;
  firstName: string;
  lastName: string;
  admissionNumber?: string | null;
}

interface AdminActivitiesClientProps {
  initialActivities: ActivityItem[];
  activityTypes: ActivityTypeItem[];
  classrooms?: ClassroomItem[];
  students?: StudentItem[];
  companyId: string;
  schoolSlug: string;
  initialTypeFilter?: string;
}

export default function AdminActivitiesClient({
  initialActivities,
  activityTypes,
  classrooms = [],
  students = [],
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
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // View tabs: Activity Catalog vs Pupil Submissions & Insights
  const [activeView, setActiveView] = useState<'activities' | 'submissions'>('activities');

  // Modal State for Activity Editor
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
  const [formMediaAssetId, setFormMediaAssetId] = useState<string | null>(null);

  // New Media Upload Modal State
  const [showMediaModal, setShowMediaModal] = useState(false);
  const [mediaModalCategory, setMediaModalCategory] = useState<'image' | 'video' | 'book' | 'document' | 'all'>('image');
  const [mediaModalTarget, setMediaModalTarget] = useState<'cover' | 'storyPage' | 'singAlong' | 'outline' | 'puzzlePair'>('cover');
  const [mediaModalTitle, setMediaModalTitle] = useState('Upload or Choose Media');
  const [activeStoryPageIndex, setActiveStoryPageIndex] = useState<number>(0);
  const [activePairIndex, setActivePairIndex] = useState<number>(0);

  // Templates Library Modal
  const [showTemplatesModal, setShowTemplatesModal] = useState(false);

  // Teacher / Headteacher AI Playgroup Studio State
  const [showAiPlaygroupModal, setShowAiPlaygroupModal] = useState(false);
  const [aiPlaygroupTheme, setAiPlaygroupTheme] = useState('Safari Animals, Counting & Kindness');
  const [aiPlaygroupCategory, setAiPlaygroupCategory] = useState<
    'weekly-pack' | 'story-time' | 'puzzle-play' | 'drawing' | 'sing-along' | 'make-friends'
  >('weekly-pack');
  const [aiPlaygroupAgeGroup, setAiPlaygroupAgeGroup] = useState('EARLY_YEARS');
  const [aiPlaygroupClassId, setAiPlaygroupClassId] = useState<string>(classrooms[0]?.id || '');
  const [isGeneratingPlaygroup, setIsGeneratingPlaygroup] = useState(false);
  const [generatedPlaygroupResult, setGeneratedPlaygroupResult] = useState<any | null>(null);
  const [generatingPraiseId, setGeneratingPraiseId] = useState<string | null>(null);

  // Assignment Modal State
  const [showAssignModal, setShowAssignModal] = useState(false);
  const [assigningActivity, setAssigningActivity] = useState<ActivityItem | null>(null);
  const [assignTargetType, setAssignTargetType] = useState<'class' | 'student'>('class');
  const [selectedClassId, setSelectedClassId] = useState<string>(classrooms[0]?.id || '');
  const [selectedStudentId, setSelectedStudentId] = useState<string>(students[0]?.id || '');
  const [assignDueDate, setAssignDueDate] = useState<string>('');
  const [assignInstructions, setAssignInstructions] = useState<string>('Have fun exploring and practicing this activity!');
  const [isAssigning, setIsAssigning] = useState(false);

  // Submissions & Insights State
  const [submissions, setSubmissions] = useState<any[]>([]);
  const [isLoadingSubmissions, setIsLoadingSubmissions] = useState(false);
  const [teacherFeedbackNotes, setTeacherFeedbackNotes] = useState<Record<string, string>>({});
  const [savingFeedbackId, setSavingFeedbackId] = useState<string | null>(null);

  // Sing-Along & Video Media Studio State
  const [formMediaType, setFormMediaType] = useState<'audio' | 'video'>('audio');
  const [formMediaUrl, setFormMediaUrl] = useState('');
  const [formLyricsText, setFormLyricsText] = useState('');
  const [lyricsSyncMode, setLyricsSyncMode] = useState<'plain' | 'timed'>('plain');
  const [formTimedLyrics, setFormTimedLyrics] = useState<TimedLyric[]>([]);

  // Word-to-Image Matching Puzzle State
  const [formMatchPairs, setFormMatchPairs] = useState<Array<{ id: string; word: string; image: string; hint?: string }>>([
    { id: '1', word: 'Lion', image: '🦁', hint: 'King of the jungle' },
    { id: '2', word: 'Elephant', image: '🐘', hint: 'Big trunk' },
    { id: '3', word: 'Apple', image: '🍎', hint: 'Sweet red fruit' },
    { id: '4', word: 'Sun', image: '☀️', hint: 'Bright and warm in the sky' },
  ]);

  // Story Builder State
  const [formStoryPages, setFormStoryPages] = useState<Array<{ id: string; text: string; imageUrl: string; audioUrl?: string }>>([
    {
      id: 'p-1',
      text: 'Once upon a time in a beautiful green forest, lived a little bear who loved bright mornings.',
      imageUrl: 'https://images.unsplash.com/photo-1518495973542-4542c06a5843?auto=format&fit=crop&w=800&q=80',
    },
    {
      id: 'p-2',
      text: 'He went on a walk to meet his best friend, the wise owl sitting by the tall tree.',
      imageUrl: 'https://images.unsplash.com/photo-1518709268805-4e9042af9f23?auto=format&fit=crop&w=800&q=80',
    },
  ]);
  const [formStoryQuestion, setFormStoryQuestion] = useState('Who did the little bear meet on his morning walk?');
  const [formStoryOptions, setFormStoryOptions] = useState<string[]>(['The wise owl 🦉', 'A playful lion 🦁', 'A little fish 🐟']);
  const [formStoryAnswerIndex, setFormStoryAnswerIndex] = useState(0);

  // Drawing & Art Builder State
  const [formDrawingMode, setFormDrawingMode] = useState<'free-draw' | 'tracing' | 'coloring'>('tracing');
  const [formDrawingTemplateChar, setFormDrawingTemplateChar] = useState('A');
  const [formDrawingOutlineUrl, setFormDrawingOutlineUrl] = useState('');
  const [formDrawingPrompts, setFormDrawingPrompts] = useState<string[]>([
    'Start by tracing the big letter with bright colors',
    'Add your favorite animal or flower next to the drawing',
  ]);

  // Make Friends / SEL Builder State
  const [formFriendScenarioTitle, setFormFriendScenarioTitle] = useState('Sharing Blocks in the Play Corner');
  const [formFriendScenarioText, setFormFriendScenarioText] = useState('Two classmates both want to use the blue blocks to finish their towers. What is the kindest thing to do?');
  const [formFriendScenarioIcon, setFormFriendScenarioIcon] = useState('🤝');
  const [formFriendOptions, setFormFriendOptions] = useState<Array<{ text: string; isPositive: boolean; feedback: string }>>([
    { text: 'Take turns placing blocks together to make one giant castle! 🏰', isPositive: true, feedback: 'Wonderful teamwork! Building together makes friendships grow.' },
    { text: 'Split the blue blocks in half so both friends have some. 🤝', isPositive: true, feedback: 'Fair and caring! Sharing creates peace and smiles.' },
  ]);
  const [formFriendReflection, setFormFriendReflection] = useState('How does sharing make our classroom happier? (Warm and peaceful! 😊)');

  const [syncLineIndex, setSyncLineIndex] = useState(0);
  const [previewCurrentTime, setPreviewCurrentTime] = useState(0);
  const [previewDuration, setPreviewDuration] = useState(0);
  const [isPreviewPlaying, setIsPreviewPlaying] = useState(false);
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);

  // Selected Activity Type object
  const currentSelectedTypeObj = useMemo(() => {
    return types.find((t) => t.id === formTypeId || t.slug === formTypeId);
  }, [types, formTypeId]);

  const refreshActivities = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const [activitiesRes, typesRes] = await Promise.all([
        clientFetchJson<any>(
          `/api/admin/activities?companyId=${encodeURIComponent(companyId)}&limit=500`
        ),
        clientFetchJson<ActivityTypeItem[]>(
          `/api/admin/activity-types?companyId=${encodeURIComponent(companyId)}`
        ),
      ]);
      if (activitiesRes.success && activitiesRes.data) {
        if (Array.isArray(activitiesRes.data)) {
          setActivities(activitiesRes.data);
        } else if (Array.isArray(activitiesRes.data.activities)) {
          setActivities(activitiesRes.data.activities);
        }
      }
      if (typesRes.success && Array.isArray(typesRes.data)) {
        setTypes(typesRes.data);
      }
    } catch (err: any) {
      setError(err.message || 'Error refreshing activities');
    } finally {
      setIsLoading(false);
    }
  }, [companyId]);

  const refreshSubmissions = useCallback(async () => {
    setIsLoadingSubmissions(true);
    try {
      const res = await clientFetchJson<any>(`/api/admin/activity-attempts?companyId=${encodeURIComponent(companyId)}`);
      if (res.success && res.data) {
        const list = Array.isArray(res.data) ? res.data : (res.data.attempts || []);
        setSubmissions(list);
      }
    } catch (err: any) {
      console.warn('Failed to fetch submissions:', err);
    } finally {
      setIsLoadingSubmissions(false);
    }
  }, [companyId]);

  useEffect(() => {
    if (activeView === 'submissions') {
      refreshSubmissions();
    }
  }, [activeView, refreshSubmissions]);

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

  // Open Media Manager Modal using New Upload Engine
  const openMediaUploader = (
    target: 'cover' | 'storyPage' | 'singAlong' | 'outline' | 'puzzlePair',
    category: 'image' | 'video' | 'book' | 'document' | 'all' = 'image',
    index: number = 0
  ) => {
    setMediaModalTarget(target);
    setMediaModalCategory(category);
    if (target === 'storyPage') setActiveStoryPageIndex(index);
    if (target === 'puzzlePair') setActivePairIndex(index);

    const titleMap = {
      cover: 'Choose or Upload Activity Cover Image 🖼️',
      storyPage: `Upload Page ${index + 1} Illustration 🎨`,
      singAlong: 'Choose or Upload Music Audio / Video Track 🎵',
      outline: 'Upload Tracing Outline or Coloring Sheet 🖍️',
      puzzlePair: `Upload Image for Word: ${formMatchPairs[index]?.word || 'Pair'} 🧩`,
    };
    setMediaModalTitle(titleMap[target]);
    setShowMediaModal(true);
  };

  const handleMediaSelected = (selected: MediaItemDisplay) => {
    const url = selected.url;
    if (mediaModalTarget === 'cover') {
      setFormMediaUrl(url);
      setFormMediaAssetId(selected.id);
    } else if (mediaModalTarget === 'singAlong') {
      setFormMediaUrl(url);
      setFormMediaAssetId(selected.id);
    } else if (mediaModalTarget === 'storyPage') {
      setFormStoryPages((prev) =>
        prev.map((p, idx) => (idx === activeStoryPageIndex ? { ...p, imageUrl: url } : p))
      );
    } else if (mediaModalTarget === 'outline') {
      setFormDrawingOutlineUrl(url);
    } else if (mediaModalTarget === 'puzzlePair') {
      setFormMatchPairs((prev) =>
        prev.map((pr, idx) => (idx === activePairIndex ? { ...pr, image: url } : pr))
      );
    }
    setSuccessMessage('Media selected and linked successfully! ✨');
    setTimeout(() => setSuccessMessage(null), 3500);
  };

  // Load an Activity Template from the Templates Library
  const handleLoadTemplate = (tpl: ActivityTemplate) => {
    const matchingType = types.find((t) => t.slug === tpl.categorySlug) || types[0];
    setFormTitle(tpl.title);
    setFormDescription(tpl.description);
    setFormInstructions(tpl.instructions);
    setFormTypeId(matchingType?.id || '');
    setFormDuration(String(tpl.durationMins || 15));
    setFormPoints(String(tpl.points || 15));
    setFormAgeGroup(tpl.ageGroup || 'EARLY_YEARS');
    setFormIsPublished(true);

    if (tpl.coverImage) {
      setFormMediaUrl(tpl.coverImage);
    }

    // Category specific content loaders
    if (tpl.categorySlug === 'drawing') {
      setFormDrawingMode(tpl.content.mode || 'tracing');
      setFormDrawingTemplateChar(tpl.content.templateChar || 'A');
      setFormDrawingOutlineUrl(tpl.content.outlineUrl || '');
      setFormDrawingPrompts(tpl.content.prompts || ['Trace the outline', 'Color the scene']);
    } else if (tpl.categorySlug === 'story-time') {
      setFormStoryPages(tpl.content.pages || []);
      if (tpl.content.comprehensionQuestions?.[0]) {
        const q = tpl.content.comprehensionQuestions[0];
        setFormStoryQuestion(q.question);
        setFormStoryOptions(q.options || []);
        setFormStoryAnswerIndex(q.answer || 0);
      }
    } else if (tpl.categorySlug === 'puzzle-play') {
      setFormMatchPairs(tpl.content.pairs || []);
    } else if (tpl.categorySlug === 'sing-along') {
      setFormMediaType(tpl.content.mediaType || 'audio');
      setFormMediaUrl(tpl.content.audioUrl || tpl.content.videoUrl || '');
      setFormLyricsText((tpl.content.lyrics || []).join('\n'));
      setFormTimedLyrics(tpl.content.timedLyrics || []);
      setLyricsSyncMode(tpl.content.timedLyrics?.length ? 'timed' : 'plain');
    } else if (tpl.categorySlug === 'make-friends') {
      if (tpl.content.scenarios?.[0]) {
        const sc = tpl.content.scenarios[0];
        setFormFriendScenarioTitle(sc.title);
        setFormFriendScenarioText(sc.scenario);
        setFormFriendScenarioIcon(sc.icon || '🤝');
        setFormFriendOptions(sc.options || []);
        setFormFriendReflection(sc.reflection || '');
      }
    }

    setShowTemplatesModal(false);
    setShowModal(true);
    setSuccessMessage(`Loaded "${tpl.name}" template into studio! 🚀`);
    setTimeout(() => setSuccessMessage(null), 4000);
  };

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
    setFormMediaUrl('');
    setFormMediaAssetId(null);
    setFormMediaType('audio');
    setFormLyricsText('');
    setFormTimedLyrics([]);
    setLyricsSyncMode('plain');

    setFormMatchPairs([
      { id: '1', word: 'Lion', image: '🦁', hint: 'Wild savanna king' },
      { id: '2', word: 'Elephant', image: '🐘', hint: 'Gentle giant' },
      { id: '3', word: 'Apple', image: '🍎', hint: 'Juicy red fruit' },
      { id: '4', word: 'Sun', image: '☀️', hint: 'Warm yellow light' },
    ]);

    setFormStoryPages([
      {
        id: 'p-1',
        text: 'Once upon a time in a sunny schoolyard, young friends gathered to explore exciting mysteries.',
        imageUrl: 'https://images.unsplash.com/photo-1518495973542-4542c06a5843?auto=format&fit=crop&w=800&q=80',
      },
      {
        id: 'p-2',
        text: 'Together they learned that with teamwork and courage, every challenge is an adventure!',
        imageUrl: 'https://images.unsplash.com/photo-1518709268805-4e9042af9f23?auto=format&fit=crop&w=800&q=80',
      },
    ]);
    setFormStoryQuestion('What did the friends learn together?');
    setFormStoryOptions(['Teamwork and courage! 🌟', 'To play alone 🙈']);
    setFormStoryAnswerIndex(0);

    setFormDrawingMode('tracing');
    setFormDrawingTemplateChar('A');
    setFormDrawingOutlineUrl('');
    setFormDrawingPrompts(['Trace the letter carefully', 'Color the letter with bright colors']);

    setFormFriendScenarioTitle('Sharing Blocks in the Play Corner');
    setFormFriendScenarioText('Two classmates both want to use the blue blocks to finish their towers. What is the kindest thing to do?');
    setFormFriendScenarioIcon('🤝');
    setFormFriendOptions([
      { text: 'Take turns placing blocks together to make one giant castle! 🏰', isPositive: true, feedback: 'Wonderful teamwork! Building together makes friendships grow.' },
      { text: 'Split the blue blocks in half so both friends have some. 🤝', isPositive: true, feedback: 'Fair and caring! Sharing creates peace and smiles.' },
    ]);
    setFormFriendReflection('How does sharing make our classroom happier? (Warm and peaceful! 😊)');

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
    setFormMediaAssetId(activity.mediaAssetId || null);

    const content = (activity as any).content || {};
    const mediaUrl = content.videoUrl || content.audioUrl || activity.mediaAsset?.url || '';
    setFormMediaUrl(mediaUrl);
    setFormMediaType(content.mediaType || (content.videoUrl ? 'video' : 'audio'));

    // Populate sub-builder states from content payload
    if (content.type === 'word-image-match' && Array.isArray(content.pairs)) {
      setFormMatchPairs(content.pairs);
    }
    if (Array.isArray(content.pages) && content.pages.length > 0) {
      setFormStoryPages(content.pages);
      if (content.comprehensionQuestions?.[0]) {
        const q = content.comprehensionQuestions[0];
        setFormStoryQuestion(q.question);
        setFormStoryOptions(q.options || []);
        setFormStoryAnswerIndex(q.answer || 0);
      }
    }
    if (content.mode || content.templateChar || content.prompts) {
      setFormDrawingMode(content.mode || 'tracing');
      setFormDrawingTemplateChar(content.templateChar || 'A');
      setFormDrawingOutlineUrl(content.outlineUrl || '');
      setFormDrawingPrompts(content.prompts || ['Trace the letter']);
    }
    if (content.scenario || content.scenarios) {
      const sc = content.scenarios?.[0] || content;
      setFormFriendScenarioTitle(sc.title || activity.title);
      setFormFriendScenarioText(sc.scenario || '');
      setFormFriendScenarioIcon(sc.icon || '🤝');
      setFormFriendOptions(sc.options || []);
      setFormFriendReflection(sc.reflection || '');
    }

    if (Array.isArray(content.timedLyrics) && content.timedLyrics.length > 0) {
      setFormTimedLyrics(content.timedLyrics);
      setFormLyricsText(content.timedLyrics.map((t: TimedLyric) => `[${formatTimeSec(t.time)}] ${t.text}`).join('\n'));
      setLyricsSyncMode('timed');
    } else if (Array.isArray(content.lyrics) && content.lyrics.length > 0) {
      setFormLyricsText(content.lyrics.join('\n'));
      setFormTimedLyrics(content.lyrics.map((line: string, i: number) => ({ time: i * 4, text: line })));
      setLyricsSyncMode('plain');
    }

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
      const selectedTypeObj = types.find((t) => t.id === formTypeId || t.slug === formTypeId);
      const typeSlug = selectedTypeObj?.slug || 'drawing';

      // Build rich, category-specific content payload
      let contentPayload = (editingActivity as any)?.content || {};
      const autoSlug = formTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');

      if (typeSlug === 'drawing') {
        contentPayload = {
          ...contentPayload,
          slug: contentPayload.slug || autoSlug,
          mode: formDrawingMode,
          templateChar: formDrawingTemplateChar,
          outlineUrl: formDrawingOutlineUrl,
          prompts: formDrawingPrompts.filter((p) => p.trim()),
        };
      } else if (typeSlug === 'story-time') {
        contentPayload = {
          ...contentPayload,
          slug: contentPayload.slug || autoSlug,
          pages: formStoryPages.map((p, idx) => ({
            id: `p-${idx + 1}`,
            text: p.text,
            imageUrl: p.imageUrl,
            audioUrl: p.audioUrl,
          })),
          comprehensionQuestions: formStoryQuestion.trim()
            ? [
                {
                  question: formStoryQuestion.trim(),
                  options: formStoryOptions.filter((o) => o.trim()),
                  answer: formStoryAnswerIndex,
                },
              ]
            : [],
        };
      } else if (typeSlug === 'puzzle-play') {
        contentPayload = {
          ...contentPayload,
          slug: contentPayload.slug || autoSlug,
          type: 'word-image-match',
          pairs: formMatchPairs.filter((p) => p.word.trim()),
        };
      } else if (typeSlug === 'sing-along') {
        const parsed = parseLyricsInput(formLyricsText);
        contentPayload = {
          ...contentPayload,
          slug: contentPayload.slug || autoSlug,
          mediaType: formMediaType,
          audioUrl: formMediaType === 'audio' ? formMediaUrl.trim() : formMediaUrl.trim(),
          videoUrl: formMediaType === 'video' ? formMediaUrl.trim() : null,
          lyrics: parsed.lines.length > 0 ? parsed.lines : formTimedLyrics.map((t) => t.text),
          timedLyrics:
            lyricsSyncMode === 'timed' && formTimedLyrics.length > 0
              ? formTimedLyrics
              : parsed.timed.length > 0
              ? parsed.timed
              : [],
        };
      } else if (typeSlug === 'make-friends') {
        contentPayload = {
          ...contentPayload,
          slug: contentPayload.slug || autoSlug,
          title: formFriendScenarioTitle,
          scenario: formFriendScenarioText,
          icon: formFriendScenarioIcon,
          options: formFriendOptions.filter((o) => o.text.trim()),
          reflection: formFriendReflection,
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
        mediaAssetId: formMediaAssetId,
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
        setSuccessMessage(`Activity "${formTitle}" saved successfully! 🎉`);
        setTimeout(() => setSuccessMessage(null), 3500);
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

  const handleDelete = async (id: string) => {
    if (!confirm('Are you sure you want to remove this activity? (Historical student learning records will be safely preserved).')) {
      return;
    }
    setIsLoading(true);
    try {
      const res = await clientFetchJson(`/api/admin/activities/${id}?companyId=${encodeURIComponent(companyId)}`, {
        method: 'DELETE',
      });
      if (res.success) {
        setSuccessMessage('Activity successfully updated/archived.');
        setTimeout(() => setSuccessMessage(null), 3500);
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

  // Open the Assignment Orchestrator Modal
  const openAssignModal = (act: ActivityItem) => {
    setAssigningActivity(act);
    setAssignTargetType('class');
    setSelectedClassId(classrooms[0]?.id || '');
    setSelectedStudentId(students[0]?.id || '');
    setAssignDueDate('');
    setAssignInstructions(`Please complete ${act.title}! Have fun and do your best! ⭐`);
    setShowAssignModal(true);
  };

  const handleDispatchAssignment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assigningActivity) return;

    setIsAssigning(true);
    setError(null);
    try {
      const payload: Record<string, any> = {
        companyId,
        activityId: assigningActivity.id,
        dueDate: assignDueDate || null,
        instructions: assignInstructions,
      };

      if (assignTargetType === 'class') {
        payload.classroomId = selectedClassId;
      } else {
        payload.studentId = selectedStudentId;
      }

      const res = await clientFetchJson('/api/admin/activity-assignments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (res.success) {
        setShowAssignModal(false);
        setSuccessMessage(`Activity assigned successfully! 🎒`);
        setTimeout(() => setSuccessMessage(null), 3500);
        await refreshActivities();
      } else {
        setError(res.message || 'Failed to assign activity');
      }
    } catch (err: any) {
      setError(err.message || 'Error assigning activity');
    } finally {
      setIsAssigning(false);
    }
  };

  const handleSaveTeacherFeedback = async (attemptId: string) => {
    const note = teacherFeedbackNotes[attemptId];
    if (!note?.trim()) return;

    setSavingFeedbackId(attemptId);
    try {
      const res = await clientFetchJson('/api/admin/activity-attempts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          activityAssignmentId: attemptId,
          teacherNote: note.trim(),
        }),
      });
      if (res.success) {
        setSuccessMessage('Teacher praise and feedback recorded! 💬');
        setTimeout(() => setSuccessMessage(null), 3500);
        await refreshSubmissions();
      }
    } catch {
      // Ignored
    } finally {
      setSavingFeedbackId(null);
    }
  };

  // AI Teacher / Headteacher Praise Generator for Pupil Submissions
  const handleAiGeneratePraise = async (sub: any) => {
    const studentName =
      `${sub.student?.firstName || ''} ${sub.student?.lastName || ''}`.trim() || 'Little Explorer';
    const activityTitle =
      sub.activityAssignment?.activity?.title ||
      sub.data?.promptTitle ||
      sub.data?.puzzleTitle ||
      'Playgroup Activity';
    const starsEarned = sub.data?.starsEarned || 3;

    setGeneratingPraiseId(sub.id);
    try {
      const res = await fetch('/api/school/ai/command', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'GENERATE_PLAYGROUP_PRAISE',
          companyId,
          slug: schoolSlug,
          studentName,
          activityTitle,
          starsEarned,
        }),
      });
      const json = await res.json();
      if (json.success && json.result?.praiseNote) {
        setTeacherFeedbackNotes((prev) => ({
          ...prev,
          [sub.id]: json.result.praiseNote,
        }));
        setSuccessMessage(`AI drafted praise for ${studentName}! ✨`);
        setTimeout(() => setSuccessMessage(null), 3000);
      }
    } catch {
      // Fallback
    } finally {
      setGeneratingPraiseId(null);
    }
  };

  // AI Teacher / Headteacher Playgroup Activity Generator (Publish Pack or Populate Studio Form)
  const handleAiGeneratePlaygroupSuite = async (mode: 'publish' | 'populate_studio') => {
    if (!aiPlaygroupTheme.trim()) {
      setError('Please enter a Playgroup theme or topic.');
      return;
    }

    setIsGeneratingPlaygroup(true);
    setError(null);
    try {
      const res = await fetch('/api/school/ai/command', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'CREATE_PLAYGROUP_ACTIVITY',
          companyId,
          slug: schoolSlug,
          theme: aiPlaygroupTheme.trim(),
          activityCategory: aiPlaygroupCategory,
          ageGroup: aiPlaygroupAgeGroup,
          classroomId: aiPlaygroupClassId || undefined,
          saveToDatabase: mode === 'publish',
          assignToTarget: mode === 'publish' && Boolean(aiPlaygroupClassId),
        }),
      });
      const json = await res.json();
      if (!json.success || !json.result) {
        setError(json.error || 'Failed to generate Playgroup activity pack.');
        return;
      }

      const result = json.result;
      const pack = result.generatedPack;
      setGeneratedPlaygroupResult(result);

      if (mode === 'populate_studio' && pack) {
        const targetSlug =
          aiPlaygroupCategory === 'weekly-pack' ? 'story-time' : aiPlaygroupCategory;
        const matchingType = types.find((t) => t.slug === targetSlug) || types[0];
        setFormTypeId(matchingType?.id || '');
        setFormAgeGroup(aiPlaygroupAgeGroup);
        setFormDuration('15');
        setFormPoints('15');
        setFormIsPublished(true);

        if (targetSlug === 'story-time' && pack.storyTime) {
          setFormTitle(pack.storyTime.title);
          setFormDescription(pack.storyTime.description);
          setFormInstructions(pack.storyTime.instructions);
          setFormStoryPages(pack.storyTime.pages || []);
          setFormStoryQuestion(pack.storyTime.comprehensionQuestion || '');
          setFormStoryOptions(pack.storyTime.comprehensionOptions || []);
          setFormStoryAnswerIndex(pack.storyTime.comprehensionAnswerIndex || 0);
        } else if (targetSlug === 'puzzle-play' && pack.puzzlePlay) {
          setFormTitle(pack.puzzlePlay.title);
          setFormDescription(pack.puzzlePlay.description);
          setFormInstructions(pack.puzzlePlay.instructions);
          setFormMatchPairs(pack.puzzlePlay.pairs || []);
        } else if (targetSlug === 'drawing' && pack.drawing) {
          setFormTitle(pack.drawing.title);
          setFormDescription(pack.drawing.description);
          setFormInstructions(pack.drawing.instructions);
          setFormDrawingMode(pack.drawing.mode || 'tracing');
          setFormDrawingTemplateChar(pack.drawing.templateChar || 'A');
          setFormDrawingPrompts(pack.drawing.prompts || []);
        } else if (targetSlug === 'sing-along' && pack.singAlong) {
          setFormTitle(pack.singAlong.title);
          setFormDescription(pack.singAlong.description);
          setFormInstructions(pack.singAlong.instructions);
          const lines = Array.isArray(pack.singAlong.lyrics)
            ? pack.singAlong.lyrics
            : String(pack.singAlong.lyrics || '').split('\n');
          setFormLyricsText(lines.join('\n'));
          setFormTimedLyrics(lines.map((l: string, idx: number) => ({ time: idx * 4, text: l })));
        } else if (targetSlug === 'make-friends' && pack.makeFriends) {
          setFormTitle(pack.makeFriends.title);
          setFormDescription(pack.makeFriends.description);
          setFormInstructions(pack.makeFriends.instructions);
          setFormFriendScenarioTitle(pack.makeFriends.scenarioTitle);
          setFormFriendScenarioText(pack.makeFriends.scenarioText);
          setFormFriendScenarioIcon(pack.makeFriends.scenarioIcon || '🤝');
          setFormFriendOptions(pack.makeFriends.options || []);
          setFormFriendReflection(pack.makeFriends.reflection || '');
        }

        setShowAiPlaygroupModal(false);
        setShowModal(true);
        setSuccessMessage(`AI populated the studio editor for "${aiPlaygroupTheme}"! Review and save below. ✨`);
        setTimeout(() => setSuccessMessage(null), 4000);
      } else {
        setSuccessMessage(
          `Generated and published ${result.savedActivitiesCount || 1} Playgroup activity module(s) + Headteacher Facilitation Guide! 🎉`
        );
        setTimeout(() => setSuccessMessage(null), 4500);
        await refreshActivities();
      }
    } catch (err: any) {
      setError(err.message || 'AI generation failed');
    } finally {
      setIsGeneratingPlaygroup(false);
    }
  };

  const getActivityPlayUrl = (act: ActivityItem) => {
    const typeSlug = act.activityType?.slug || 'drawing';
    const content = (act as any).content;
    const legacyPlayTypes = new Set(['drawing', 'story-time', 'puzzle-play', 'sing-along', 'make-friends']);
    if (content?.interactiveDefinition || !legacyPlayTypes.has(typeSlug)) {
      return `/admin/${schoolSlug}/play/activity/${act.id}`;
    }
    const itemSlug = content?.slug || act.id;
    return `/admin/${schoolSlug}/play/${typeSlug}/${itemSlug}`;
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 p-4 sm:p-6 lg:p-8 space-y-6">
      {/* Media Manager Modal using New Unified Upload Engine */}
      <MediaManagerModal
        isOpen={showMediaModal}
        onClose={() => setShowMediaModal(false)}
        companyId={companyId}
        acceptedCategory={mediaModalCategory}
        title={mediaModalTitle}
        multiple={false}
        onSelect={(selected: MediaItemDisplay[]) => {
          if (selected.length > 0) {
            handleMediaSelected(selected[0]);
          }
          setShowMediaModal(false);
        }}
      />

      {/* Top Banner Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-white dark:bg-slate-900 p-6 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800">
        <div className="flex items-center gap-4">
          <div className="h-12 w-12 rounded-xl bg-indigo-600 text-white flex items-center justify-center shadow-md">
            <PuzzlePieceIcon className="h-7 w-7" />
          </div>
          <div>
            <h1 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white tracking-tight">
              Activities & Early Learning Studio
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Mount Moriah International School • Author, assign, and review engaging learning modules
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto">
          <Link
            href={`/admin/${schoolSlug}/play`}
            target="_blank"
            className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 text-sm font-bold transition shadow-sm"
          >
            <PlayIcon className="h-4 w-4 text-emerald-600" />
            Pupil Play Hub
            <ArrowTopRightOnSquareIcon className="h-3.5 w-3.5 opacity-60" />
          </Link>
          <button
            onClick={() => {
              setGeneratedPlaygroupResult(null);
              setShowAiPlaygroupModal(true);
            }}
            className="flex items-center justify-center gap-2 bg-gradient-to-r from-fuchsia-600 to-indigo-600 hover:from-fuchsia-700 hover:to-indigo-700 text-white px-4 py-2.5 rounded-xl text-sm font-black shadow-md transition active:scale-95"
          >
            <SparklesIcon className="h-4 w-4" />
            AI Playgroup Generator
          </button>
          <button
            onClick={() => setShowTemplatesModal(true)}
            className="flex items-center justify-center gap-2 bg-amber-500 hover:bg-amber-600 text-slate-950 px-4 py-2.5 rounded-xl text-sm font-black shadow-md transition active:scale-95"
          >
            <SparklesIcon className="h-4 w-4" />
            Templates Library
          </button>
          <button
            onClick={openCreateModal}
            className="flex items-center justify-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white px-5 py-2.5 rounded-xl text-sm font-bold shadow-md shadow-indigo-600/20 transition active:scale-95"
          >
            <PlusIcon className="h-4 w-4 stroke-[3]" />
            New Activity
          </button>
        </div>
      </div>

      {/* Main View Switcher: Catalog vs Submissions */}
      <div className="flex border-b border-slate-200 dark:border-slate-800 gap-6">
        <button
          onClick={() => setActiveView('activities')}
          className={`pb-3 font-bold text-sm transition-all flex items-center gap-2 border-b-2 ${
            activeView === 'activities'
              ? 'border-indigo-600 text-indigo-600 dark:text-indigo-400'
              : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
          }`}
        >
          <BookOpenIcon className="h-4 w-4" />
          <span>Activity Catalog ({activities.length})</span>
        </button>
        <button
          onClick={() => setActiveView('submissions')}
          className={`pb-3 font-bold text-sm transition-all flex items-center gap-2 border-b-2 ${
            activeView === 'submissions'
              ? 'border-indigo-600 text-indigo-600 dark:text-indigo-400'
              : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
          }`}
        >
          <UserGroupIcon className="h-4 w-4" />
          <span>Pupil Submissions & Insights</span>
          {submissions.length > 0 && (
            <span className="px-2 py-0.5 rounded-full bg-indigo-100 dark:bg-indigo-900/60 text-indigo-700 dark:text-indigo-300 text-xs font-mono font-bold">
              {submissions.length}
            </span>
          )}
        </button>
      </div>

      {/* Success alert */}
      {successMessage && (
        <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-emerald-800 dark:text-emerald-200 text-sm flex items-center justify-between animate-fadeInDown">
          <span>{successMessage}</span>
          <button onClick={() => setSuccessMessage(null)} className="font-bold ml-4">✕</button>
        </div>
      )}

      {/* Error alert */}
      {error && (
        <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300 text-sm flex items-center justify-between">
          <span>{error}</span>
          <button onClick={() => setError(null)} className="font-bold ml-4">✕</button>
        </div>
      )}

      {/* VIEW 1: ACTIVITY CATALOG */}
      {activeView === 'activities' && (
        <div className="space-y-6">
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

          {/* Search Bar */}
          <div className="flex items-center gap-3 bg-white dark:bg-slate-900 p-3 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm">
            <MagnifyingGlassIcon className="h-5 w-5 text-slate-400 ml-2" />
            <input
              type="text"
              placeholder="Search activities by title, description, or category..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full bg-transparent border-none text-sm text-slate-900 dark:text-white focus:outline-none"
            />
          </div>

          {/* Activity Grid */}
          {isLoading ? (
            <div className="text-center py-16 text-slate-400 text-sm font-medium">Loading activities...</div>
          ) : filteredActivities.length === 0 ? (
            <div className="text-center py-16 bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-8 space-y-4">
              <div className="text-5xl">🎨</div>
              <h3 className="text-lg font-bold text-slate-800 dark:text-white">No activities found</h3>
              <p className="text-xs text-slate-500 max-w-sm mx-auto">
                Get started quickly by using a pre-designed template from our library or create a brand new custom activity!
              </p>
              <div className="flex items-center justify-center gap-3 pt-2">
                <button
                  onClick={() => setShowTemplatesModal(true)}
                  className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-xs"
                >
                  Explore Templates Library
                </button>
                <button
                  onClick={openCreateModal}
                  className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs"
                >
                  Create Custom Activity
                </button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {filteredActivities.map((act) => (
                <div
                  key={act.id}
                  className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-sm hover:shadow-md transition flex flex-col justify-between"
                >
                  <div>
                    {/* Header: Category Badge & Status */}
                    <div className="flex items-center justify-between gap-2 mb-3">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-100 dark:border-indigo-900">
                          <span>{act.activityType?.icon || '🧩'}</span>
                          <span>{act.activityType?.name || 'Activity'}</span>
                        </span>
                        {act.isAiGenerated && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-purple-50 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800">
                            <SparklesIcon className="h-3 w-3" /> AI
                          </span>
                        )}
                      </div>
                      <button
                        onClick={() => handleTogglePublish(act)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold transition ${
                          act.isPublished
                            ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                            : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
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
                    <div className="flex items-center gap-2">
                      <Link
                        href={getActivityPlayUrl(act)}
                        target="_blank"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/40 dark:hover:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300 text-xs font-bold transition"
                      >
                        <PlayIcon className="h-3.5 w-3.5" />
                        Play / Preview
                      </Link>
                      <button
                        onClick={() => openAssignModal(act)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/40 dark:hover:bg-indigo-900/50 text-indigo-700 dark:text-indigo-300 text-xs font-bold transition"
                        title="Assign to Classroom or Student"
                      >
                        <UserGroupIcon className="h-3.5 w-3.5" />
                        Assign
                      </button>
                    </div>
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
                        title="Archive / Remove Activity"
                      >
                        <TrashIcon className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* VIEW 2: PUPIL SUBMISSIONS & INSIGHTS */}
      {activeView === 'submissions' && (
        <div className="space-y-6">
          <div className="flex items-center justify-between bg-white dark:bg-slate-900 p-5 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">Pupil Work Submissions & Progress</h2>
              <p className="text-xs text-slate-500">
                Review completed student artwork, reading bookmarks, puzzle scores, and send encouraging feedback!
              </p>
            </div>
            <button
              onClick={refreshSubmissions}
              className="px-3.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5 hover:bg-slate-100"
            >
              <ArrowPathIcon className="h-3.5 w-3.5" /> Refresh
            </button>
          </div>

          {isLoadingSubmissions ? (
            <div className="text-center py-16 text-slate-400 text-sm">Loading pupil submissions...</div>
          ) : submissions.length === 0 ? (
            <div className="text-center py-16 bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-8 space-y-3">
              <div className="text-5xl">🎒</div>
              <h3 className="text-base font-bold text-slate-800 dark:text-white">No student submissions recorded yet</h3>
              <p className="text-xs text-slate-500 max-w-sm mx-auto">
                Once pupils complete drawing artwork, finish puzzles, or complete stories in the Pupil Play Hub, their submissions will appear here for your review!
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {submissions.map((sub: any) => {
                const act = sub.activityAssignment?.activity;
                const student = sub.student;
                const data = sub.data || {};
                return (
                  <div
                    key={sub.id}
                    className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-sm space-y-4"
                  >
                    <div className="flex items-center justify-between">
                      <div>
                        <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                          {student?.firstName} {student?.lastName}
                        </h4>
                        <span className="text-[11px] text-slate-400 font-mono">
                          {student?.admissionNumber || 'Playgroup Pupil'}
                        </span>
                      </div>
                      <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 text-xs font-bold">
                        ⭐ +{data.starsEarned || 2} Stars
                      </span>
                    </div>

                    <div className="bg-slate-50 dark:bg-slate-800/60 p-3 rounded-xl space-y-1 text-xs">
                      <div className="font-bold text-slate-700 dark:text-slate-200">
                        {act?.title || data.promptTitle || data.puzzleTitle || 'Educational Module'}
                      </div>
                      <div className="text-slate-500 text-[11px]">
                        Completed: {sub.completedAt ? new Date(sub.completedAt).toLocaleDateString() : 'In Progress'}
                      </div>
                      {data.mode && <div className="text-indigo-600 font-medium">Mode: {data.mode}</div>}
                    </div>

                    {/* Canvas Snapshot Artwork Preview */}
                    {data.canvasSnapshot && (
                      <div className="border border-slate-200 dark:border-slate-700 rounded-xl overflow-hidden bg-white">
                        <img
                          src={data.canvasSnapshot}
                          alt="Pupil Artwork"
                          className="w-full h-40 object-contain bg-slate-50"
                        />
                      </div>
                    )}

                    {/* Teacher Feedback / Praise Note */}
                    <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                      <div className="flex items-center justify-between">
                        <label className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">
                          Teacher / Headteacher Praise & Feedback:
                        </label>
                        <button
                          type="button"
                          onClick={() => handleAiGeneratePraise(sub)}
                          disabled={generatingPraiseId === sub.id}
                          className="inline-flex items-center gap-1 text-[11px] font-bold text-fuchsia-600 hover:text-fuchsia-700 dark:text-fuchsia-400"
                        >
                          <SparklesIcon className="h-3.5 w-3.5" />
                          {generatingPraiseId === sub.id ? 'Drafting...' : 'AI Praise ✨'}
                        </button>
                      </div>
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          placeholder="e.g. Wonderful creative colors, well done!"
                          value={
                            teacherFeedbackNotes[sub.id] !== undefined
                              ? teacherFeedbackNotes[sub.id]
                              : sub.teacherNote || ''
                          }
                          onChange={(e) =>
                            setTeacherFeedbackNotes((prev) => ({ ...prev, [sub.id]: e.target.value }))
                          }
                          className="flex-1 px-3 py-1.5 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
                        />
                        <button
                          onClick={() => handleSaveTeacherFeedback(sub.id)}
                          disabled={savingFeedbackId === sub.id}
                          className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-bold transition whitespace-nowrap"
                        >
                          {savingFeedbackId === sub.id ? 'Saving...' : 'Send 💬'}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* MODAL 1B: AI PLAYGROUP & EARLY LEARNING GENERATOR (TEACHER & HEADTEACHER) */}
      {showAiPlaygroupModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 sm:p-8 w-full max-w-4xl shadow-2xl border border-slate-200 dark:border-slate-800 max-h-[92vh] overflow-y-auto space-y-6">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-4">
              <div>
                <span className="inline-block px-3 py-0.5 rounded-full bg-fuchsia-100 dark:bg-fuchsia-950 text-fuchsia-700 dark:text-fuchsia-300 text-[10px] font-black uppercase tracking-wider mb-1">
                  Teacher & Headteacher Early Years AI
                </span>
                <h2 className="text-xl font-black text-slate-900 dark:text-white flex items-center gap-2">
                  <SparklesIcon className="h-6 w-6 text-fuchsia-600" />
                  AI Playgroup & Early Learning Activity Studio
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Generate single interactive Playgroup activities or a complete 5-Activity Weekly Curriculum Pack with a Teacher & Headteacher Circle-Time Facilitation Guide.
                </p>
              </div>
              <button
                onClick={() => setShowAiPlaygroupModal(false)}
                className="text-slate-400 hover:text-slate-600 text-xl font-bold"
              >
                ✕
              </button>
            </div>

            {/* Theme Presets */}
            <div className="space-y-2">
              <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block">
                Weekly Theme or Playgroup Topic *
              </label>
              <input
                type="text"
                value={aiPlaygroupTheme}
                onChange={(e) => setAiPlaygroupTheme(e.target.value)}
                placeholder="e.g. Safari Animals & Counting, Sharing Toys & Kindness, Rainbow Colors..."
                className="w-full px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-bold text-slate-900 dark:text-white"
              />
              <div className="flex flex-wrap gap-2 pt-1">
                {[
                  'Safari Animals & Counting 🦁',
                  'Sharing Toys & Kindness 🤝',
                  'Rainbow Colors & Shapes 🌈',
                  'Healthy Fruits & Handwashing 🍎',
                  'Sounds, Vowels & Rhymes 🎵',
                ].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setAiPlaygroupTheme(preset)}
                    className="px-3 py-1 rounded-full bg-slate-100 hover:bg-indigo-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-[11px] font-bold transition border border-slate-200 dark:border-slate-700"
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1">
                  Generation Scope / Activity Type
                </label>
                <select
                  value={aiPlaygroupCategory}
                  onChange={(e: any) => setAiPlaygroupCategory(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold text-slate-900 dark:text-white"
                >
                  <option value="weekly-pack">👑 Full Weekly Pack (All 5 Playgroup Activities)</option>
                  <option value="story-time">📚 Story Time Read-Along & Quiz</option>
                  <option value="puzzle-play">🧩 Word-to-Picture Matching Puzzle</option>
                  <option value="drawing">🖍️ Creative Drawing & Letter Tracing</option>
                  <option value="sing-along">🎵 Sing-Along Classroom Rhyme</option>
                  <option value="make-friends">🤝 Make Friends & Kindness Scenario</option>
                </select>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1">
                  Target Age Group / Level
                </label>
                <select
                  value={aiPlaygroupAgeGroup}
                  onChange={(e) => setAiPlaygroupAgeGroup(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold text-slate-900 dark:text-white"
                >
                  <option value="EARLY_YEARS">Playgroup & Nursery (Ages 3-5)</option>
                  <option value="PRE_PRIMARY_1">Pre-Primary 1 (PP1 / Ages 4-6)</option>
                  <option value="PRE_PRIMARY_2">Pre-Primary 2 (PP2 / Ages 5-7)</option>
                  <option value="LOWER_PRIMARY">Lower Primary (Grade 1-3)</option>
                </select>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1">
                  Auto-Assign to Classroom (Optional)
                </label>
                <select
                  value={aiPlaygroupClassId}
                  onChange={(e) => setAiPlaygroupClassId(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold text-slate-900 dark:text-white"
                >
                  <option value="">Save to Catalog Only (No Auto-Assign)</option>
                  {classrooms.map((c) => (
                    <option key={c.id} value={c.id}>
                      Assign to {c.name} 🏫
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
              {aiPlaygroupCategory !== 'weekly-pack' && (
                <button
                  type="button"
                  disabled={isGeneratingPlaygroup}
                  onClick={() => handleAiGeneratePlaygroupSuite('populate_studio')}
                  className="px-4 py-2.5 rounded-xl border border-indigo-300 dark:border-indigo-700 bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 text-xs font-bold transition"
                >
                  {isGeneratingPlaygroup ? 'Generating...' : '✨ Open in Studio Editor First (Draft)'}
                </button>
              )}
              <button
                type="button"
                disabled={isGeneratingPlaygroup}
                onClick={() => handleAiGeneratePlaygroupSuite('publish')}
                className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-fuchsia-600 to-indigo-600 hover:from-fuchsia-700 hover:to-indigo-700 text-white text-xs font-black shadow-lg transition active:scale-95"
              >
                {isGeneratingPlaygroup
                  ? 'Generating Playgroup Activities...'
                  : aiPlaygroupCategory === 'weekly-pack'
                  ? '🚀 Generate & Publish All 5 Playgroup Activities + Headteacher Guide'
                  : '🚀 Generate & Publish Activity to Pupil Play Hub'}
              </button>
            </div>

            {/* Display Generated Teacher & Headteacher Facilitation Guide + Created Activities */}
            {generatedPlaygroupResult?.generatedPack && (
              <div className="bg-slate-50 dark:bg-slate-800/60 rounded-2xl p-5 border border-indigo-200 dark:border-indigo-800 space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="text-[10px] font-black uppercase tracking-wider text-emerald-600">
                      ✓ Published to Pupil Play Hub ({generatedPlaygroupResult.savedActivitiesCount || 1} Module(s))
                    </span>
                    <h3 className="text-base font-black text-slate-900 dark:text-white">
                      {generatedPlaygroupResult.generatedPack.packTitle}
                    </h3>
                  </div>
                  <Link
                    href={`/admin/${schoolSlug}/play`}
                    target="_blank"
                    className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition"
                  >
                    Open Pupil Play Hub ➔
                  </Link>
                </div>

                {/* Teacher & Headteacher Facilitation & Supervision Guide */}
                {generatedPlaygroupResult.generatedPack.teacherFacilitationGuide && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
                    <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-700 space-y-2">
                      <h4 className="text-xs font-black text-indigo-700 dark:text-indigo-300 uppercase">
                        👩‍🏫 Teacher Circle-Time Opener & Materials
                      </h4>
                      <p className="text-xs text-slate-700 dark:text-slate-300">
                        {generatedPlaygroupResult.generatedPack.teacherFacilitationGuide.circleTimeOpener}
                      </p>
                      <div className="text-[11px] text-slate-500 pt-1">
                        <strong>Hands-On Materials:</strong>{' '}
                        {(
                          generatedPlaygroupResult.generatedPack.teacherFacilitationGuide
                            .sensoryAndHandsOnMaterials || []
                        ).join(' • ')}
                      </div>
                    </div>

                    <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-700 space-y-2">
                      <h4 className="text-xs font-black text-fuchsia-700 dark:text-fuchsia-300 uppercase">
                        👑 Headteacher Quality & Competency Observation Checklist
                      </h4>
                      <ul className="space-y-1 text-xs text-slate-700 dark:text-slate-300 list-disc pl-4">
                        {(
                          generatedPlaygroupResult.generatedPack.teacherFacilitationGuide
                            .headteacherObservationChecklist || []
                        ).map((item: string, i: number) => (
                          <li key={i}>{item}</li>
                        ))}
                      </ul>
                    </div>
                  </div>
                )}

                {/* List of Published Activities */}
                {Array.isArray(generatedPlaygroupResult.savedActivities) &&
                  generatedPlaygroupResult.savedActivities.length > 0 && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 pt-2">
                      {generatedPlaygroupResult.savedActivities.map((act: any) => (
                        <Link
                          key={act.id}
                          href={`/admin/${schoolSlug}/play/${act.categorySlug}/${act.slug}`}
                          target="_blank"
                          className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:border-indigo-500 transition flex flex-col justify-between"
                        >
                          <span className="text-[10px] font-bold uppercase text-indigo-600">
                            {act.categorySlug}
                          </span>
                          <span className="text-xs font-bold text-slate-900 dark:text-white line-clamp-2 mt-1">
                            {act.title}
                          </span>
                          <span className="text-[10px] text-emerald-600 font-bold mt-2">
                            Launch Play ➔
                          </span>
                        </Link>
                      ))}
                    </div>
                  )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* MODAL 1: TEMPLATES LIBRARY */}
      {showTemplatesModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 sm:p-8 w-full max-w-4xl shadow-2xl border border-slate-200 dark:border-slate-800 max-h-[90vh] overflow-y-auto space-y-6">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-4">
              <div>
                <h2 className="text-xl font-black text-slate-900 dark:text-white flex items-center gap-2">
                  <SparklesIcon className="h-6 w-6 text-amber-500" />
                  Pre-Designed Activity Templates Library
                </h2>
                <p className="text-xs text-slate-500 mt-1">
                  Choose a curriculum-aligned template to instantly populate the visual creation studio!
                </p>
              </div>
              <button
                onClick={() => setShowTemplatesModal(false)}
                className="text-slate-400 hover:text-slate-600 text-xl font-bold"
              >
                ✕
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {ACTIVITY_TEMPLATES.map((tpl) => (
                <div
                  key={tpl.id}
                  className="bg-slate-50 dark:bg-slate-800/50 rounded-2xl p-5 border border-slate-200 dark:border-slate-700 flex flex-col justify-between space-y-4 hover:border-amber-400 transition"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-3xl">{tpl.icon}</span>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 uppercase">
                        {tpl.categorySlug}
                      </span>
                    </div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">{tpl.name}</h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-3">{tpl.description}</p>
                  </div>
                  <button
                    onClick={() => handleLoadTemplate(tpl)}
                    className="w-full py-2 bg-amber-500 hover:bg-amber-600 text-slate-950 font-black text-xs rounded-xl transition shadow-sm"
                  >
                    Use This Template ➔
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* MODAL 2: ASSIGNMENT ORCHESTRATOR */}
      {showAssignModal && assigningActivity && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 sm:p-8 w-full max-w-lg shadow-2xl border border-slate-200 dark:border-slate-800 space-y-5">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <h3 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <UserGroupIcon className="h-5 w-5 text-indigo-600" />
                Assign Activity to Pupils
              </h3>
              <button
                onClick={() => setShowAssignModal(false)}
                className="text-slate-400 hover:text-slate-600 text-lg font-bold"
              >
                ✕
              </button>
            </div>

            <div className="bg-indigo-50 dark:bg-indigo-950/40 p-3.5 rounded-xl border border-indigo-100 dark:border-indigo-900">
              <div className="font-bold text-xs text-indigo-950 dark:text-indigo-200">{assigningActivity.title}</div>
              <div className="text-[11px] text-indigo-700/80 mt-0.5">
                Duration: {assigningActivity.durationMin || 15} mins • Reward: ⭐ {assigningActivity.points || 10} pts
              </div>
            </div>

            <form onSubmit={handleDispatchAssignment} className="space-y-4">
              {/* Target Scope Switcher */}
              <div>
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1.5">
                  Assignment Target
                </label>
                <div className="grid grid-cols-2 gap-2 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl text-xs font-bold">
                  <button
                    type="button"
                    onClick={() => setAssignTargetType('class')}
                    className={`py-2 rounded-lg transition ${
                      assignTargetType === 'class' ? 'bg-white dark:bg-slate-700 text-indigo-600 shadow-sm' : 'text-slate-500'
                    }`}
                  >
                    Entire Classroom 🏫
                  </button>
                  <button
                    type="button"
                    onClick={() => setAssignTargetType('student')}
                    className={`py-2 rounded-lg transition ${
                      assignTargetType === 'student' ? 'bg-white dark:bg-slate-700 text-indigo-600 shadow-sm' : 'text-slate-500'
                    }`}
                  >
                    Individual Pupil 👶
                  </button>
                </div>
              </div>

              {/* Classroom or Student Dropdown */}
              {assignTargetType === 'class' ? (
                <div>
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1">
                    Select Classroom
                  </label>
                  <select
                    value={selectedClassId}
                    onChange={(e) => setSelectedClassId(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium text-slate-900 dark:text-white"
                  >
                    {classrooms.length > 0 ? (
                      classrooms.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))
                    ) : (
                      <option value="playgroup-default">Playgroup Explorers (Early Years)</option>
                    )}
                  </select>
                </div>
              ) : (
                <div>
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1">
                    Select Individual Student
                  </label>
                  <select
                    value={selectedStudentId}
                    onChange={(e) => setSelectedStudentId(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium text-slate-900 dark:text-white"
                  >
                    {students.length > 0 ? (
                      students.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.firstName} {s.lastName} ({s.admissionNumber || 'No Adm'})
                        </option>
                      ))
                    ) : (
                      <option value="student-default">Little Explorer (Default Pupil)</option>
                    )}
                  </select>
                </div>
              )}

              {/* Due Date */}
              <div>
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1">
                  Due Date (Optional)
                </label>
                <input
                  type="date"
                  value={assignDueDate}
                  onChange={(e) => setAssignDueDate(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                />
              </div>

              {/* Custom Instructions */}
              <div>
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1">
                  Teacher Instructions / Encouragement
                </label>
                <textarea
                  rows={2}
                  value={assignInstructions}
                  onChange={(e) => setAssignInstructions(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-3">
                <button
                  type="button"
                  onClick={() => setShowAssignModal(false)}
                  className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-600"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isAssigning}
                  className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold transition shadow-md"
                >
                  {isAssigning ? 'Dispatching...' : 'Confirm Assignment 🚀'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 3: ACTIVITY CONTENT BUILDER STUDIO */}
      {showModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 sm:p-8 w-full max-w-3xl shadow-2xl border border-slate-200 dark:border-slate-800 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-4 mb-5">
              <div>
                <h2 className="text-xl font-bold text-slate-900 dark:text-white">
                  {editingActivity ? 'Edit Activity' : 'Activity Content Creation Studio'}
                </h2>
                <p className="text-xs text-slate-500">
                  Configure interactive parameters, upload rich media, and preview student experience
                </p>
              </div>
              <button
                onClick={() => setShowModal(false)}
                className="text-slate-400 hover:text-slate-600 text-xl font-bold"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-6">
              {/* Inline AI Auto-Fill Banner inside Activity Creation Studio */}
              <div className="p-4 rounded-2xl bg-gradient-to-r from-fuchsia-50 via-indigo-50 to-purple-50 dark:from-slate-800 dark:to-indigo-950/50 border border-fuchsia-200 dark:border-indigo-800 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                <div>
                  <div className="text-xs font-black text-indigo-950 dark:text-white flex items-center gap-1.5">
                    <SparklesIcon className="h-4 w-4 text-fuchsia-600" />
                    AI Teacher / Headteacher Content Co-Author
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-slate-300">
                    Enter a theme (or use the title below) and let AI auto-populate story pages, word-image puzzles, lyrics, or kindness scenarios!
                  </p>
                </div>
                <button
                  type="button"
                  disabled={isGeneratingPlaygroup}
                  onClick={() => {
                    const slug = currentSelectedTypeObj?.slug as any;
                    if (slug) setAiPlaygroupCategory(slug);
                    if (formTitle.trim()) setAiPlaygroupTheme(formTitle.trim());
                    handleAiGeneratePlaygroupSuite('populate_studio');
                  }}
                  className="px-4 py-2 rounded-xl bg-gradient-to-r from-fuchsia-600 to-indigo-600 hover:from-fuchsia-700 hover:to-indigo-700 text-white text-xs font-black shadow-sm whitespace-nowrap transition"
                >
                  {isGeneratingPlaygroup ? 'Generating with AI...' : '✨ Auto-Fill with AI'}
                </button>
              </div>

              {/* Core Information Section */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1">
                    Activity Title *
                  </label>
                  <input
                    type="text"
                    required
                    value={formTitle}
                    onChange={(e) => setFormTitle(e.target.value)}
                    placeholder="e.g. Safari Animal Word Match, Rainbow Drawing..."
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold text-slate-900 dark:text-white"
                  />
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1">
                    Activity Category *
                  </label>
                  <select
                    value={formTypeId}
                    onChange={(e) => setFormTypeId(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium text-slate-900 dark:text-white"
                  >
                    {types.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.icon || '🎯'} {t.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1">
                    Age Group / Class
                  </label>
                  <select
                    value={formAgeGroup}
                    onChange={(e) => setFormAgeGroup(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium text-slate-900 dark:text-white"
                  >
                    <option value="EARLY_YEARS">Playgroup & Nursery (Ages 3-5)</option>
                    <option value="PRE_PRIMARY_1">Pre-Primary 1 (PP1 / Ages 4-6)</option>
                    <option value="PRE_PRIMARY_2">Pre-Primary 2 (PP2 / Ages 5-7)</option>
                    <option value="LOWER_PRIMARY">Lower Primary (Grade 1-3)</option>
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1">
                    Short Description
                  </label>
                  <textarea
                    rows={2}
                    value={formDescription}
                    onChange={(e) => setFormDescription(e.target.value)}
                    placeholder="Brief summary displayed on student cards..."
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1">
                    Instructions for Pupil
                  </label>
                  <textarea
                    rows={2}
                    value={formInstructions}
                    onChange={(e) => setFormInstructions(e.target.value)}
                    placeholder="Simple visual or spoken instructions for the child..."
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                  />
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1">
                    Estimated Duration (Mins)
                  </label>
                  <input
                    type="number"
                    value={formDuration}
                    onChange={(e) => setFormDuration(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                  />
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1">
                    Reward Points / Stars
                  </label>
                  <input
                    type="number"
                    value={formPoints}
                    onChange={(e) => setFormPoints(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              {/* COVER IMAGE UPLOADER USING NEW MEDIA UPLOAD ENGINE */}
              <div className="bg-slate-50 dark:bg-slate-800/40 p-4 rounded-2xl border border-slate-200 dark:border-slate-700 space-y-3">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                    <PhotoIcon className="h-4 w-4 text-indigo-600" />
                    Cover Image & Thumbnail (Using New Media Upload Engine)
                  </label>
                  <button
                    type="button"
                    onClick={() => openMediaUploader('cover', 'image')}
                    className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold transition flex items-center gap-1 shadow-sm"
                  >
                    <DocumentArrowUpIcon className="h-4 w-4" />
                    Upload / Select Media 📷
                  </button>
                </div>

                {formMediaUrl ? (
                  <div className="flex items-center gap-4 bg-white dark:bg-slate-900 p-2.5 rounded-xl border border-slate-200 dark:border-slate-700">
                    <img src={formMediaUrl} alt="Cover Preview" className="h-16 w-24 object-cover rounded-lg" />
                    <div className="flex-1 truncate text-xs text-slate-600 dark:text-slate-300">
                      <span className="font-mono text-[11px] block truncate">{formMediaUrl}</span>
                      <span className="text-[10px] text-emerald-600 font-bold">✓ Media Linked</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setFormMediaUrl('')}
                      className="text-rose-500 hover:text-rose-700 text-xs font-bold px-2"
                    >
                      Remove
                    </button>
                  </div>
                ) : (
                  <p className="text-[11px] text-slate-500">
                    No custom cover image selected yet. Click the button above to upload a high-resolution image via direct-to-storage upload.
                  </p>
                )}
              </div>

              {/* MODULAR CATEGORY-SPECIFIC BUILDER */}

              {/* SUB-BUILDER 1: DRAWING & ART */}
              {currentSelectedTypeObj?.slug === 'drawing' && (
                <div className="bg-blue-50/50 dark:bg-slate-800/50 p-5 rounded-2xl border border-blue-200 dark:border-slate-700 space-y-4">
                  <h3 className="text-xs font-bold text-blue-900 dark:text-blue-300 flex items-center gap-1.5 uppercase tracking-wider">
                    🎨 Drawing Canvas & Tracing Configuration
                  </h3>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1">
                        Drawing Activity Mode
                      </label>
                      <select
                        value={formDrawingMode}
                        onChange={(e: any) => setFormDrawingMode(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium"
                      >
                        <option value="tracing">Letter / Number Tracing (Dotted Lines)</option>
                        <option value="free-draw">Free Canvas & Creative Sketching</option>
                        <option value="coloring">Coloring Page with Outline Template</option>
                      </select>
                    </div>

                    {formDrawingMode === 'tracing' && (
                      <div>
                        <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1">
                          Tracing Character / Letter
                        </label>
                        <input
                          type="text"
                          maxLength={3}
                          value={formDrawingTemplateChar}
                          onChange={(e) => setFormDrawingTemplateChar(e.target.value.toUpperCase())}
                          placeholder="e.g. A, B, 1, 2..."
                          className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold text-center uppercase"
                        />
                      </div>
                    )}
                  </div>

                  {formDrawingMode === 'coloring' && (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                          Coloring Outline Template (Image)
                        </label>
                        <button
                          type="button"
                          onClick={() => openMediaUploader('outline', 'image')}
                          className="text-xs font-bold text-indigo-600 hover:underline"
                        >
                          + Upload Coloring Sheet
                        </button>
                      </div>
                      {formDrawingOutlineUrl && (
                        <div className="flex items-center gap-3 bg-white p-2 rounded-xl border">
                          <img src={formDrawingOutlineUrl} alt="Outline" className="h-12 w-12 object-contain" />
                          <span className="text-xs text-slate-600 truncate flex-1">{formDrawingOutlineUrl}</span>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Step-by-Step Drawing Prompts */}
                  <div className="space-y-2">
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block">
                      Drawing Guidance Prompts (Steps)
                    </label>
                    {formDrawingPrompts.map((prompt, idx) => (
                      <div key={idx} className="flex items-center gap-2">
                        <span className="text-xs font-bold text-slate-400 font-mono">{idx + 1}.</span>
                        <input
                          type="text"
                          value={prompt}
                          onChange={(e) => {
                            const val = e.target.value;
                            setFormDrawingPrompts((prev) => prev.map((p, i) => (i === idx ? val : p)));
                          }}
                          className="flex-1 px-3 py-1.5 rounded-lg border text-xs bg-white dark:bg-slate-800"
                        />
                        <button
                          type="button"
                          onClick={() => setFormDrawingPrompts((prev) => prev.filter((_, i) => i !== idx))}
                          className="text-rose-500 font-bold px-2 text-xs"
                        >
                          ✕
                        </button>
                      </div>
                    ))}
                    <button
                      type="button"
                      onClick={() => setFormDrawingPrompts((prev) => [...prev, 'New step...'])}
                      className="text-xs text-indigo-600 font-bold hover:underline"
                    >
                      + Add Guidance Step
                    </button>
                  </div>
                </div>
              )}

              {/* SUB-BUILDER 2: STORY TIME */}
              {currentSelectedTypeObj?.slug === 'story-time' && (
                <div className="bg-emerald-50/50 dark:bg-slate-800/50 p-5 rounded-2xl border border-emerald-200 dark:border-slate-700 space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-bold text-emerald-900 dark:text-emerald-300 flex items-center gap-1.5 uppercase tracking-wider">
                      📖 Story Carousel & Audio Pages
                    </h3>
                    <button
                      type="button"
                      onClick={() =>
                        setFormStoryPages((prev) => [
                          ...prev,
                          {
                            id: `p-${prev.length + 1}`,
                            text: 'New story page text...',
                            imageUrl: 'https://images.unsplash.com/photo-1518495973542-4542c06a5843?auto=format&fit=crop&w=800&q=80',
                          },
                        ])
                      }
                      className="px-3 py-1 bg-emerald-600 text-white rounded-lg text-xs font-bold shadow-sm"
                    >
                      + Add Story Page
                    </button>
                  </div>

                  <div className="space-y-4">
                    {formStoryPages.map((page, idx) => (
                      <div
                        key={idx}
                        className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-700 space-y-3"
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                            Page {idx + 1}
                          </span>
                          {formStoryPages.length > 1 && (
                            <button
                              type="button"
                              onClick={() => setFormStoryPages((prev) => prev.filter((_, i) => i !== idx))}
                              className="text-rose-500 font-bold text-xs"
                            >
                              Remove Page
                            </button>
                          )}
                        </div>

                        <div>
                          <label className="text-[11px] font-bold text-slate-500 block mb-1">
                            Page Narration Text:
                          </label>
                          <textarea
                            rows={2}
                            value={page.text}
                            onChange={(e) => {
                              const val = e.target.value;
                              setFormStoryPages((prev) =>
                                prev.map((p, i) => (i === idx ? { ...p, text: val } : p))
                              );
                            }}
                            className="w-full px-3 py-1.5 text-xs rounded-lg border bg-white dark:bg-slate-800"
                          />
                        </div>

                        <div className="flex items-center justify-between gap-3">
                          <div className="flex items-center gap-2 truncate flex-1">
                            {page.imageUrl && (
                              <img src={page.imageUrl} alt="Page thumbnail" className="h-10 w-14 object-cover rounded" />
                            )}
                            <span className="text-[11px] text-slate-500 font-mono truncate">{page.imageUrl}</span>
                          </div>
                          <button
                            type="button"
                            onClick={() => openMediaUploader('storyPage', 'image', idx)}
                            className="px-2.5 py-1 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 rounded-lg text-xs font-bold transition whitespace-nowrap"
                          >
                            Upload Illustration 🎨
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Reading Comprehension Question */}
                  <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-700 space-y-3">
                    <label className="text-xs font-bold text-slate-800 dark:text-slate-200 block">
                      Reading Comprehension Quiz Question (Optional):
                    </label>
                    <input
                      type="text"
                      value={formStoryQuestion}
                      onChange={(e) => setFormStoryQuestion(e.target.value)}
                      placeholder="e.g. Who did the little bear meet on his path?"
                      className="w-full px-3 py-1.5 text-xs rounded-lg border bg-white dark:bg-slate-800"
                    />

                    <div className="space-y-1.5">
                      <label className="text-[11px] font-bold text-slate-500 block">Choices:</label>
                      {formStoryOptions.map((opt, oIdx) => (
                        <div key={oIdx} className="flex items-center gap-2">
                          <input
                            type="radio"
                            name="correctAnswer"
                            checked={formStoryAnswerIndex === oIdx}
                            onChange={() => setFormStoryAnswerIndex(oIdx)}
                            title="Mark as correct answer"
                          />
                          <input
                            type="text"
                            value={opt}
                            onChange={(e) => {
                              const val = e.target.value;
                              setFormStoryOptions((prev) => prev.map((o, i) => (i === oIdx ? val : o)));
                            }}
                            className="flex-1 px-3 py-1 text-xs rounded-lg border bg-white dark:bg-slate-800"
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* SUB-BUILDER 3: PUZZLE & MATCHING */}
              {currentSelectedTypeObj?.slug === 'puzzle-play' && (
                <div className="bg-amber-50/50 dark:bg-slate-800/50 p-5 rounded-2xl border border-amber-200 dark:border-slate-700 space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-bold text-amber-900 dark:text-amber-300 flex items-center gap-1.5 uppercase tracking-wider">
                      🧩 Word-to-Image Matching Pairs
                    </h3>
                    <button
                      type="button"
                      onClick={() =>
                        setFormMatchPairs((prev) => [
                          ...prev,
                          { id: String(prev.length + 1), word: 'New Word', image: '🌟', hint: 'Fun item' },
                        ])
                      }
                      className="px-3 py-1 bg-amber-600 text-white rounded-lg text-xs font-bold shadow-sm"
                    >
                      + Add Pair
                    </button>
                  </div>

                  <div className="space-y-3">
                    {formMatchPairs.map((pair, idx) => (
                      <div
                        key={idx}
                        className="flex flex-col sm:flex-row items-center gap-3 bg-white dark:bg-slate-900 p-3 rounded-xl border border-slate-200 dark:border-slate-700"
                      >
                        <div className="w-full sm:w-1/3">
                          <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1">Word / Label</label>
                          <input
                            type="text"
                            value={pair.word}
                            onChange={(e) => {
                              const val = e.target.value;
                              setFormMatchPairs((prev) =>
                                prev.map((pr, i) => (i === idx ? { ...pr, word: val } : pr))
                              );
                            }}
                            className="w-full px-3 py-1.5 text-xs rounded-lg border bg-white dark:bg-slate-800 font-bold"
                          />
                        </div>

                        <div className="w-full sm:w-1/3">
                          <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1">
                            Emoji or Image
                          </label>
                          <div className="flex items-center gap-2">
                            <input
                              type="text"
                              value={pair.image}
                              onChange={(e) => {
                                const val = e.target.value;
                                setFormMatchPairs((prev) =>
                                  prev.map((pr, i) => (i === idx ? { ...pr, image: val } : pr))
                                );
                              }}
                              className="w-full px-3 py-1.5 text-xs rounded-lg border bg-white dark:bg-slate-800 text-center text-lg"
                            />
                            <button
                              type="button"
                              onClick={() => openMediaUploader('puzzlePair', 'image', idx)}
                              className="p-2 bg-indigo-50 text-indigo-700 rounded-lg hover:bg-indigo-100"
                              title="Upload Photo for this word"
                            >
                              📷
                            </button>
                          </div>
                        </div>

                        <div className="w-full sm:w-1/3 flex items-center gap-2">
                          <div className="flex-1">
                            <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1">Hint</label>
                            <input
                              type="text"
                              value={pair.hint || ''}
                              onChange={(e) => {
                                const val = e.target.value;
                                setFormMatchPairs((prev) =>
                                  prev.map((pr, i) => (i === idx ? { ...pr, hint: val } : pr))
                                );
                              }}
                              placeholder="Hint for pupil..."
                              className="w-full px-3 py-1.5 text-xs rounded-lg border bg-white dark:bg-slate-800"
                            />
                          </div>
                          {formMatchPairs.length > 2 && (
                            <button
                              type="button"
                              onClick={() => setFormMatchPairs((prev) => prev.filter((_, i) => i !== idx))}
                              className="text-rose-500 font-bold text-xs p-2 mt-4"
                            >
                              ✕
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* SUB-BUILDER 4: SING-ALONG */}
              {currentSelectedTypeObj?.slug === 'sing-along' && (
                <div className="bg-rose-50/50 dark:bg-slate-800/50 p-5 rounded-2xl border border-rose-200 dark:border-slate-700 space-y-4">
                  <h3 className="text-xs font-bold text-rose-900 dark:text-rose-300 flex items-center gap-1.5 uppercase tracking-wider">
                    🎵 Music Media & Karaoke Synchronizer
                  </h3>

                  <div className="flex items-center gap-4">
                    <button
                      type="button"
                      onClick={() => setFormMediaType('audio')}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold transition ${
                        formMediaType === 'audio' ? 'bg-rose-600 text-white' : 'bg-white text-slate-600 border'
                      }`}
                    >
                      🎧 Audio Track
                    </button>
                    <button
                      type="button"
                      onClick={() => setFormMediaType('video')}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold transition ${
                        formMediaType === 'video' ? 'bg-rose-600 text-white' : 'bg-white text-slate-600 border'
                      }`}
                    >
                      🎬 Video Track
                    </button>
                    <button
                      type="button"
                      onClick={() => openMediaUploader('singAlong', formMediaType === 'video' ? 'video' : 'book')}
                      className="ml-auto px-3 py-1.5 bg-indigo-600 text-white rounded-xl text-xs font-bold hover:bg-indigo-700 transition"
                    >
                      Upload Audio / Video 📁
                    </button>
                  </div>

                  <div>
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1">
                      Lyrics Text (One line per verse)
                    </label>
                    <textarea
                      rows={4}
                      value={formLyricsText}
                      onChange={(e) => setFormLyricsText(e.target.value)}
                      placeholder="Type or paste song lyrics..."
                      className="w-full px-3.5 py-2 rounded-xl border bg-white dark:bg-slate-800 text-xs font-mono"
                    />
                  </div>
                </div>
              )}

              {/* SUB-BUILDER 5: MAKE FRIENDS / SEL */}
              {currentSelectedTypeObj?.slug === 'make-friends' && (
                <div className="bg-purple-50/50 dark:bg-slate-800/50 p-5 rounded-2xl border border-purple-200 dark:border-slate-700 space-y-4">
                  <h3 className="text-xs font-bold text-purple-900 dark:text-purple-300 flex items-center gap-1.5 uppercase tracking-wider">
                    🤝 Social-Emotional Scenario Builder
                  </h3>

                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                    <div className="sm:col-span-3">
                      <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1">
                        Scenario Title
                      </label>
                      <input
                        type="text"
                        value={formFriendScenarioTitle}
                        onChange={(e) => setFormFriendScenarioTitle(e.target.value)}
                        className="w-full px-3 py-1.5 rounded-xl border bg-white dark:bg-slate-800 text-xs font-bold"
                      />
                    </div>
                    <div>
                      <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1">
                        Scenario Icon
                      </label>
                      <input
                        type="text"
                        value={formFriendScenarioIcon}
                        onChange={(e) => setFormFriendScenarioIcon(e.target.value)}
                        className="w-full px-3 py-1.5 rounded-xl border bg-white dark:bg-slate-800 text-center text-lg"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1">
                      Dilemma / Situation Prompt
                    </label>
                    <textarea
                      rows={2}
                      value={formFriendScenarioText}
                      onChange={(e) => setFormFriendScenarioText(e.target.value)}
                      placeholder="Describe what happened in the classroom or playground..."
                      className="w-full px-3.5 py-2 rounded-xl border bg-white dark:bg-slate-800 text-xs"
                    />
                  </div>

                  <div className="space-y-3">
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block">
                      Pupil Choice Options & Encouraging Feedback:
                    </label>
                    {formFriendOptions.map((opt, idx) => (
                      <div
                        key={idx}
                        className="p-3 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-700 space-y-2"
                      >
                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            value={opt.text}
                            onChange={(e) => {
                              const val = e.target.value;
                              setFormFriendOptions((prev) =>
                                prev.map((o, i) => (i === idx ? { ...o, text: val } : o))
                              );
                            }}
                            placeholder="Choice option text..."
                            className="flex-1 px-3 py-1.5 rounded-lg border text-xs font-medium"
                          />
                          <select
                            value={opt.isPositive ? 'positive' : 'learning'}
                            onChange={(e) => {
                              const isPos = e.target.value === 'positive';
                              setFormFriendOptions((prev) =>
                                prev.map((o, i) => (i === idx ? { ...o, isPositive: isPos } : o))
                              );
                            }}
                            className="text-xs px-2 py-1.5 rounded-lg border"
                          >
                            <option value="positive">Kind Action 🌟</option>
                            <option value="learning">Discussion Point 💭</option>
                          </select>
                        </div>
                        <input
                          type="text"
                          value={opt.feedback}
                          onChange={(e) => {
                            const val = e.target.value;
                            setFormFriendOptions((prev) =>
                              prev.map((o, i) => (i === idx ? { ...o, feedback: val } : o))
                            );
                          }}
                          placeholder="Feedback message displayed to child when chosen..."
                          className="w-full px-3 py-1 rounded-lg border text-[11px] text-slate-500"
                        />
                      </div>
                    ))}
                  </div>

                  <div>
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1">
                      Reflection & Teacher Discussion Question
                    </label>
                    <input
                      type="text"
                      value={formFriendReflection}
                      onChange={(e) => setFormFriendReflection(e.target.value)}
                      className="w-full px-3 py-1.5 rounded-xl border bg-white dark:bg-slate-800 text-xs"
                    />
                  </div>
                </div>
              )}

              {/* Publication Status & Action Buttons */}
              <div className="flex items-center justify-between pt-4 border-t border-slate-200 dark:border-slate-800">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formIsPublished}
                    onChange={(e) => setFormIsPublished(e.target.checked)}
                    className="h-4 w-4 rounded text-indigo-600 focus:ring-indigo-500"
                  />
                  <span className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    Publish immediately to Pupil Play Hub
                  </span>
                </label>

                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setShowModal(false)}
                    className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-600"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isLoading}
                    className="px-6 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-black shadow-md shadow-indigo-600/30 transition active:scale-95"
                  >
                    {isLoading ? 'Saving Activity...' : editingActivity ? 'Save Changes' : 'Create & Publish Activity 🚀'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
