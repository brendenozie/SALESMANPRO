'use client';

import React, { useMemo } from 'react';
import { motion } from 'framer-motion';
import Image from 'next/image';
import Link from 'next/link';
import { ArrowUpRightIcon } from '@heroicons/react/24/outline';
import { EditableElement } from '@/components/site/EditableElement';
import { IStoreCategory, ISubcategory, StoreForm } from '@/types/typings';

const FALLBACK_IMAGE_URL =
  'https://images.unsplash.com/photo-1441986300917-64674bd600d8?q=80&w=2000&auto=format&fit=crop';

function safeSlug(value?: string, fallback = 'item') {
  if (!value) return fallback;
  return String(value)
    .toLowerCase()
    .trim()
    .replace(/\s+/g, '-')
    .replace(/[^a-z0-9-_]/g, '');
}

interface IBentoItem {
  id: string;
  name: string;
  imageUrl: string;
  href: string;
  subtitle: string;
  indexTag: string;
}

function getCategoryImageUrl(cat: IStoreCategory): string {
  const c = cat as any;
  return c?.imageUrl || c?.image || FALLBACK_IMAGE_URL;
}

function getSubcategoryImageUrl(sub: ISubcategory): string {
  const s = sub as any;
  return s?.imageUrl || s?.image || FALLBACK_IMAGE_URL;
}

interface BentoCardProps {
  item: IBentoItem;
  className?: string;
  index: number;
  isFeatured?: boolean;
}

const BentoCard: React.FC<BentoCardProps> = ({
  item,
  className = '',
  index,
  isFeatured = false,
}) => {
  return (
    <motion.div
      initial={{ opacity: 0, y: 24 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.15 }}
      transition={{ duration: 0.75, delay: index * 0.08, ease: [0.16, 1, 0.3, 1] }}
      className={`group relative overflow-hidden rounded-[1.5rem] sm:rounded-[1.75rem] bg-zinc-100 dark:bg-zinc-900 ring-1 ring-zinc-950/5 dark:ring-white/10 shadow-sm hover:shadow-2xl transition-all duration-500 ${className}`}
    >
      <Link href={item.href} className="block w-full h-full relative">
        <Image
          src={item.imageUrl || FALLBACK_IMAGE_URL}
          alt={item.name}
          fill
          loading="lazy"
          decoding="async"
          sizes={
            isFeatured
              ? '(max-width: 768px) 100vw, 58vw'
              : '(max-width: 768px) 100vw, 42vw'
          }
          className="object-cover object-center transition-transform duration-1000 ease-out group-hover:scale-105"
        />

        {/* Editorial Gradient Scrim */}
        <div className="absolute inset-0 bg-gradient-to-t from-zinc-950/85 via-zinc-950/25 to-zinc-950/15 group-hover:from-zinc-950/90 transition-colors duration-500" />

        {/* Top Row: Index Number & Quick Arrow Badge */}
        <div className="absolute top-4 inset-x-4 sm:top-5 sm:inset-x-5 z-10 flex items-center justify-between pointer-events-none">
          <span className="font-mono text-[10px] font-semibold tracking-[0.22em] px-2.5 py-1 rounded-full bg-black/35 backdrop-blur-md text-white/85 border border-white/15">
            {item.indexTag}
          </span>

          <span className="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-white/15 group-hover:bg-white text-white group-hover:text-zinc-950 backdrop-blur-md border border-white/20 flex items-center justify-center transition-all duration-300">
            <ArrowUpRightIcon className="w-4 h-4 transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
          </span>
        </div>

        {/* Bottom Editorial Content */}
        <div className="absolute inset-x-0 bottom-0 p-5 sm:p-7 z-10 flex flex-col items-start">
          <EditableElement
            targetId={`home.categories.items.${index}.subtitle`}
            componentKey="CategorySection"
            elementKey="badge"
            label={`Category #${index + 1} Subtitle`}
            inline
          >
            <span className="inline-block text-[10px] font-bold uppercase tracking-[0.28em] text-white/75 mb-1.5">
              {item.subtitle}
            </span>
          </EditableElement>

          <EditableElement
            targetId={`home.categories.items.${index}.name`}
            componentKey="CategorySection"
            elementKey="title"
            label={`Category #${index + 1} Name`}
          >
            <h3
              className={`font-light text-white tracking-tight leading-none ${
                isFeatured
                  ? 'text-2xl sm:text-4xl lg:text-5xl'
                  : 'text-xl sm:text-2xl lg:text-3xl'
              }`}
            >
              {item.name}
            </h3>
          </EditableElement>

          <div className="mt-3.5 h-[2px] w-7 group-hover:w-14 bg-white/80 transition-all duration-500 rounded-full" />
        </div>
      </Link>
    </motion.div>
  );
};

export default function CategoriesSection({ store }: { store: StoreForm | null }) {
  const bentoItems: IBentoItem[] = useMemo(() => {
    const rawCategories = (store?.StoreCategory || [])
      .filter((c) => c.visible ?? true)
      .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));

    const mainItems: IBentoItem[] = rawCategories.map((cat, idx) => {
      const subCount = cat.subcategories?.filter((s) => s.visible ?? true).length || 0;
      const slugTarget = cat.categoryId || cat.displayName || `category-${idx + 1}`;
      return {
        id: cat.id || `cat-${idx}`,
        name: cat.displayName || 'Category',
        imageUrl: getCategoryImageUrl(cat),
        href: `/fashionecommerce/products?category=${safeSlug(slugTarget)}`,
        subtitle: subCount > 0 ? `${subCount} ${subCount === 1 ? 'Edit' : 'Edits'}` : 'Explore Edit',
        indexTag: `0${idx + 1}`,
      };
    });

    if (mainItems.length >= 4) {
      return mainItems.slice(0, 4);
    }

    const subItems: IBentoItem[] = [];
    rawCategories.forEach((cat, catIdx) => {
      if (cat.subcategories && cat.subcategories.length > 0) {
        cat.subcategories
          .filter((s) => s.visible ?? true)
          .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0))
          .forEach((sub, subIdx) => {
            const combinedIndex = mainItems.length + subItems.length;
            subItems.push({
              id: sub.id || `sub-${catIdx}-${subIdx}`,
              name: sub.name || 'Collection',
              imageUrl: getSubcategoryImageUrl(sub),
              href: `/fashionecommerce/products?subcategory=${safeSlug(
                sub.name || `collection-${subIdx + 1}`
              )}`,
              subtitle: cat.displayName || 'Curated Edit',
              indexTag: `0${combinedIndex + 1}`,
            });
          });
      }
    });

    return [...mainItems, ...subItems].slice(0, 4);
  }, [store]);

  if (bentoItems.length === 0) return null;

  const count = bentoItems.length;

  return (
    <section
      aria-label="Shop by Collection"
      className="py-20 sm:py-28 lg:py-32 bg-white dark:bg-zinc-950"
    >
      <div className="max-w-[1600px] mx-auto px-5 sm:px-8 lg:px-12">
        {/* --- EDITORIAL SECTION HEADER --- */}
        <div className="flex flex-col md:flex-row md:items-end justify-between mb-10 sm:mb-14 gap-6">
          <div className="max-w-2xl">
            <div className="flex items-center gap-2.5 mb-3">
              <span className="h-px w-7 bg-zinc-300 dark:bg-zinc-700" />
              <EditableElement
                targetId="home.categories.badge"
                componentKey="CategorySection"
                elementKey="badge"
                label="Categories Badge"
                defaultValue="Curated Selection"
                inline
              >
                <span className="text-[10px] font-bold uppercase tracking-[0.35em] text-zinc-500 dark:text-zinc-400">
                  Curated Selection
                </span>
              </EditableElement>
            </div>

            <EditableElement
              targetId="home.categories.title"
              componentKey="CategorySection"
              elementKey="title"
              label="Categories Title"
              defaultValue="Explore the Collections"
            >
              <h2 className="text-4xl sm:text-6xl lg:text-7xl font-light tracking-tight text-zinc-950 dark:text-white leading-[0.98]">
                Explore <span className="font-serif italic text-zinc-500 dark:text-zinc-400">the</span>{' '}
                <span className="block sm:inline">Collections</span>
              </h2>
            </EditableElement>
          </div>

          <EditableElement
            targetId="home.categories.ctaText"
            componentKey="CategorySection"
            elementKey="ctaText"
            label="Categories CTA Link"
            defaultValue="View All Series"
            inline
          >
            <Link
              href="/fashionecommerce/categories"
              className="group inline-flex items-center gap-2 self-start md:self-auto pb-1.5 border-b border-zinc-950 dark:border-white text-[11px] font-bold uppercase tracking-[0.22em] text-zinc-950 dark:text-white hover:opacity-65 transition-opacity"
            >
              <span>View All Series</span>
              <ArrowUpRightIcon className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
            </Link>
          </EditableElement>
        </div>

        {/* --- RESPONSIVE BENTO SHOWCASE GRID --- */}
        {count === 4 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-4 sm:gap-5 lg:h-[740px]">
            <BentoCard
              index={0}
              item={bentoItems[0]}
              isFeatured
              className="h-[340px] sm:h-[380px] lg:h-full sm:col-span-2 lg:col-span-7 lg:row-span-2"
            />
            <BentoCard
              index={1}
              item={bentoItems[1]}
              className="h-[260px] sm:h-[300px] lg:h-full lg:col-span-5 lg:row-span-1"
            />
            <BentoCard
              index={2}
              item={bentoItems[2]}
              className="h-[260px] sm:h-[280px] lg:h-full lg:col-span-2 lg:row-span-1"
            />
            <BentoCard
              index={3}
              item={bentoItems[3]}
              className="h-[260px] sm:h-[280px] lg:h-full lg:col-span-3 lg:row-span-1"
            />
          </div>
        ) : (
          <div
            className={`grid grid-cols-1 gap-4 sm:gap-5 ${
              count === 1
                ? 'md:grid-cols-1'
                : count === 2
                ? 'sm:grid-cols-2'
                : 'sm:grid-cols-2 lg:grid-cols-3'
            }`}
          >
            {bentoItems.map((item, idx) => (
              <BentoCard
                key={item.id}
                index={idx}
                item={item}
                isFeatured={idx === 0 && count <= 2}
                className={idx === 0 && count === 1 ? 'h-[420px] sm:h-[540px]' : 'h-[300px] sm:h-[380px]'}
              />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}