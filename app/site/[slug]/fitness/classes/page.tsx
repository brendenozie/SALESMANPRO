import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { findGym } from '@/lib/fitness/publicFitness';
import ClassesClient from './ClassesClient';

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ q?: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const gym = await findGym((await params).slug);
  return gym ? { title: `Class timetable | ${gym.name}`, description: `See and book the next classes at ${gym.name}.` } : {};
}

export default async function ClassesPage({ params, searchParams }: Props) {
  const { slug } = await params;
  if (!(await findGym(slug))) notFound();
  return <ClassesClient slug={slug} query={String((await searchParams).q || '').slice(0, 80)} />;
}
