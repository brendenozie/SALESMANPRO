import { redirect } from 'next/navigation';

export default async function PMSCartRedirect({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  redirect(`/site/${slug}/propertymanagement/listings`);
}
