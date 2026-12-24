import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { onlineMethods } from '@/lib/fitness/payments';
import { findGym, listBranches, listPlans } from '@/lib/fitness/publicFitness';
import MembershipsClient from './MembershipsClient';

export const revalidate = 60;
type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const gym = await findGym((await params).slug);
  return gym ? { title: `Memberships | ${gym.name}`, description: `Compare the membership plans at ${gym.name} and join online.` } : {};
}

export default async function MembershipsPage({ params }: Props) {
  const { slug } = await params;
  const gym = await findGym(slug);
  if (!gym) notFound();
  const [plans, branches, methods] = await Promise.all([listPlans(gym.id, gym.currency || 'KES'), listBranches(gym.id), onlineMethods(gym.id)]);
  return <MembershipsClient slug={slug} plans={plans} branches={branches.map(({ id, name }) => ({ id, name }))} methods={methods} />;
}
