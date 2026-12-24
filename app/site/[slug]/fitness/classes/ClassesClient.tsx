'use client';

import React from 'react';
import useSWR from 'swr';
import GymPage from '@/components/site/fitness/Page';
import Timetable from '@/components/site/fitness/Timetable';
import { ERROR, send, useGym } from '@/components/site/fitness/ui';

export default function ClassesClient({ slug, query }: { slug: string; query: string }) {
  const { gym } = useGym(slug);
  // The whole timetable; the home page has only the next two weeks.
  const { data, error, mutate } = useSWR(`/api/site/${encodeURIComponent(slug)}/fitness/schedules`, (url: string) => send(url), { revalidateOnFocus: true });
  return (
    <GymPage id="classes" title="Class timetable" intro="Book a place, or join the waiting list when a class is full.">
      {error ? <p role="alert" className={ERROR}>The timetable could not be loaded. Please refresh the page.</p>
        : !data || !gym ? <p role="status">Loading the timetable…</p>
          : <Timetable slug={slug} classes={data.data} methods={gym.methods} filters query={query} onBooked={() => void mutate()} />}
    </GymPage>
  );
}
