"use client";

import React from 'react';
import { motion } from 'framer-motion';
import Image from 'next/image';
import Link from 'next/link';
import { MarketListingForm } from '@/types/typings'; // Assuming this is correct
import { usePropertyInsights } from "../../../usePropertyInsights";
import PropertyCard from '../PropertyCard'; // Assuming this is the correct path
import { EditableElement } from "@/contexts/EditableContentContext";
import type { SectionText } from "../../../sectionText";

const DEFAULT_LIMIT = 6;

/** Properties marked as featured in the admin. Nothing is shown when there are none. */
export default function FeaturedListingsWrapper({ companyId, sectionContent }: { companyId: string; sectionContent?: SectionText }) {
  const insights = usePropertyInsights();
  const limit = Number(sectionContent?.limit) || DEFAULT_LIMIT;
  return <FeaturedListings listings={(insights?.featured || []).slice(0, limit)} companyId={companyId} sectionContent={sectionContent} />;
}

// Animation variants for staggered reveal (Simplified and made slightly more modern)
const containerVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: 0.1,
      delayChildren: 0.1,
    },
  },
};


// --- Main Component ---
function FeaturedListings({ listings, companyId, sectionContent }: any) {
  if (!listings || listings.length === 0) {
    return (
      <></>
    );
  }

  return (
    <section id="listings" className="bg-gray-50 dark:bg-gray-950 py-16 sm:py-24">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Section Heading: More impactful and clear */}
        <EditableElement
          targetId="realestate.home.featured_listings.title"
          componentKey="FeaturedListings"
          elementKey="title"
          label="Section Title"
          defaultValue={sectionContent?.title || "Exclusive Featured Listings"}
          type="text"
        >
          {(inline) => { const val = inline || sectionContent?.title; return (
            <motion.h2
              className="text-4xl sm:text-5xl font-bold text-gray-900 dark:text-gray-50 text-center mb-4 relative z-10"
              initial={{ opacity: 0, y: -20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.5 }}
              transition={{ duration: 0.6 }}
            >
              {val ? (
                val
              ) : (
                <>
                  <span className="text-emerald-600 dark:text-emerald-400">Exclusive</span> Featured Listings
                </>
              )}
            </motion.h2>
          ); }}
        </EditableElement>

        <EditableElement
          targetId="realestate.home.featured_listings.description"
          componentKey="FeaturedListings"
          elementKey="description"
          label="Narrative Description"
          defaultValue={sectionContent?.subtitle || "Discover hand-picked properties chosen for their exceptional value and appeal."}
          type="textarea"
        >
          {(inline) => { const val = inline || sectionContent?.subtitle; return (
            <motion.p
              className="text-xl text-gray-600 dark:text-gray-400 text-center mb-16 max-w-2xl mx-auto"
              initial={{ opacity: 0, y: -10 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.5 }}
              transition={{ duration: 0.6, delay: 0.1 }}
            >
              {val || "Discover hand-picked properties chosen for their exceptional value and appeal."}
            </motion.p>
          ); }}
        </EditableElement>
        
        {/* Listings Grid: Refined gap and column sizing */}
        <motion.div
          className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-x-6 gap-y-12" // Increased vertical gap for breathing room
          variants={containerVariants}
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, amount: 0.1 }}
        >
          {listings.map((item: MarketListingForm, index: number) => (
            <PropertyCard key={`${item.id}-${index}`} item={item} companyId={companyId} />
          ))}
        </motion.div>

        {/* Optional: View All Listings Button */}
        {listings.length > 0 && (
          <motion.div
            className="text-center mt-20"
            initial={{ opacity: 0, y: 30 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.5 }}
            transition={{ delay: 0.3, duration: 0.7 }}
          >
            <Link href={`/realestate/listings`} passHref legacyBehavior>
              <motion.a
                className="inline-flex items-center justify-center px-8 py-4 border-2 border-amber-500 text-lg font-semibold rounded-full shadow-lg
                           text-amber-500 bg-white hover:bg-amber-50 dark:bg-gray-800 dark:hover:bg-gray-700 dark:text-amber-400 dark:border-amber-400
                           focus:outline-none focus:ring-4 focus:ring-amber-400/50 transition duration-300 ease-in-out transform hover:scale-[1.03]"
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
                aria-label="View all available property listings"
              >
                <EditableElement
                  targetId="realestate.home.featured_listings.cta_button"
                  componentKey="FeaturedListings"
                  elementKey="cta_button"
                  label="CTA Button Text"
                  defaultValue="View All Listings"
                  type="text"
                >
                  {(val) => <span>{val || "View All Listings"}</span>}
                </EditableElement>
                <svg className="ml-2 w-5 h-5" fill="currentColor" viewBox="0 0 20 20" xmlns="http://www.w3.org/2000/svg"><path fillRule="evenodd" d="M10.293 15.707a1 1 0 010-1.414L14.586 10l-4.293-4.293a1 1 0 111.414-1.414l5 5a1 1 0 010 1.414l-5 5a1 1 0 010 1.414l-5 5a1 1 0 01-1.414 0z" clipRule="evenodd"></path><path fillRule="evenodd" d="M4.293 15.707a1 1 0 010-1.414L8.586 10 4.293 5.707a1 1 0 011.414-1.414l5 5a1 1 0 010 1.414l-5 5a1 1 0 01-1.414 0z" clipRule="evenodd"></path></svg>
              </motion.a>
            </Link>
          </motion.div>
        )}
      </div>
    </section>
  );
}
