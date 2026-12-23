import React from 'react';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTenantProductDetail, getTenantProductMetadata } from '@/lib/tenant-product-service';
import { extractListingId } from '@/lib/ghuba-slug';
import { getServiceReviews } from '@/lib/services/bookingReviews';
import NewsletterSection from '@/components/site/NewsletterSection/NewsletterSection';
import { ServiceDetail } from './ProductDetail';

export const revalidate = 60;

interface PageProps {
  params: Promise<{ slug: string; id: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug, id } = await params;
  return getTenantProductMetadata(slug, extractListingId(id));
}

export default async function ServicePage({ params }: PageProps) {
  const { slug, id } = await params;
  if (!slug || !id) notFound();
  const data = await getTenantProductDetail(slug, extractListingId(id));
  if (!data) notFound();
  const reviews = await getServiceReviews(data.company.id, data.product.id!).catch(() => ({ average: null, count: 0, latest: [] }));

  return (
    <div>
      <ServiceDetail product={data.product} related={data.related} companyId={data.company.id} reviews={reviews} />
      <NewsletterSection storeSlug={data.company.slug || slug} />
    </div>
  );
}
