import { redirect } from 'next/navigation';

export default async function RealEstateCartRedirect({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  redirect(`/site/${slug}/realestate/listings`);
}
