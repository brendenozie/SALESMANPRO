"use client";

import React, { useState, useMemo, useRef, useEffect } from "react";
import Hls from "hls.js";
import {
  ArchiveBoxIcon,
  PlusCircleIcon,
  TrashIcon,
  VideoCameraIcon,
  DocumentTextIcon,
  CheckCircleIcon,
  ClipboardDocumentIcon,
  ArrowDownTrayIcon,
  GlobeAltIcon,
  ArrowUpIcon,
  ArrowDownIcon,
  ClockIcon,
} from "@heroicons/react/24/outline";
import LessonActivityAuthoringEditor from "@/components/learning/LessonActivityAuthoringEditor";
import MediaUploadGateway, { UploadedMediaItem } from "@/components/media/MediaUploadGateway";
import { LearningActivityDefinition } from "@/lib/learning-engine/activityEngine";

export interface BuilderLesson {
  id: string;
  title: string;
  description?: string;
  content?: string;
  videoUrl?: string;
  type: "Video" | "Text" | "Quiz" | "Download";
  duration: string;
  order?: number;
  dripDays?: number;
  objectives?: string[];
  isFreePreview?: boolean;
  isPublished?: boolean;
  activities?: LearningActivityDefinition[];
}

export interface BuilderModule {
  id: string;
  title: string;
  description?: string;
  order?: number;
  isPublished?: boolean;
  lessons: BuilderLesson[];
}

export interface BuilderCourse {
  id: string;
  title: string;
  description: string;
  code?: string;
  price?: number;
  status: string;
  modules: BuilderModule[];
}

interface CourseBuilderClientProps {
  companyId: string;
  slug: string;
  initialCourses?: BuilderCourse[];
}

const getLessonIcon = (type: BuilderLesson["type"]) => {
  switch (type) {
    case "Video":
      return VideoCameraIcon;
    case "Text":
      return DocumentTextIcon;
    case "Quiz":
      return ClipboardDocumentIcon;
    case "Download":
      return ArrowDownTrayIcon;
    default:
      return DocumentTextIcon;
  }
};

export default function CourseBuilderClient({
  companyId,
  slug,
  initialCourses = [],
}: CourseBuilderClientProps) {
  const [courses, setCourses] = useState<BuilderCourse[]>(initialCourses);
  const [selectedCourseId, setSelectedCourseId] = useState<string>(
    initialCourses[0]?.id || ""
  );
  const [selectedLessonId, setSelectedLessonId] = useState<string | null>(
    initialCourses[0]?.modules?.[0]?.lessons?.[0]?.id || null
  );
  const [saving, setSaving] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [newCourseTitle, setNewCourseTitle] = useState("");
  const [newModuleTitle, setNewModuleTitle] = useState("");
  const [newLessonTitles, setNewLessonTitles] = useState<Record<string, string>>({});
  const [aiOutlineTopic, setAiOutlineTopic] = useState("");
  const [aiOutlineDraft, setAiOutlineDraft] = useState<string | null>(null);
  const [aiGenerating, setAiGenerating] = useState(false);

  const handleGenerateAIOutline = async () => {
    const topic = aiOutlineTopic.trim() || course?.title || newCourseTitle.trim();
    if (!topic) {
      setStatusMessage("Enter a topic or select a course first.");
      return;
    }
    setAiGenerating(true);
    setStatusMessage(null);
    try {
      const res = await fetch("/api/lms/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyId,
          action: "INSTRUCTOR_OUTLINE",
          topic,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setStatusMessage(json.message || "Unable to generate AI outline.");
        return;
      }
      setAiOutlineDraft(json.data?.outline || "");
    } catch {
      setStatusMessage("Network error generating AI outline.");
    } finally {
      setAiGenerating(false);
    }
  };

  const handleSubmitForReview = async () => {
    if (!course) return;
    setSaving(true);
    setStatusMessage(null);
    try {
      const res = await fetch(`/api/lms/courses/${course.id}/review`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyId,
          action: "SUBMIT_FOR_REVIEW",
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setStatusMessage(json.message || "Could not submit course for review.");
        return;
      }
      setStatusMessage("Course submitted for Academy Admin review!");
    } catch {
      setStatusMessage("Network error submitting course for review.");
    } finally {
      setSaving(false);
    }
  };

  const course = useMemo(
    () => courses.find((c) => c.id === selectedCourseId) || null,
    [courses, selectedCourseId]
  );

  const { selectedModule, selectedLesson } = useMemo(() => {
    if (!course) return { selectedModule: undefined, selectedLesson: undefined };
    for (const mod of course.modules) {
      const found = mod.lessons.find((l) => l.id === selectedLessonId);
      if (found) return { selectedModule: mod, selectedLesson: found };
    }
    return { selectedModule: undefined, selectedLesson: undefined };
  }, [course, selectedLessonId]);

  useEffect(() => {
    const videoEl = videoPreviewRef.current;
    const src = selectedLesson?.videoUrl?.trim();
    if (!videoEl || !src) return;
    if (src.endsWith(".m3u8") && Hls.isSupported()) {
      const hls = new Hls();
      hls.loadSource(src);
      hls.attachMedia(videoEl);
      return () => hls.destroy();
    }
    videoEl.src = src;
  }, [selectedLesson?.videoUrl]);

  const handleCreateCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCourseTitle.trim()) return;
    setSaving(true);
    setStatusMessage(null);
    try {
      const code = `${newCourseTitle
        .replace(/[^A-Za-z0-9]/g, "")
        .slice(0, 6)
        .toUpperCase() || "CRS"}-${Math.floor(100 + Math.random() * 900)}`;
      const res = await fetch("/api/admin/courses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: newCourseTitle.trim(),
          code,
          companyId,
          courseType: "ONLINE_COURSE",
          status: "DRAFT",
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.message || "Failed to create course");
      }
      const created: BuilderCourse = {
        id: json.data.id,
        title: json.data.title,
        description: json.data.description || "",
        code: json.data.code,
        price: json.data.price ?? 0,
        status: json.data.status || "DRAFT",
        modules: [],
      };
      setCourses((prev) => [created, ...prev]);
      setSelectedCourseId(created.id);
      setSelectedLessonId(null);
      setNewCourseTitle("");
      setStatusMessage("Course created.");
    } catch (err: any) {
      setStatusMessage(err.message || "Error creating course");
    } finally {
      setSaving(false);
    }
  };

  const handleAddModule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!course || !newModuleTitle.trim()) return;
    setSaving(true);
    setStatusMessage(null);
    try {
      const res = await fetch("/api/admin/course-modules", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: newModuleTitle.trim(),
          courseId: course.id,
          companyId,
          order: course.modules.length + 1,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.message || "Failed to create module");
      const createdMod: BuilderModule = {
        id: json.data.id,
        title: json.data.title,
        description: json.data.description || "",
        order: json.data.order,
        isPublished: json.data.isPublished,
        lessons: [],
      };
      setCourses((prev) =>
        prev.map((c) => (c.id === course.id ? { ...c, modules: [...c.modules, createdMod] } : c))
      );
      setNewModuleTitle("");
      setStatusMessage("Module added.");
    } catch (err: any) {
      setStatusMessage(err.message || "Error adding module");
    } finally {
      setSaving(false);
    }
  };

  const handleAddLesson = async (moduleId: string) => {
    const lessonTitle = (newLessonTitles[moduleId] || "").trim();
    if (!course || !lessonTitle) return;
    setSaving(true);
    setStatusMessage(null);
    try {
      const res = await fetch("/api/admin/course-lessons", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          moduleId,
          companyId,
          title: lessonTitle,
          duration: 10,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.message || "Failed to add lesson");
      const createdLesson: BuilderLesson = {
        id: json.data.id,
        title: json.data.title,
        description: json.data.description || "",
        content: json.data.content || "",
        videoUrl: json.data.videoUrl || "",
        duration: json.data.duration ? `${json.data.duration} min` : "10 min",
        isFreePreview: Boolean(json.data.isFreePreview),
        isPublished: Boolean(json.data.isPublished),
        type: json.data.videoUrl ? "Video" : "Text",
      };
      setCourses((prev) =>
        prev.map((c) =>
          c.id === course.id
            ? {
              ...c,
              modules: c.modules.map((m) =>
                m.id === moduleId ? { ...m, lessons: [...m.lessons, createdLesson] } : m
              ),
            }
            : c
        )
      );
      setSelectedLessonId(createdLesson.id);
      setNewLessonTitles((prev) => ({ ...prev, [moduleId]: "" }));
      setStatusMessage("Lesson created.");
    } catch (err: any) {
      setStatusMessage(err.message || "Error adding lesson");
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteModule = async (moduleId: string) => {
    if (!course) return;
    if (!confirm("Delete this module and all its lessons? This cannot be undone.")) return;
    setSaving(true);
    try {
      const res = await fetch(
        `/api/admin/course-modules/${moduleId}?companyId=${encodeURIComponent(companyId)}`,
        { method: "DELETE" }
      );
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.message || "Failed to delete module");
      setCourses((prev) =>
        prev.map((c) =>
          c.id === course.id ? { ...c, modules: c.modules.filter((m) => m.id !== moduleId) } : c
        )
      );
      setStatusMessage("Module deleted.");
    } catch (err: any) {
      setStatusMessage(err.message || "Error deleting module");
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteLesson = async (lessonId: string) => {
    if (!course) return;
    if (!confirm("Delete this lesson? This cannot be undone.")) return;
    setSaving(true);
    try {
      const res = await fetch(
        `/api/admin/course-lessons/${lessonId}?companyId=${encodeURIComponent(companyId)}`,
        { method: "DELETE" }
      );
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.message || "Failed to delete lesson");
      setCourses((prev) =>
        prev.map((c) =>
          c.id === course.id
            ? {
                ...c,
                modules: c.modules.map((m) => ({
                  ...m,
                  lessons: m.lessons.filter((l) => l.id !== lessonId),
                })),
              }
            : c
        )
      );
      if (selectedLessonId === lessonId) {
        setSelectedLessonId(null);
      }
      setStatusMessage("Lesson deleted.");
    } catch (err: any) {
      setStatusMessage(err.message || "Error deleting lesson");
    } finally {
      setSaving(false);
    }
  };

  const videoPreviewRef = useRef<HTMLVideoElement | null>(null);
  const [draggedModuleId, setDraggedModuleId] = useState<string | null>(null);
  const [draggedLesson, setDraggedLesson] = useState<{ moduleId: string; lessonId: string } | null>(null);

  const handleSaveLesson = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!course || !selectedLesson) return;
    setSaving(true);
    try {
      const numericDuration = parseFloat(selectedLesson.duration) || 10;
      const cleanObjectives = (selectedLesson.objectives || []).filter((o) => !o.startsWith("__dripDays:"));
      const dripDays = Math.max(0, Number(selectedLesson.dripDays || 0));
      const objectivesPayload = dripDays > 0 ? [`__dripDays:${dripDays}`, ...cleanObjectives] : cleanObjectives;
      const res = await fetch(`/api/admin/course-lessons/${selectedLesson.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyId,
          title: selectedLesson.title,
          description: selectedLesson.description,
          content: selectedLesson.content,
          videoUrl: selectedLesson.videoUrl,
          duration: numericDuration,
          isPublished: selectedLesson.isPublished,
          isFreePreview: selectedLesson.isFreePreview,
          objectives: objectivesPayload,
          activities: Array.isArray(selectedLesson.activities) ? selectedLesson.activities : [],
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.message || "Failed to save lesson");
      setStatusMessage("Lesson saved to database.");
    } catch (err: any) {
      setStatusMessage(err.message || "Error saving lesson");
    } finally {
      setSaving(false);
    }
  };

  const reorderModules = async (fromId: string, toId: string) => {
    if (!course || fromId === toId) return;
    const list = [...course.modules];
    const fromIdx = list.findIndex((m) => m.id === fromId);
    const toIdx = list.findIndex((m) => m.id === toId);
    if (fromIdx < 0 || toIdx < 0) return;
    const [moved] = list.splice(fromIdx, 1);
    list.splice(toIdx, 0, moved);
    const reindexed = list.map((m, i) => ({ ...m, order: i + 1 }));
    setCourses((prev) => prev.map((c) => (c.id === course.id ? { ...c, modules: reindexed } : c)));
    await Promise.all(
      reindexed.map((m) =>
        fetch(`/api/admin/course-modules/${m.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ companyId, order: m.order }),
        }).catch(() => null)
      )
    );
    setStatusMessage("Module order saved.");
  };

  const reorderLessons = async (moduleId: string, fromId: string, toId: string) => {
    if (!course || fromId === toId) return;
    const mod = course.modules.find((m) => m.id === moduleId);
    if (!mod) return;
    const list = [...mod.lessons];
    const fromIdx = list.findIndex((l) => l.id === fromId);
    const toIdx = list.findIndex((l) => l.id === toId);
    if (fromIdx < 0 || toIdx < 0) return;
    const [moved] = list.splice(fromIdx, 1);
    list.splice(toIdx, 0, moved);
    const reindexed = list.map((l, i) => ({ ...l, order: i + 1 }));
    setCourses((prev) =>
      prev.map((c) =>
        c.id === course.id
          ? { ...c, modules: c.modules.map((m) => (m.id === moduleId ? { ...m, lessons: reindexed } : m)) }
          : c
      )
    );
    await Promise.all(
      reindexed.map((l) =>
        fetch(`/api/admin/course-lessons/${l.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ companyId, order: l.order }),
        }).catch(() => null)
      )
    );
    setStatusMessage("Lesson order saved.");
  };

  const handleVideoUploaded = (uploaded: UploadedMediaItem[]) => {
    const done = uploaded.find((u) => u.status === "completed" && u.url);
    if (done?.url) {
      updateSelectedLessonField({ videoUrl: done.url, type: "Video" });
      setStatusMessage(`Video "${done.fileName}" uploaded and attached.`);
    }
  };

  const handleResourceUploaded = (uploaded: UploadedMediaItem[]) => {
    const done = uploaded.filter((u) => u.status === "completed" && u.url);
    if (done.length > 0 && selectedLesson) {
      const links = done.map((d) => `\n- [${d.fileName}](${d.url})`).join("");
      const nextContent = `${selectedLesson.content || ""}${links}`.trim();
      updateSelectedLessonField({ content: nextContent });
      setStatusMessage(`${done.length} resource file(s) attached to lesson notes.`);
    }
  };

  const updateSelectedLessonField = (patch: Partial<BuilderLesson>) => {
    if (!course || !selectedLesson) return;
    setCourses((prev) =>
      prev.map((c) =>
        c.id === course.id
          ? {
            ...c,
            modules: c.modules.map((m) => ({
              ...m,
              lessons: m.lessons.map((l) => (l.id === selectedLesson.id ? { ...l, ...patch } : l)),
            })),
          }
          : c
      )
    );
  };

  const handleTogglePublishCourse = async () => {
    if (!course) return;
    const nextStatus = course.status === "PUBLISHED" ? "DRAFT" : "PUBLISHED";
    setSaving(true);
    try {
      const res = await fetch(`/api/admin/courses/${course.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyId,
          status: nextStatus,
          isPublicStorefront: nextStatus === "PUBLISHED",
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.message || "Failed to update course status");
      setCourses((prev) =>
        prev.map((c) => (c.id === course.id ? { ...c, status: nextStatus } : c))
      );
      setStatusMessage(nextStatus === "PUBLISHED" ? "Course published." : "Course unpublished to draft.");
    } catch (err: any) {
      setStatusMessage(err.message || "Error updating course status");
    } finally {
      setSaving(false);
    }
  };

  const updateSelectedCourseField = (patch: Partial<BuilderCourse>) => {
    if (!course) return;
    setCourses((prev) =>
      prev.map((c) => (c.id === course.id ? { ...c, ...patch } : c))
    );
  };

  const handleSaveCourseDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!course) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/admin/courses/${course.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyId,
          title: course.title,
          description: course.description,
          price: Number(course.price || 0),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.message || "Failed to save course details");
      setStatusMessage("Course details updated.");
    } catch (err: any) {
      setStatusMessage(err.message || "Error updating course details");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="p-6 md:p-8 space-y-6 bg-slate-50 dark:bg-slate-950 min-h-screen">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white">
            Online Course Builder
          </h1>
          <p className="text-sm text-slate-500">
            Create courses, structure curriculum modules, and publish lessons ({slug}).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <form onSubmit={handleCreateCourse} className="flex items-center gap-2">
            <input
              type="text"
              value={newCourseTitle}
              onChange={(e) => setNewCourseTitle(e.target.value)}
              placeholder="New course title..."
              className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
            />
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-sm font-semibold flex items-center gap-1.5"
            >
              <PlusCircleIcon className="w-4 h-4" />
              New Course
            </button>
          </form>
          {course && (
            <button
              type="button"
              disabled={saving}
              onClick={handleSubmitForReview}
              className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold"
            >
              Submit for Review
            </button>
          )}
          <button
            type="button"
            disabled={aiGenerating}
            onClick={handleGenerateAIOutline}
            className="px-4 py-2 rounded-xl bg-slate-900 dark:bg-slate-800 hover:bg-slate-800 text-white text-sm font-semibold"
          >
            {aiGenerating ? "Generating..." : "AI Outline"}
          </button>
        </div>
      </div>

      {aiOutlineDraft && (
        <div className="bg-white dark:bg-slate-900 border border-purple-200 dark:border-purple-800 rounded-2xl p-5 space-y-2">
          <div className="flex items-center justify-between">
            <p className="text-xs font-extrabold uppercase tracking-wider text-purple-600">
              AI Course Outline (Editable Draft)
            </p>
            <button
              type="button"
              onClick={() => setAiOutlineDraft(null)}
              className="text-xs font-bold text-slate-400 hover:text-slate-700"
            >
              Dismiss
            </button>
          </div>
          <pre className="text-xs text-slate-700 dark:text-slate-200 whitespace-pre-wrap font-sans leading-relaxed">
            {aiOutlineDraft}
          </pre>
        </div>
      )}

      {statusMessage && (
        <div className="px-4 py-2 rounded-xl bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 text-sm border border-indigo-200 dark:border-indigo-800">
          {statusMessage}
        </div>
      )}

      {courses.length === 0 ? (
        <div className="p-10 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 text-center space-y-2">
          <p className="font-semibold text-slate-800 dark:text-slate-200">No courses yet</p>
          <p className="text-sm text-slate-500">Create your first online course above to start building modules and lessons.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="space-y-4">
            <div className="p-4 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-3">
              <label className="text-xs font-bold uppercase text-slate-500">Select Course</label>
              <select
                value={selectedCourseId}
                onChange={(e) => {
                  const nextId = e.target.value;
                  setSelectedCourseId(nextId);
                  const nextCourse = courses.find((c) => c.id === nextId);
                  setSelectedLessonId(nextCourse?.modules?.[0]?.lessons?.[0]?.id || null);
                }}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm"
              >
                {courses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title} ({c.status})
                  </option>
                ))}
              </select>

              {course && (
                <>
                  <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
                    <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-800">
                      {course.status}
                    </span>
                    <button
                      type="button"
                      onClick={handleTogglePublishCourse}
                      disabled={saving}
                      className={`flex items-center gap-1 text-xs px-3 py-1.5 text-white font-semibold rounded-lg disabled:opacity-50 ${
                        course.status === "PUBLISHED"
                          ? "bg-slate-600 hover:bg-slate-700"
                          : "bg-amber-500 hover:bg-amber-600"
                      }`}
                    >
                      {course.status === "PUBLISHED" ? (
                        <CheckCircleIcon className="w-4 h-4" />
                      ) : (
                        <GlobeAltIcon className="w-4 h-4" />
                      )}
                      {course.status === "PUBLISHED" ? "Unpublish" : "Publish Course"}
                    </button>
                  </div>

                  <form onSubmit={handleSaveCourseDetails} className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
                    <input
                      type="text"
                      value={course.title}
                      onChange={(e) => updateSelectedCourseField({ title: e.target.value })}
                      placeholder="Course title"
                      className="w-full px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                    />
                    <textarea
                      rows={2}
                      value={course.description || ""}
                      onChange={(e) => updateSelectedCourseField({ description: e.target.value })}
                      placeholder="Course description"
                      className="w-full px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                    />
                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        min={0}
                        step="0.01"
                        value={course.price ?? 0}
                        onChange={(e) => updateSelectedCourseField({ price: Number(e.target.value) })}
                        placeholder="Price"
                        className="w-28 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                      />
                      <button
                        type="submit"
                        disabled={saving}
                        className="ml-auto px-3 py-1.5 rounded-lg bg-slate-800 dark:bg-slate-700 text-white text-xs font-semibold hover:bg-slate-900"
                      >
                        Save Course
                      </button>
                    </div>
                  </form>
                </>
              )}
            </div>

            {course && (
              <div className="p-4 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="font-bold text-slate-900 dark:text-white flex items-center gap-2">
                    <ArchiveBoxIcon className="w-5 h-5 text-purple-500" /> Curriculum Modules
                  </h2>
                </div>

                <form onSubmit={handleAddModule} className="flex gap-2">
                  <input
                    type="text"
                    value={newModuleTitle}
                    onChange={(e) => setNewModuleTitle(e.target.value)}
                    placeholder="Add module title..."
                    className="flex-1 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                  />
                  <button
                    type="submit"
                    disabled={saving}
                    className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-purple-600 text-white text-xs font-semibold"
                  >
                    Add
                  </button>
                </form>

                <div className="space-y-3">
                  {course.modules.map((mod, mIdx) => (
                    <div
                      key={mod.id}
                      draggable
                      onDragStart={() => setDraggedModuleId(mod.id)}
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={() => {
                        if (draggedModuleId && draggedModuleId !== mod.id) {
                          reorderModules(draggedModuleId, mod.id);
                        }
                        setDraggedModuleId(null);
                      }}
                      className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2 cursor-grab active:cursor-grabbing"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-sm text-slate-800 dark:text-slate-200 truncate">
                          {mod.title}
                        </span>
                        <div className="flex items-center gap-0.5 shrink-0">
                          {mIdx > 0 && (
                            <button
                              type="button"
                              onClick={() => reorderModules(mod.id, course.modules[mIdx - 1].id)}
                              className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                              title="Move module up"
                            >
                              <ArrowUpIcon className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {mIdx < course.modules.length - 1 && (
                            <button
                              type="button"
                              onClick={() => reorderModules(mod.id, course.modules[mIdx + 1].id)}
                              className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                              title="Move module down"
                            >
                              <ArrowDownIcon className="w-3.5 h-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleDeleteModule(mod.id)}
                            className="text-red-500 hover:text-red-600 p-1"
                            title="Delete module"
                          >
                            <TrashIcon className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      <div className="space-y-1">
                        {mod.lessons.map((lesson) => {
                          const Icon = getLessonIcon(lesson.type);
                          const isSelected = lesson.id === selectedLessonId;
                          return (
                            <button
                              key={lesson.id}
                              type="button"
                              draggable
                              onDragStart={(e) => {
                                e.stopPropagation();
                                setDraggedLesson({ moduleId: mod.id, lessonId: lesson.id });
                              }}
                              onDragOver={(e) => e.preventDefault()}
                              onDrop={(e) => {
                                e.stopPropagation();
                                if (draggedLesson && draggedLesson.moduleId === mod.id && draggedLesson.lessonId !== lesson.id) {
                                  reorderLessons(mod.id, draggedLesson.lessonId, lesson.id);
                                }
                                setDraggedLesson(null);
                              }}
                              onClick={() => setSelectedLessonId(lesson.id)}
                              className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs flex items-center justify-between ${isSelected
                                  ? "bg-purple-100 text-purple-900 dark:bg-purple-900/40 dark:text-purple-200 font-semibold"
                                  : "hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-400"
                                }`}
                            >
                              <span className="flex items-center gap-1.5 truncate">
                                <Icon className="w-3.5 h-3.5 shrink-0" />
                                <span className="truncate">{lesson.title}</span>
                                {(lesson.dripDays || 0) > 0 && (
                                  <span className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300 text-[9px] font-bold">
                                    Day {lesson.dripDays}
                                  </span>
                                )}
                              </span>
                              <span className="text-[10px] opacity-70">{lesson.duration}</span>
                            </button>
                          );
                        })}
                      </div>

                      <div className="flex gap-1.5 pt-1">
                        <input
                          type="text"
                          value={newLessonTitles[mod.id] || ""}
                          onChange={(e) => setNewLessonTitles((prev) => ({ ...prev, [mod.id]: e.target.value }))}
                          placeholder="New lesson title..."
                          className="flex-1 px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-transparent text-xs"
                        />
                        <button
                          type="button"
                          onClick={() => handleAddLesson(mod.id)}
                          disabled={saving}
                          className="px-2.5 py-1 rounded bg-purple-600 text-white text-xs font-semibold"
                        >
                          + Lesson
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="lg:col-span-2 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6">
            {selectedLesson && selectedModule ? (
              <form onSubmit={handleSaveLesson} className="space-y-4">
                <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
                  <div>
                    <p className="text-xs text-purple-600 font-semibold uppercase">
                      {selectedModule.title}
                    </p>
                    <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                      Edit Lesson
                    </h2>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleDeleteLesson(selectedLesson.id)}
                      disabled={saving}
                      className="px-3 py-2 rounded-xl border border-rose-200 dark:border-rose-800 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-xs font-semibold"
                    >
                      Delete
                    </button>
                    <button
                      type="submit"
                      disabled={saving}
                      className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-sm font-semibold"
                    >
                      {saving ? "Saving..." : "Save Lesson"}
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-4 text-xs">
                  <label className="inline-flex items-center gap-2 cursor-pointer text-slate-700 dark:text-slate-300">
                    <input
                      type="checkbox"
                      checked={Boolean(selectedLesson.isPublished)}
                      onChange={(e) => updateSelectedLessonField({ isPublished: e.target.checked })}
                      className="rounded border-slate-300 dark:border-slate-700"
                    />
                    Published to learners
                  </label>
                  <label className="inline-flex items-center gap-2 cursor-pointer text-slate-700 dark:text-slate-300">
                    <input
                      type="checkbox"
                      checked={Boolean(selectedLesson.isFreePreview)}
                      onChange={(e) => updateSelectedLessonField({ isFreePreview: e.target.checked })}
                      className="rounded border-slate-300 dark:border-slate-700"
                    />
                    Free preview lesson
                  </label>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">Title</label>
                  <input
                    type="text"
                    value={selectedLesson.title}
                    onChange={(e) => updateSelectedLessonField({ title: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent text-sm"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-500 mb-1">
                      Video URL (MP4 / HLS .m3u8)
                    </label>
                    <input
                      type="url"
                      value={selectedLesson.videoUrl || ""}
                      onChange={(e) => updateSelectedLessonField({ videoUrl: e.target.value })}
                      placeholder="https://..."
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-500 mb-1">
                      Duration (minutes)
                    </label>
                    <input
                      type="text"
                      value={selectedLesson.duration}
                      onChange={(e) => updateSelectedLessonField({ duration: e.target.value })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-500 mb-1 flex items-center gap-1">
                      <ClockIcon className="w-3.5 h-3.5" /> Drip Unlock (Days)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={selectedLesson.dripDays || 0}
                      onChange={(e) => updateSelectedLessonField({ dripDays: Math.max(0, Number(e.target.value) || 0) })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent text-sm"
                    />
                  </div>
                </div>

                {selectedLesson.videoUrl && (
                  <div className="rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-black">
                    <video
                      ref={videoPreviewRef}
                      controls
                      className="w-full max-h-56"
                    />
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40 space-y-2">
                    <p className="text-xs font-bold text-slate-700 dark:text-slate-300">
                      Upload Lesson Video (S3 / CDN)
                    </p>
                    <MediaUploadGateway
                      companyId={companyId}
                      mediaType="video"
                      accept="video/*"
                      multiple={false}
                      maxFiles={1}
                      onMediaChanged={handleVideoUploaded}
                    />
                  </div>
                  <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40 space-y-2">
                    <p className="text-xs font-bold text-slate-700 dark:text-slate-300">
                      Upload Downloadable PDF / Workbook
                    </p>
                    <MediaUploadGateway
                      companyId={companyId}
                      mediaType="book"
                      accept=".pdf,.doc,.docx,.ppt,.pptx,.zip"
                      multiple
                      maxFiles={3}
                      onMediaChanged={handleResourceUploaded}
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-500 mb-1">
                    Lesson Content (Markdown / Notes)
                  </label>
                  <textarea
                    rows={8}
                    value={selectedLesson.content || ""}
                    onChange={(e) => updateSelectedLessonField({ content: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent text-sm"
                  />
                </div>

                <LessonActivityAuthoringEditor
                  activities={Array.isArray(selectedLesson.activities) ? selectedLesson.activities : []}
                  onChange={(activities) => updateSelectedLessonField({ activities })}
                />
              </form>
            ) : (
              <div className="py-20 text-center text-slate-400 text-sm">
                Select or create a lesson on the left to edit its content.
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
