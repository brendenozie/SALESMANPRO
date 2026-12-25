"use client";

import React from "react";
import { motion } from "framer-motion";
import Link from "next/link";
import { isPropertyOpen } from "@/lib/properties/propertyStatus";
import { EmptySection, Words, type SectionText } from "../../../sectionText";
import PropertyCard from "../PropertyCard";

// Animation variants (Adjusted for slightly faster response)
const containerVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: 0.07, // Faster stagger
      delayChildren: 0.1,
    },
  },
};

const itemVariants = {
  hidden: { opacity: 0, y: 30, scale: 0.98 },
  visible: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: {
      type: "spring",
      stiffness: 110,
      damping: 12,
    },
  },
};

//──────────────────────────────────────────────────────────────────────────────
// ListingsSection (Redesigned)
//──────────────────────────────────────────────────────────────────────────────
export default function ListingsSection({ products, sectionContent }: { products?: any[]; sectionContent?: SectionText }) {
  // Only what a visitor can still rent or buy.
  const open = (products || []).filter(isPropertyOpen).slice(0, Number(sectionContent?.limit) || 12);
  if (!open.length) return <EmptySection>Your available properties appear here.</EmptySection>;

  return (
    <section id='listings' className="bg-gray-50 dark:bg-gray-950 py-16 sm:py-24">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Section Heading: Cleaner, focuses on filtering/browsing */}
        <motion.h2
          className="text-4xl sm:text-5xl font-bold text-gray-900 dark:text-gray-50 text-center mb-4 relative z-10"
          initial={{ opacity: 0, y: -20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.5 }}
          transition={{ duration: 0.6 }}
        >
          <Words id="home.listings.title" section="ListingsSection" name="title" label="Section Title" value={sectionContent?.title} text="Browse All Listings" accent="text-emerald-600 dark:text-emerald-400" />
        </motion.h2>
        <motion.p
          className="text-lg text-gray-600 dark:text-gray-400 text-center mb-16 max-w-xl mx-auto"
          initial={{ opacity: 0, y: -10 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.5 }}
          transition={{ duration: 0.6, delay: 0.1 }}
        >
          <Words id="home.listings.description" section="ListingsSection" name="description" label="Section Text" value={sectionContent?.subtitle} text="Every property that is available right now." long />
        </motion.p>
        

        {/* Listings Grid: Increased columns for density and slightly reduced vertical gap */}
        <motion.div
          className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-x-6 gap-y-10"
          variants={containerVariants}
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, amount: 0.1 }}
        >
          {open.map((prop, index) => (
            <PropertyCard key={`${prop._id?.$oid || prop.id}-${index}`} item={prop} itemVariants={itemVariants} />
          ))}
        </motion.div>

        <motion.div className="mt-12 text-center"
          initial={{ opacity: 0, y: 30 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.5 }}
          transition={{ delay: 0.3, duration: 0.7 }}
        >
          <Link href="/propertymanagement/listings" className="text-emerald-600 dark:text-emerald-400 font-semibold hover:underline">View More Listings</Link>
        </motion.div>

      </div>
    </section>
  );
}