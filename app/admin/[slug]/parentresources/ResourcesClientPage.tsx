"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ArrowTopRightOnSquareIcon, DocumentIcon, LinkIcon, PhotoIcon, PlayCircleIcon } from "@heroicons/react/24/solid";

interface Resource { id: string; title: string; description: string; type: string; subject: string; url: string }

const ICONS: Record<string, typeof DocumentIcon> = { VIDEO: PlayCircleIcon, AUDIO: PlayCircleIcon, IMAGE: PhotoIcon, LINK: LinkIcon };

export default function ResourcesClientPage({ adminSlug, resources }: { adminSlug: string; resources: Resource[] }) {
  const [subject, setSubject] = useState("All");
  const subjects = ["All", ...Array.from(new Set(resources.map((r) => r.subject)))];
  const shown = resources.filter((r) => subject === "All" || r.subject === subject);

  return (
    <div className="space-y-6">
      {resources.length > 0 && (
        <div className="flex gap-2 overflow-x-auto pb-2">
          {subjects.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setSubject(s)}
              className={`px-5 py-2 rounded-2xl text-sm font-bold transition-all whitespace-nowrap ${
                subject === s
                  ? "bg-indigo-600 text-white"
                  : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 border border-slate-100 dark:border-slate-800"
              }`}
            >
              {s}
            </button>
          ))}
        </div>
      )}

      {shown.length === 0 ? (
        <p className="rounded-3xl border border-dashed border-slate-200 dark:border-slate-700 p-10 text-center text-slate-500 dark:text-slate-400">
          No materials have been shared for your children&apos;s subjects yet.
        </p>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {shown.map((item) => {
            const Icon = ICONS[item.type] || DocumentIcon;
            return (
              <div key={item.id} className="bg-white dark:bg-slate-900 rounded-3xl p-6 border border-slate-100 dark:border-slate-800 shadow-sm flex flex-col justify-between">
                <div>
                  <div className="w-12 h-12 rounded-2xl flex items-center justify-center mb-4 bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-300">
                    <Icon className="h-6 w-6" />
                  </div>
                  <p className="text-xs font-bold text-indigo-600 dark:text-indigo-400">{item.subject}</p>
                  <h3 className="text-lg font-bold text-slate-900 dark:text-white mb-2">{item.title}</h3>
                  <p className="text-sm text-slate-500 dark:text-slate-400 line-clamp-3">{item.description}</p>
                </div>
                <a
                  href={item.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-4 pt-4 border-t border-slate-100 dark:border-slate-800 inline-flex items-center gap-2 text-sm font-bold text-indigo-600 dark:text-indigo-400 hover:underline"
                >
                  Open <ArrowTopRightOnSquareIcon className="h-4 w-4" />
                </a>
              </div>
            );
          })}
        </div>
      )}

      <div className="bg-indigo-900 rounded-3xl p-8 text-white">
        <h2 className="text-2xl font-bold mb-2">Can&apos;t find what you&apos;re looking for?</h2>
        <p className="text-indigo-200 mb-6">Ask your child&apos;s teacher or the school office for the document you need.</p>
        <Link href={`/admin/${adminSlug}/parentmessages`} className="inline-block bg-white text-indigo-900 px-6 py-3 rounded-2xl font-bold hover:bg-indigo-50 transition">
          Write to the school
        </Link>
      </div>
    </div>
  );
}
