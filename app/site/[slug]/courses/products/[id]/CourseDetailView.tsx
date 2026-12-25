"use client";

import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useRouter } from 'next/navigation';
import {
  AcademicCapIcon,
  CheckBadgeIcon,
  PlayIcon,
  ClockIcon,
  UsersIcon,
  GlobeAltIcon,
  ChevronDownIcon,
} from '@heroicons/react/24/outline';
import { StarIcon as StarIconSolid } from '@heroicons/react/24/solid';
import { CheckoutBenefitsPanel, EvaluatedBreakdown } from '@/components/benefits/CheckoutBenefitsPanel';
import Link from 'next/link';
import { useSession } from 'next-auth/react';
import { useStoreContext } from '@/contexts/StoreContext';
import { EditableElement, useEditableContent } from '@/contexts/EditableContentContext';
import type { PublicCourseDetail } from '@/lib/lms/publicCourses';
import { CourseCard } from '@/components/site/courses/Catalogue';
import { count, goToSignIn, money } from '@/components/site/courses/academy';

export default function CourseDetailView({ course, currency, canEnrol }: { course: PublicCourseDetail; currency: string; canEnrol: boolean }) {
  const router = useRouter();
  const { storeFormData } = (useStoreContext() || {}) as any;
  const { buildUrl } = useEditableContent();
  const { status: signedIn } = useSession();
  const [enrolled, setEnrolled] = useState(false);

  // Someone who already has the course continues it instead of buying it again.
  useEffect(() => {
    if (signedIn !== 'authenticated' || !canEnrol) return;
    let open = true;
    fetch(`/api/lms/my-access?courseId=${course.id}`).then((r) => r.json()).then((j) => { if (open && j?.success) setEnrolled(Boolean(j.data?.enrolled)); }).catch(() => {});
    return () => { open = false; };
  }, [signedIn, course.id, canEnrol]);
  const primaryColor = storeFormData?.themeSettings?.primaryColor || '#1e3a8a';
  const [activeModule, setActiveModule] = useState<number | null>(0);
  const [enrolling, setEnrolling] = useState(false);
  const [enrollError, setEnrollError] = useState<string | null>(null);
  const [appliedCoupon, setAppliedCoupon] = useState("");
  const [appliedAward, setAppliedAward] = useState("");
  const [benefitBreakdown, setBenefitBreakdown] = useState<EvaluatedBreakdown | null>(null);

  const curriculum = course.modules.map((mod) => ({ title: mod.title, duration: count(mod.lessons.length, 'Lesson'), topics: mod.lessons }));
  const totalLessons = course.lessonsCount;
  const priceLabel = money(currency, course.price);
  const learnUrl = buildUrl(`/courses/learn/${course.id}`);

  const handleEnroll = async () => {
    if (enrolled) return router.push(learnUrl);
    if (signedIn === 'unauthenticated') return goToSignIn();
    setEnrolling(true);
    setEnrollError(null);
    try {
      const res = await fetch("/api/lms/enroll", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          courseId: course.id,
          couponCode: appliedCoupon || undefined,
          awardCode: appliedAward || undefined,
        }),
      });
      if (res.status === 401) {
        goToSignIn();
        return;
      }
      const json = await res.json();
      if (res.status === 402) {
        const qp = new URLSearchParams({ courseId: course.id });
        if (appliedCoupon) qp.set("couponCode", appliedCoupon);
        if (appliedAward) qp.set("awardCode", appliedAward);
        router.push(buildUrl(`/courses/checkout?${qp.toString()}`));
        return;
      }
      if (!res.ok || !json.success) {
        setEnrollError(json.message || "Unable to enrol in this course.");
        return;
      }
      router.push(learnUrl);
    } catch {
      setEnrollError("Network error while enrolling.");
    } finally {
      setEnrolling(false);
    }
  };

  return (
    <div className="min-h-screen bg-white dark:bg-[#050505] font-sans selection:bg-blue-100">

      {/* --- HERO SECTION: SPLIT IMMERSION --- */}
      <section className="relative lg:h-screen flex flex-col lg:flex-row overflow-hidden border-b border-slate-100 dark:border-zinc-900">
        <div className="w-full lg:w-1/2 p-8 lg:p-24 flex flex-col justify-center relative z-10 bg-white dark:bg-[#050505]">
          <motion.div
            initial={{ opacity: 0, x: -30 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.8 }}
          >
            <div className="flex items-center gap-3 mb-8">
              <span className="px-4 py-1 rounded-full bg-slate-100 dark:bg-zinc-900 text-[10px] font-black uppercase tracking-[0.2em] text-slate-500">
                {course.level || 'Online course'}
              </span>
              {course.reviewCount > 0 && (
                <a href="#course-reviews" className="flex items-center gap-1 text-amber-400">
                  <StarIconSolid className="w-4 h-4" />
                  <span className="text-xs font-bold text-slate-900 dark:text-white">{course.rating.toFixed(1)} ({count(course.reviewCount, 'review')})</span>
                </a>
              )}
            </div>

            <h1 className="text-5xl lg:text-7xl font-serif font-bold text-slate-900 dark:text-white leading-[1.1] mb-8">
              {course.title}
            </h1>

            <p className="text-lg text-slate-500 dark:text-zinc-400 font-light leading-relaxed max-w-xl mb-12">
              {course.description}
            </p>

            <div className="flex flex-wrap gap-8 mb-12">
              {course.learners > 0 && <div className="flex items-center gap-3">
                <div className="p-3 rounded-2xl bg-slate-50 dark:bg-zinc-900">
                  <UsersIcon className="w-5 h-5 text-slate-400" />
                </div>
                <div>
                  <p className="text-[10px] uppercase font-bold text-slate-400 tracking-widest">Enrolled</p>
                  <p className="font-bold dark:text-white">{course.learners.toLocaleString('en-US')}</p>
                </div>
              </div>}
              <div className="flex items-center gap-3">
                <div className="p-3 rounded-2xl bg-slate-50 dark:bg-zinc-900">
                  <GlobeAltIcon className="w-5 h-5 text-slate-400" />
                </div>
                <div>
                  <p className="text-[10px] uppercase font-bold text-slate-400 tracking-widest">Structure</p>
                  <p className="font-bold dark:text-white">{count(curriculum.length, 'Module')} &bull; {count(totalLessons, 'Lesson')}</p>
                </div>
              </div>
              {course.duration && (
                <div className="flex items-center gap-3">
                  <div className="p-3 rounded-2xl bg-slate-50 dark:bg-zinc-900"><ClockIcon className="w-5 h-5 text-slate-400" /></div>
                  <div>
                    <p className="text-[10px] uppercase font-bold text-slate-400 tracking-widest">Duration</p>
                    <p className="font-bold dark:text-white">{course.duration}</p>
                  </div>
                </div>
              )}
            </div>

            {canEnrol && !enrolled && course.price > 0 && (
              <div className="mb-6 max-w-xl">
                <CheckoutBenefitsPanel
                  companyId={course.companyId}
                  resourceType="COURSE"
                  resourceId={course?.id}
                  originalPrice={Number(course?.price || 0)}
                  onBreakdownChange={({ breakdown, couponCode, awardCode }) => {
                    setBenefitBreakdown(breakdown);
                    setAppliedCoupon(couponCode);
                    setAppliedAward(awardCode);
                  }}
                />
              </div>
            )}

            {enrollError && (
              <p className="text-xs font-semibold text-rose-600 mb-4">{enrollError}</p>
            )}

            <div className="flex flex-col sm:flex-row gap-4">
              {canEnrol && <motion.button
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                disabled={enrolling}
                onClick={handleEnroll}
                className="px-10 py-5 rounded-2xl text-white font-bold uppercase text-[11px] tracking-[0.2em] shadow-2xl shadow-blue-500/20 disabled:opacity-50"
                style={{ backgroundColor: primaryColor }}
              >
                {enrolled ? "Continue Learning" : enrolling ? "Enrolling..." : `Enroll Now (${priceLabel})`}
              </motion.button>}
              <button
                type="button"
                onClick={() => document.getElementById("course-outline-section")?.scrollIntoView({ behavior: "smooth" })}
                className="px-10 py-5 rounded-2xl border border-slate-200 dark:border-zinc-800 font-bold uppercase text-[11px] tracking-[0.2em] hover:bg-slate-50 transition-colors flex items-center justify-center gap-2"
              >
                <PlayIcon className="w-4 h-4 fill-current" /> View Syllabus
              </button>
            </div>
          </motion.div>
        </div>

        {/* Hero Image / Visual Side */}
        <div className="w-full lg:w-1/2 relative h-[50vh] lg:h-full bg-slate-100">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={course.imageUrl || 'https://images.unsplash.com/photo-1517245386807-bb43f82c33c4?q=80&w=1200'} alt="" className="absolute inset-0 h-full w-full object-cover" />
          <div className="absolute inset-0 bg-gradient-to-r from-white dark:from-[#050505] via-transparent lg:block hidden" />

          {/* Floating Accolade */}
          <motion.div
            initial={{ y: 50, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ delay: 1 }}
            className="absolute bottom-12 right-12 bg-white/80 dark:bg-black/80 backdrop-blur-xl p-6 rounded-[2rem] border border-white/20 shadow-2xl max-w-xs"
          >
            <CheckBadgeIcon className="w-10 h-10 text-blue-500 mb-4" />
            <p className="text-sm font-bold dark:text-white leading-tight"><EditableElement targetId="courses.detail.certificateNote" label="Certificate note" defaultValue="Finish the course and download your certificate." inline>{(v) => <>{v}</>}</EditableElement></p>
          </motion.div>
        </div>
      </section>

      {/* --- CURRICULUM SECTION: INTERACTIVE ACCORDION --- */}
      <section id="course-outline-section" className="py-32 px-6 lg:px-24 max-w-7xl mx-auto">
        <div className="grid lg:grid-cols-12 gap-20">

          {/* Left: Content Info */}
          <div className="lg:col-span-5">
            <h2 className="text-[10px] font-black uppercase tracking-[0.4em] text-slate-400 mb-6">Course Outline</h2>
            <h3 className="text-4xl font-serif font-bold text-slate-900 dark:text-white mb-8 leading-tight">
              A meticulously <span className="italic font-light">structured</span> learning experience.
            </h3>
            {course.audience && <p className="text-slate-500 dark:text-zinc-400 mb-8 font-light leading-relaxed"><strong className="font-semibold text-slate-900 dark:text-white">Who it is for: </strong>{course.audience}</p>}
            {course.outcomes.length > 0 && <h4 className="mb-4 font-bold text-slate-900 dark:text-white">What you will learn</h4>}

            <div className="space-y-4">
              {course.outcomes.map((feat, i) => (
                <div key={i} className="flex items-center gap-3">
                  <div className="w-5 h-5 rounded-full bg-blue-50 dark:bg-blue-900/30 flex items-center justify-center">
                    <div className="w-1.5 h-1.5 rounded-full bg-blue-600" />
                  </div>
                  <span className="text-sm font-medium text-slate-700 dark:text-zinc-300">{feat}</span>
                </div>
              ))}
            </div>
            {course.requirements.length > 0 && (
              <div className="mt-10">
                <h4 className="mb-4 font-bold text-slate-900 dark:text-white">Before you start</h4>
                <ul className="list-disc space-y-2 pl-5 text-sm text-slate-600 dark:text-zinc-300">{course.requirements.map((r) => <li key={r}>{r}</li>)}</ul>
              </div>
            )}
            {course.instructors.map((person) => (
              <div key={person.name} className="mt-10 border-t border-slate-100 pt-8 dark:border-zinc-800">
                <p className="text-[10px] font-black uppercase tracking-[0.3em] text-slate-400">Instructor</p>
                <p className="mt-2 text-lg font-bold text-slate-900 dark:text-white">{person.name}</p>
                {person.bio && <p className="mt-2 text-sm font-light leading-relaxed text-slate-500 dark:text-zinc-400">{person.bio}</p>}
              </div>
            ))}
          </div>

          {/* Right: The Curriculum List */}
          <div className="lg:col-span-7 space-y-4">
            {curriculum.length === 0 && <p className="rounded-[2rem] border border-dashed border-slate-300 p-10 text-center text-slate-500 dark:border-zinc-700 dark:text-zinc-400">The lessons of this course are being prepared.</p>}
            {curriculum.map((module, idx) => (
              <div
                key={idx}
                className={`group rounded-[2rem] border transition-all duration-500 overflow-hidden ${activeModule === idx
                    ? 'border-slate-900 dark:border-white bg-slate-900 dark:bg-white text-white dark:text-black shadow-2xl'
                    : 'border-slate-100 dark:border-zinc-800 bg-slate-50/50 dark:bg-zinc-900/50'
                  }`}
              >
                <button
                  onClick={() => setActiveModule(activeModule === idx ? null : idx)}
                  className="w-full p-8 flex items-center justify-between text-left"
                >
                  <div className="flex items-center gap-6">
                    <span className={`text-4xl font-serif italic ${activeModule === idx ? 'opacity-40' : 'text-slate-200 dark:text-zinc-800'}`}>
                      0{idx + 1}
                    </span>
                    <div>
                      <h4 className="font-bold text-lg tracking-tight">{module.title}</h4>
                      <div className="flex items-center gap-2 mt-1">
                        <ClockIcon className="w-3.5 h-3.5 opacity-60" />
                        <span className="text-[10px] font-black uppercase tracking-widest opacity-60">{module.duration}</span>
                      </div>
                    </div>
                  </div>
                  <ChevronDownIcon className={`w-5 h-5 transition-transform duration-500 ${activeModule === idx ? 'rotate-180' : ''}`} />
                </button>

                <AnimatePresence>
                  {activeModule === idx && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      className="px-8 pb-8"
                    >
                      <div className="grid sm:grid-cols-2 gap-4 pt-4 border-t border-white/10 dark:border-black/10">
                        {module.topics.map((topic, i) => (
                          <div key={i} className="flex items-center gap-3">
                            <AcademicCapIcon className="w-4 h-4 opacity-40" />
                            <span className="text-sm font-light">{topic.title}{topic.minutes > 0 && <span className="opacity-60"> · {topic.minutes} min</span>}{topic.preview && <Link href={`${learnUrl}?lessonId=${topic.id}`} className="ml-2 font-semibold underline">Free preview</Link>}</span>
                          </div>
                        ))}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            ))}
          </div>
        </div>
      </section>

      {course.reviews.length > 0 && (
        <section id="course-reviews" className="border-t border-slate-100 px-6 py-24 dark:border-zinc-900 lg:px-24">
          <div className="mx-auto max-w-7xl">
            <h2 className="font-serif text-4xl font-bold text-slate-900 dark:text-white">What learners say</h2>
            <div className="mt-10 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
              {course.reviews.map((r) => (
                <figure key={r.id} className="rounded-[2rem] border border-slate-100 bg-slate-50/50 p-8 dark:border-zinc-800 dark:bg-zinc-900/50">
                  <p className="text-sm font-bold text-amber-500" aria-label={`${r.rating} out of 5`}>{'★'.repeat(r.rating)}<span className="text-slate-300 dark:text-zinc-700">{'★'.repeat(5 - r.rating)}</span></p>
                  {r.comment && <blockquote className="mt-4 text-sm font-light leading-relaxed text-slate-600 dark:text-zinc-300">{r.comment}</blockquote>}
                  <figcaption className="mt-4 text-xs font-bold text-slate-900 dark:text-white">{r.reviewerName}</figcaption>
                </figure>
              ))}
            </div>
          </div>
        </section>
      )}

      {course.faqs.length > 0 && (
        <section className="border-t border-slate-100 px-6 py-24 dark:border-zinc-900 lg:px-24">
          <div className="mx-auto max-w-3xl">
            <h2 className="font-serif text-4xl font-bold text-slate-900 dark:text-white">Questions</h2>
            <div className="mt-8 divide-y divide-slate-100 dark:divide-zinc-800">
              {course.faqs.map((f) => (
                <details key={f.q} className="py-5"><summary className="cursor-pointer font-bold text-slate-900 dark:text-white">{f.q}</summary><p className="mt-3 whitespace-pre-line text-sm font-light leading-relaxed text-slate-600 dark:text-zinc-300">{f.a}</p></details>
              ))}
            </div>
          </div>
        </section>
      )}

      {course.related.length > 0 && (
        <section className="border-t border-slate-100 px-6 py-24 dark:border-zinc-900 lg:px-24">
          <div className="mx-auto max-w-7xl">
            <h2 className="font-serif text-4xl font-bold text-slate-900 dark:text-white">More courses</h2>
            <div className="mt-10 grid gap-8 sm:grid-cols-2 lg:grid-cols-3">{course.related.map((c) => <CourseCard key={c.id} course={c} currency={currency} />)}</div>
          </div>
        </section>
      )}

      {/* --- STICKY MOBILE ACTION BAR --- */}
      {canEnrol && <div className="lg:hidden fixed bottom-6 left-6 right-6 z-[100]">
        <div className="bg-white/80 dark:bg-black/80 backdrop-blur-2xl p-4 rounded-[2.5rem] border border-white/20 shadow-2xl flex items-center gap-4">
          <div className="flex-1">
            <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">Course Access</p>
            <p className="text-lg font-bold dark:text-white">{priceLabel}</p>
          </div>
          <button
            type="button"
            disabled={enrolling}
            onClick={handleEnroll}
            className="px-8 py-4 rounded-2xl text-white font-bold uppercase text-[10px] tracking-widest shadow-xl disabled:opacity-50"
            style={{ backgroundColor: primaryColor }}
          >
            {enrolled ? "Continue" : enrolling ? "Enrolling..." : "Enroll Now"}
          </button>
        </div>
      </div>}
    </div>
  );
}