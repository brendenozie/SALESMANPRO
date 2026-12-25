"use client";

import { useAcademy, BRAND_TEXT, brandText } from '@/components/site/courses/academy';
import React from 'react';
import { motion } from 'framer-motion';
import { 
  ArrowRightIcon, 
  AcademicCapIcon, 
  ChartBarIcon, 
  UserGroupIcon, 
  BriefcaseIcon 
} from "@heroicons/react/24/outline";
import { useStoreContext } from '@/contexts/StoreContext';
import { EditableElement } from '@/components/site/EditableElement';
import Image from 'next/image';

// --- Professional Animation Variant ---
const staggerContainer = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: 0.1,
      delayChildren: 0.1
    }
  }
};

const cardFadeUp = {
  hidden: { opacity: 0, y: 20 },
  visible: { 
    opacity: 1, 
    y: 0, 
    transition: { duration: 0.5, ease: [0.25, 0.1, 0.25, 1.0] } 
  }
};

const InfoCard = ({ title, description, icon: Icon, image, link, primaryColor, index }: any) => {
  return (
    <motion.div 
      variants={cardFadeUp}
      className="group flex flex-col bg-white dark:bg-slate-950 border border-gray-100 dark:border-slate-800 hover:border-gray-300 transition-all duration-300"
    >
      {/* 1. Image Header (Optional) */}
      {image && (
        <EditableElement targetId={`courses2.home.infoGrid.card${index}.image`} fieldType="image" label={`Info Card ${index + 1} Image`}>
          <div className="relative h-48 w-full overflow-hidden bg-gray-100 dark:bg-slate-800">
            <Image decoding="async"
              src={image}
              alt={title}
              onError={(e) => {
                e.currentTarget.onerror = null;
                e.currentTarget.src = "https://placehold.co/600x400/CCCCCC/333333?text=Image+Unavailable";
              }}
              fill
              className="object-cover transition-transform duration-700 group-hover:scale-105 group-hover:brightness-90"
            />
          </div>
        </EditableElement>
      )}

      {/* 2. Content Body */}
      <div className="p-8 flex flex-col flex-grow">
        <div className="mb-6 flex items-center justify-between">
          <div 
            className={`p-2.5 bg-gray-50 dark:bg-slate-900 border border-gray-100 dark:border-slate-800 transition-colors group-hover:bg-white dark:group-hover:bg-slate-800 ${BRAND_TEXT}`}
            style={brandText(primaryColor)}
          >
            <Icon className="w-6 h-6" />
          </div>
          <span className="text-[10px] font-bold text-gray-300 dark:text-slate-400 uppercase tracking-widest group-hover:text-gray-500 transition-colors">
            Insight
          </span>
        </div>

        <EditableElement targetId={`courses2.home.infoGrid.card${index}.title`} fieldType="text" label={`Info Card ${index + 1} Title`}>
          <h3 className="text-xl font-bold text-gray-900 dark:text-white mb-3 tracking-tight">
            {title}
          </h3>
        </EditableElement>
        
        <EditableElement targetId={`courses2.home.infoGrid.card${index}.description`} fieldType="textarea" label={`Info Card ${index + 1} Description`}>
          <p className="text-gray-500 dark:text-slate-300 text-sm leading-relaxed mb-8 flex-grow">
            {description}
          </p>
        </EditableElement>

        {/* 3. Footer Action */}
        <a 
          href={link || "#"} 
          className="inline-flex items-center text-xs font-black uppercase tracking-[0.15em] text-gray-900 dark:text-white group-hover:opacity-70 transition-all mt-auto"
        >
          View Documentation
          <ArrowRightIcon className="ml-2 w-3.5 h-3.5 transition-transform group-hover:translate-x-1" />
        </a>
      </div>
    </motion.div>
  );
};

export default function ProfessionalInfoGrid({ storeFormData: propStoreFormData }: { storeFormData?: any }) {
  const contextStore = useStoreContext();
  const storeFormData = propStoreFormData || contextStore?.storeFormData;
  const primaryColor = storeFormData?.themeSettings?.primaryColor || '#fd2121';

  // Mapping dynamic stats or fallback to high-quality corporate buckets
  const academy = useAcademy(storeFormData);
  const infoData = academy ? [
    { title: 'Structured Courses', description: 'Short lessons in a clear order, with the whole outline visible before you enrol.', icon: BriefcaseIcon, image: "https://images.unsplash.com/photo-1522202176988-66273c2fd55f?q=80&w=1000", link: academy.catalogueUrl },
    { title: 'Measurable Progress', description: 'Quizzes and assignments show what you know, and your progress is saved on every device.', icon: ChartBarIcon, image: null, link: academy.catalogueUrl },
    { title: 'Instructor Support', description: 'Ask questions inside every course and join live sessions when they are scheduled.', icon: UserGroupIcon, image: "https://images.unsplash.com/photo-1515187029135-18ee286d815b?q=80&w=1000", link: academy.url('/courses/contact') },
    { title: 'Certificate on Completion', description: 'Finish a course and download a certificate that anyone can check online.', icon: AcademicCapIcon, image: null, link: academy.url('/courses/verify') },
  ] : [
    {
      title: 'Strategic Curriculum',
      description: 'Validated by industry leaders to ensure every module translates directly into professional competency.',
      icon: BriefcaseIcon,
      image: "https://images.unsplash.com/photo-1454165833767-027ffea9e778?q=80&w=1000",
      link: '#curriculum'
    },
    {
      title: 'Measurable Outcomes',
      description: 'Track your trajectory with advanced analytics and performance-based assessment frameworks.',
      icon: ChartBarIcon,
      image: null,
      link: '#analytics'
    },
    {
      title: 'Global Network',
      description: 'Connect with a curated community of alumni and professionals across 40+ countries.',
      icon: UserGroupIcon,
      image: "https://images.unsplash.com/photo-1515187029135-18ee286d815b?q=80&w=1000",
      link: '#community'
    },
    {
      title: 'Accredited Success',
      description: 'Every program is backed by institutional certification, providing lasting credibility to your portfolio.',
      icon: AcademicCapIcon,
      image: null,
      link: '#accreditation'
    }
  ];

  return (
    <section className="relative z-20 py-24 bg-white dark:bg-slate-950 px-6 lg:px-8">
      <div className="max-w-7xl mx-auto">
        
        {/* Header Section for the Grid */}
        <div className="flex flex-col md:flex-row md:items-end justify-between mb-16 gap-6">
          <div className="max-w-2xl">
            <EditableElement targetId="courses2.home.infoGrid.badge" fieldType="text" label="Section Badge">
              <h2 className={`text-[11px] font-black uppercase tracking-[0.3em] mb-4 ${BRAND_TEXT}`} style={brandText(primaryColor)}>
                Infrastructure
              </h2>
            </EditableElement>
            <EditableElement targetId="courses2.home.infoGrid.headline" fieldType="text" label="Section Headline">
              <p className="text-3xl lg:text-4xl font-bold text-gray-900 dark:text-white tracking-tight">
                A structured approach to <br /> 
                <span className="text-gray-400 dark:text-slate-400 font-light">professional development.</span>
              </p>
            </EditableElement>
          </div>
          <EditableElement targetId="courses2.home.infoGrid.description" fieldType="textarea" label="Section Description">
            <p className="text-sm text-gray-500 dark:text-slate-300 max-w-xs leading-relaxed">
              We provide the technical and theoretical foundation required for high-stakes career transitions.
            </p>
          </EditableElement>
        </div>

        {/* The Grid */}
        <motion.div 
          className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6"
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, amount: 0.1 }}
          variants={staggerContainer}
        >
          {infoData.map((item, idx) => (
            <InfoCard 
              key={idx} 
              {...item} 
              index={idx}
              primaryColor={primaryColor} 
            />
          ))}
        </motion.div>

        {/* Optional Bottom Line for visual finish */}
        <div className="mt-20 border-t border-gray-100 dark:border-slate-800 pt-8 flex justify-between items-center text-[10px] font-bold uppercase tracking-widest text-gray-300 dark:text-slate-400">
            <span>System Vers. 2026.1</span>
            <span>Security Verified</span>
        </div>
      </div>
    </section>
  );
}