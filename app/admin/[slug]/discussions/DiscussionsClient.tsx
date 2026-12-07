"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  ChatBubbleLeftRightIcon,
  ArrowLeftIcon,
  TrashIcon,
  PaperAirplaneIcon,
} from "@heroicons/react/24/outline";

interface DiscussionPostItem {
  id: string;
  topicId: string;
  courseId: string | null;
  courseTitle: string;
  content: string;
  authorName: string;
  authorRole: string;
  createdAt: string;
}

export default function DiscussionsClient({
  slug,
  companyId,
  companyName,
  courses,
  initialPosts,
}: {
  slug: string;
  companyId: string;
  companyName: string;
  courses: Array<{ id: string; title: string }>;
  initialPosts: DiscussionPostItem[];
}) {
  const [posts, setPosts] = useState<DiscussionPostItem[]>(initialPosts);
  const [courseFilter, setCourseFilter] = useState("ALL");
  const [replyCourseId, setReplyCourseId] = useState(courses[0]?.id || "");
  const [replyText, setReplyText] = useState("");
  const [posting, setPosting] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);

  const filtered = useMemo(() => {
    if (courseFilter === "ALL") return posts;
    return posts.filter((p) => p.courseId === courseFilter);
  }, [posts, courseFilter]);

  const handlePostReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!replyCourseId || !replyText.trim()) return;
    setPosting(true);
    setBanner(null);
    try {
      const res = await fetch("/api/lms/discussions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyId,
          courseId: replyCourseId,
          content: replyText.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setBanner(json.message || "Failed to post reply.");
        return;
      }
      const courseTitle = courses.find((c) => c.id === replyCourseId)?.title || "Course";
      setPosts((prev) => [
        {
          id: json.data.id,
          topicId: json.data.topicId,
          courseId: replyCourseId,
          courseTitle,
          content: json.data.content,
          authorName: json.data.authorName,
          authorRole: json.data.authorRole,
          createdAt: json.data.createdAt,
        },
        ...prev,
      ]);
      setReplyText("");
      setBanner("Instructor reply posted.");
    } catch {
      setBanner("Network error posting reply.");
    } finally {
      setPosting(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Delete this discussion post?")) return;
    setBanner(null);
    const res = await fetch(`/api/lms/discussions?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    const json = await res.json();
    if (res.ok && json.success) {
      setPosts((prev) => prev.filter((p) => p.id !== id));
      setBanner("Post removed.");
    } else {
      setBanner(json.message || "Could not remove post.");
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 p-4 sm:p-6 lg:p-8 space-y-6 font-sans">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <Link
            href={`/admin/${slug}`}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-purple-600 dark:text-purple-400 hover:underline mb-2"
          >
            <ArrowLeftIcon className="w-4 h-4" /> Back to Dashboard
          </Link>
          <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
            <ChatBubbleLeftRightIcon className="w-7 h-7 text-indigo-600 dark:text-indigo-400" />
            Course Discussions &amp; Q&amp;A Moderation
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">{companyName}</p>
        </div>
        <select
          value={courseFilter}
          onChange={(e) => setCourseFilter(e.target.value)}
          className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
        >
          <option value="ALL">All Courses ({posts.length})</option>
          {courses.map((c) => (
            <option key={c.id} value={c.id}>
              {c.title}
            </option>
          ))}
        </select>
      </div>

      {banner && (
        <div className="px-4 py-3 rounded-xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800 text-xs font-semibold text-indigo-800 dark:text-indigo-200">
          {banner}
        </div>
      )}

      {courses.length > 0 && (
        <form
          onSubmit={handlePostReply}
          className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-sm space-y-3"
        >
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">Post Instructor Announcement or Q&amp;A Reply</h2>
          <div className="flex flex-col sm:flex-row gap-3">
            <select
              value={replyCourseId}
              onChange={(e) => setReplyCourseId(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
            >
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={replyText}
              onChange={(e) => setReplyText(e.target.value)}
              placeholder="Write a helpful answer or course update..."
              className="flex-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
              required
            />
            <button
              type="submit"
              disabled={posting}
              className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center justify-center gap-1.5"
            >
              <PaperAirplaneIcon className="w-4 h-4" />
              {posting ? "Posting..." : "Post"}
            </button>
          </div>
        </form>
      )}

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm space-y-3">
        {filtered.length === 0 ? (
          <p className="text-xs text-slate-400 text-center py-8">No learner questions or discussion posts yet.</p>
        ) : (
          filtered.map((p) => (
            <div
              key={p.id}
              className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-800 flex items-start justify-between gap-4"
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2 text-[11px]">
                  <span className="font-bold text-slate-900 dark:text-white">{p.authorName}</span>
                  <span className="px-2 py-0.5 rounded-full bg-purple-100 dark:bg-purple-900/40 text-purple-700 dark:text-purple-300 font-semibold">
                    {p.courseTitle}
                  </span>
                  <span className="text-slate-400">{new Date(p.createdAt).toLocaleString()}</span>
                </div>
                <p className="text-xs text-slate-700 dark:text-slate-200">{p.content}</p>
              </div>
              <button
                type="button"
                onClick={() => handleDelete(p.id)}
                className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 shrink-0"
                title="Delete post"
              >
                <TrashIcon className="w-4 h-4" />
              </button>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
