"use client";

import { useAcademy, EmptySection, Rating, money, count, BRAND_TEXT, brandText } from '@/components/site/courses/academy';
import React from 'react';
import { motion } from 'framer-motion';
import Image from 'next/image';
import { 
  StarIcon, 
  UsersIcon, 
  AcademicCapIcon, 
  ArrowRightIcon, 
  BookmarkSquareIcon, 
  CommandLineIcon, 
  BeakerIcon, 
  PaintBrushIcon,
  PlayIcon
} from '@heroicons/react/24/solid'; 
import { useStoreContext } from '@/contexts/StoreContext';
import { EditableElement } from '@/components/site/EditableElement';
import { resolveProductMedia } from '@/lib/product-media-resolver';

const CourseCard = ({ course, primaryColor, index, academy }: any) => {
  const media = resolveProductMedia(course);
  const displayImage = media.thumbnailUrl || media.originalUrl || course.imageUrl || 'https://images.unsplash.com/photo-1503676260728-1c00da094a0b?auto=format&fit=crop&q=80';

  return (
    <motion.div 
      initial={{ opacity: 0, y: 20 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true }}
      className="group relative flex flex-col h-full bg-white dark:bg-slate-950 border border-gray-100 dark:border-slate-800 shadow-[0_15px_40px_-20px_rgba(0,0,0,0.08)] transition-all duration-500 hover:shadow-[0_30px_60px_-15px_rgba(0,0,0,0.12)]"
    >
      {/* IMAGE CONTAINER with "Museum Frame" padding */}
      <div className="relative aspect-[16/10] overflow-hidden p-3 bg-white dark:bg-slate-950">
        <div className="relative w-full h-full overflow-hidden">
          <EditableElement targetId={`courses3.home.courses.course${index}.imageUrl`} fieldType="image" label={`Course ${index + 1} Image`}>
            <Image decoding="async"
              src={displayImage}
              alt={course.title}
              fill
              sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
              placeholder={media.blurDataUrl ? "blur" : "empty"}
              blurDataURL={media.blurDataUrl || undefined}
              className="object-cover transition-transform duration-1000 group-hover:scale-105"
            />
          </EditableElement>

          {/* Video Reel Badge */}
          {media.hasVideo && (
            <div className="absolute top-3 right-3 z-10 flex items-center gap-1.5 bg-black/60 backdrop-blur-md px-2.5 py-1 rounded-full text-white text-[10px] font-bold tracking-wider uppercase border border-white/20">
              <PlayIcon className="w-3 h-3 text-red-500 fill-red-500" />
              <span>Video</span>
            </div>
          )}

          {/* Subtle Color Wash on Hover */}
          <div 
            className="absolute inset-0 opacity-0 group-hover:opacity-10 transition-opacity duration-500 pointer-events-none"
            style={{ backgroundColor: primaryColor }}
          />
        </div>

        {/* Floating Grade Badge - Minimalist */}
        {(course.gradeLevel || course.level) && (
          <div className="absolute top-6 left-6">
            <EditableElement targetId={`courses3.home.courses.course${index}.gradeLevel`} fieldType="text" label={`Course ${index + 1} Grade`}>
              <span 
                className="px-4 py-1.5 text-[9px] font-black uppercase tracking-[0.2em] text-white shadow-xl" 
                style={{ backgroundColor: primaryColor }}
              >
                {course.gradeLevel || course.level}
              </span>
            </EditableElement>
          </div>
        )}
      </div>

      {/* CONTENT: THE ACADEMIC BRIEF */}
      <div className="p-8 flex flex-col flex-grow">
        <div className="flex items-center gap-2 mb-4">
          <div className="h-px w-6 bg-gray-200 dark:bg-slate-700" />
          <span className="text-[9px] font-black uppercase tracking-widest text-gray-400 dark:text-slate-400">{academy ? [course.lessonsCount > 0 && count(course.lessonsCount, "lesson"), course.duration].filter(Boolean).join(" · ") || "Online course" : "Core Curriculum"}</span>
        </div>

        <EditableElement targetId={`courses3.home.courses.course${index}.title`} fieldType="text" label={`Course ${index + 1} Title`}>
          <h3 className="text-2xl font-serif font-bold text-gray-900 dark:text-white mb-4 leading-tight group-hover:text-gray-600 dark:group-hover:text-white transition-colors">
            {course.title}
          </h3>
        </EditableElement>
        
        <EditableElement targetId={`courses3.home.courses.course${index}.description`} fieldType="textarea" label={`Course ${index + 1} Description`}>
          <p className="text-gray-500 dark:text-slate-300 text-sm leading-relaxed mb-8 line-clamp-3 font-medium">
            {course.description}
          </p>
        </EditableElement>
        
        <div className="mt-auto pt-6 border-t border-gray-50 dark:border-slate-800 flex items-center justify-between">
          {academy ? <div className="flex items-center gap-3 text-[11px] font-black text-gray-900 dark:text-white"><span>{money(academy.currency, course.price)}</span><Rating course={course} className="text-gray-500 dark:text-slate-300" /></div> : <div className="flex items-center gap-4">
             <div className="flex items-center gap-1.5">
                <StarIcon className={`w-3.5 h-3.5 ${BRAND_TEXT}`} style={brandText(primaryColor)} />
                <span className="text-[10px] font-black text-gray-900 dark:text-white">{course.averageRating || '5.0'}</span>
             </div>
             <div className="h-3 w-px bg-gray-200 dark:bg-slate-700" />
             <div className="flex items-center gap-1.5">
                <UsersIcon className="w-3.5 h-3.5 text-gray-300 dark:text-slate-400" />
                <span className="text-[10px] font-black text-gray-400 dark:text-slate-400 uppercase tracking-tighter">Capacity: {course.enrolledStudents || 'Limited'}</span>
             </div>
          </div>}
          
          <motion.div 
            whileHover={{ x: 3 }}
            {...(academy ? { role: "link", tabIndex: 0, onClick: () => academy.go(`/courses/products/${course.id}`), onKeyDown: (e: React.KeyboardEvent) => { if (e.key === "Enter") academy.go(`/courses/products/${course.id}`); } } : {})}
            className={`flex items-center gap-2 text-[10px] font-black uppercase tracking-widest cursor-pointer ${BRAND_TEXT}`}
            style={brandText(primaryColor)}
          >
            Syllabus
            <ArrowRightIcon className="w-3 h-3" />
          </motion.div>
        </div>
      </div>
    </motion.div>
  );
};

export default function CoursesSection({ storeFormData: propStoreFormData }: { storeFormData?: any }) {
  const contextStore = useStoreContext();
  const storeFormData = propStoreFormData || contextStore?.storeFormData;
  const primaryColor = storeFormData?.themeSettings?.primaryColor || '#1e3a8a';

  const academy = useAcademy(storeFormData);
  if (academy && academy.courses.length === 0) return <EmptySection>Your courses appear here once you publish one.</EmptySection>;
  const coursesToRender = academy ? academy.courses.slice(0, 6) : storeFormData?.courses?.length > 0 ? storeFormData.courses : [
    { id: '1', title: 'Language & Literacy', description: 'Advanced phonics and creative storytelling designed to foster early global communication skills.', imageUrl: 'https://images.unsplash.com/photo-1503676260728-1c00da094a0b?auto=format&fit=crop&q=80', gradeLevel: 'Level 1-3', averageRating: 5.0, enrolledStudents: '24/30' },
    { id: '2', title: 'STEM Discovery', description: 'Interactive modules in logic, basic robotics, and environmental sciences for young minds.', imageUrl: 'https://images.unsplash.com/photo-1564410267841-915d8f4d71ea?auto=format&fit=crop&q=80', gradeLevel: 'All Stages', averageRating: 4.9, enrolledStudents: 'Full' },
    { id: '3', title: 'Creative Arts & Culture', description: 'Exploring global heritage through visual arts, music theory, and performance.', imageUrl: 'https://images.unsplash.com/photo-1513364776144-60967b0f800f?auto=format&fit=crop&q=80', gradeLevel: 'Elective', averageRating: 5.0, enrolledStudents: '12/20' },
  ];

  return (
    <section className="py-24 lg:py-40 bg-white dark:bg-slate-950 px-6 overflow-hidden">
      <div className="max-w-7xl mx-auto relative">
        
        {/* SECTION HEADER: Institutional Alignment */}
        <div className="relative z-10 grid lg:grid-cols-12 gap-8 items-end mb-20">
          <div className="lg:col-span-8">
            <div className="flex items-center gap-4 mb-6">
              <EditableElement targetId="courses3.home.courses.badge" fieldType="text" label="Courses Badge">
                <span className="text-[10px] font-black uppercase tracking-[0.4em] text-gray-300 dark:text-slate-400 italic">{academy ? "Our Courses" : "Global Pedagogy"}</span>
              </EditableElement>
              <div className="h-px flex-grow bg-gray-100 dark:bg-slate-800" />
            </div>
            <EditableElement targetId="courses3.home.courses.title" fieldType="text" label="Courses Title">
              <h2 className="text-5xl lg:text-7xl font-serif font-bold text-gray-900 dark:text-white tracking-tighter leading-none">
                Featured <span className="italic font-light text-gray-400 dark:text-slate-400">Programs.</span>
              </h2>
            </EditableElement>
          </div>
          <div className="lg:col-span-4 lg:text-right">
            <EditableElement targetId="courses3.home.courses.description" fieldType="textarea" label="Courses Description">
              <p className="text-gray-500 dark:text-slate-300 font-medium mb-6 text-sm lg:text-base max-w-xs lg:ml-auto">
                {academy ? "See every lesson before you enrol, and start the same day." : "A comprehensive framework designed for early-years cognitive and social excellence."}
              </p>
            </EditableElement>
            <EditableElement targetId="courses3.home.courses.curriculumCta" fieldType="text" label="Curriculum Button">
              <button 
                type="button"
                onClick={academy ? () => academy.go('/courses/products') : undefined}
                className={`text-[10px] font-black uppercase tracking-[0.3em] inline-flex items-center gap-3 border-b-2 pb-2 transition-all hover:gap-5 ${BRAND_TEXT}`}
                style={{ ...brandText(primaryColor), borderColor: `${primaryColor}20` }}
              >
                Explore Full Curriculum
                <ArrowRightIcon className="w-4 h-4" />
              </button>
            </EditableElement>
          </div>
        </div>

        {/* CURRICULUM GRID */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-10">
          {coursesToRender.map((course: any, idx: number) => (
            <CourseCard 
              key={course.id || idx} 
              academy={academy}
              index={idx}
              course={course} 
              primaryColor={primaryColor} 
            />
          ))}
        </div>

        {/* SIDE WATERMARK: Consistent with About Section */}
        <div className="absolute top-1/2 -right-20 -rotate-90 origin-center hidden xl:block pointer-events-none">
          <span className="text-[10rem] font-serif font-black text-gray-50 dark:text-slate-900 opacity-[0.4] select-none tracking-tighter">
            PROSPECTUS
          </span>
        </div>
      </div>
    </section>
  );
}