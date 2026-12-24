'use client';

import React from 'react';
import { useEditableContent } from '@/contexts/EditableContentContext';
import { EmptyInEditor, SectionHeading, SectionShell, useStoreHref, type SectionProps } from '../../../shared';

export default function MeetExperts({ experts, title, subtitle }: SectionProps & { experts?: any[] }) {
  const href = useStoreHref();
  const { isEditorMode } = useEditableContent();
  const people = (experts || []).filter((e) => e?.user?.name);
  if (people.length === 0 && !isEditorMode) return null;
  return (
    <SectionShell>
      <SectionHeading id="meetAgents" title={title} subtitle={subtitle} defaults={{ badge: 'The people behind your trip', title: 'Meet our travel team' }} />
      {people.length === 0 ? (
        <EmptyInEditor>Active travel experts appear here</EmptyInEditor>
      ) : (
        <div className="grid grid-cols-1 gap-8 md:grid-cols-2 lg:grid-cols-3">
          {people.map((e) => {
            const photo = e.photoUrl || e.image || e.user.image;
            return (
              <article key={e.id} className="relative flex h-[440px] flex-col justify-end overflow-hidden rounded-[2rem] bg-gradient-to-br from-indigo-700 to-slate-900 p-7 text-white">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {photo && <img src={photo} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover" />}
                <span className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/50 to-transparent" />
                <div className="relative">
                  {e.specialty && <p className="text-sm font-bold text-indigo-200">{e.specialty}</p>}
                  <h3 className="mt-1 font-serif text-2xl font-bold">{e.user.name}</h3>
                  {e.bio && <p className="mt-2 line-clamp-3 text-sm text-slate-200">{e.bio}</p>}
                  <p className="mt-3 text-sm text-slate-200">
                    {[e.experienceYears ? `${e.experienceYears} years of experience` : '', e.travelsCompleted ? `${e.travelsCompleted} trips` : ''].filter(Boolean).join(' · ')}
                  </p>
                  <a href={href(`/travel/contact?about=${encodeURIComponent(`Planning a trip with ${e.user.name}`)}`)} className="mt-4 inline-block rounded-xl bg-white px-5 py-2.5 text-sm font-semibold text-slate-900 hover:bg-slate-200">
                    Ask {e.user.name.split(' ')[0]}
                  </a>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </SectionShell>
  );
}
