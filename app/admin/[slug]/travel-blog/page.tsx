import { redirect } from 'next/navigation';

/** Articles are written in Blog & Content, for every kind of store. */
export default async function TravelBlogPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  redirect(`/admin/${slug}/blogs`);
}
