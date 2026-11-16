import { getTenantProductDetail, getTenantProductMetadata } from '@/lib/tenant-product-service';
import { extractListingId } from '@/lib/ghuba-slug';
import type { Metadata } from 'next';
// app/[slug]/products/[productId]/page.tsx
import React from 'react';
import { notFound } from 'next/navigation';
import prisma from '@/server/db/prismadb'; // This import is for server-side
// import ProductCard from '@/components/shop/ProductCard'; // Assuming ProductCard is the correct component for individual products
import { StoreForm, MarketListingForm } from '@/types/typings'; // Import relevant types
import { findCompanyCached } from '@/lib/company-fetcher';
import ProductDetail from './ProductDetail';
import CourseDetailView from './CourseDetailView';

interface PageProps {
  params: Promise<{ slug: string; productId: string }>;
}

// Ensure this is a server component as it fetches data
export const revalidate = 60;


export async function generateMetadata({ params }: any): Promise<Metadata> {
  const resolved = params instanceof Promise ? await params : params;
  const rawId = resolved?.id || resolved?.productId;
  const targetId = rawId ? extractListingId(rawId) : rawId;
  return getTenantProductMetadata(resolved?.slug, targetId);
}

export default async function ProductPage({ params }: any) {
  const resolved = params instanceof Promise ? await params : params;
  const { slug } = resolved || {};
  const rawId = resolved?.id || resolved?.productId;

  if (!slug || !rawId) notFound();

  const targetId = extractListingId(rawId);

  // Check if this ID matches a published LMS Course first
  const company = await findCompanyCached(slug, "page");
  if (company && /^[0-9a-fA-F]{24}$/.test(targetId)) {
    const lmsCourse = await prisma.course.findFirst({
      where: { id: targetId, companyId: company.id, status: "PUBLISHED" },
      include: {
        modules: {
          orderBy: { order: "asc" },
          include: { lessons: { orderBy: { order: "asc" }, select: { id: true, title: true } } },
        },
        _count: { select: { enrollments: true } },
      },
    });
    if (lmsCourse) {
      return (
        <CourseDetailView
          course={{
            ...lmsCourse,
            enrolledStudents: lmsCourse._count.enrollments,
          }}
          storeFormData={company}
        />
      );
    }
  }

  const data = await getTenantProductDetail(slug, targetId);
  if (!data) notFound();

  const product = data.product;
  const relatedWithImages = data.related;
  const rawStore = data.company;

  return (
    // Pass rawStore to ProductDetail to access theme settings in client component
    <ProductDetail product={product as MarketListingForm} related={relatedWithImages as MarketListingForm[]} storeData={rawStore as unknown as StoreForm} />
  );
}

