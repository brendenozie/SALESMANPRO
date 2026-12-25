'use client';

import React, { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { motion } from "framer-motion";
import {
  AcademicCapIcon,
  UserGroupIcon,
  BookOpenIcon,
  BuildingLibraryIcon,
  CalendarDaysIcon,
  ClipboardDocumentCheckIcon,
  ShieldCheckIcon,
  SparklesIcon,
  ArrowRightIcon,
  ChevronDownIcon,
  MegaphoneIcon,
  GlobeAltIcon,
  CheckBadgeIcon,
} from "@heroicons/react/24/outline";
import { StoreForm } from "@/types/typings";
import { ThemeSectionContainer } from "@/lib/website-builder/createThemeSectionAdapter";
import { EditableElement } from "@/components/site/EditableElement";
import { useEditableContent } from "@/contexts/EditableContentContext";
import { useSchoolLinks } from "../schoolLinks";
import { useThemeDestination } from "@/lib/website-builder/useThemeDestination";
import { ContentDestinationSchema } from "@/types/website-builder";

const DEFAULT_CAMPUS_HERO =
  "https://images.unsplash.com/photo-1523050854058-8df90110c9f1?w=1800&q=85&auto=format&fit=crop";

function SchoolHeroSection({ pageData }: { pageData: StoreForm }) {
  const links = useSchoolLinks();
  const resolveDestination = useThemeDestination();
  const primary = pageData?.themeSettings?.primaryColor || "#1E3A8A";
  const accent = pageData?.themeSettings?.secondaryColor || "#D97706";
  const heroSlide = pageData?.heroSlides?.[0];
  const heroImg =
    heroSlide?.productImageUrl ||
    heroSlide?.imageUrl ||
    pageData?.bannerUrl ||
    DEFAULT_CAMPUS_HERO;
  const schoolName = pageData?.name || "Institutional Academy";
  const headline =
    heroSlide?.headline || `Shaping Tomorrow's Leaders at ${schoolName}`;
  const subline =
    heroSlide?.subline ||
    pageData?.description ||
    "A premier K-12 academic institution uniting rigorous scholarship, character formation, STEM innovation, and connected parent-student portals.";
  const heroDestination = ContentDestinationSchema.safeParse(heroSlide?.destination);
  const admissionsHref = heroDestination.success
    ? resolveDestination(heroDestination.data, heroSlide?.ctaLink)
    : links.apply;

  const [imgSrc, setImgSrc] = useState<string>(heroImg);

  return (
    <section className="relative min-h-[82vh] w-full flex items-center overflow-hidden bg-slate-950">
      {/* Full-bleed Campus Background */}
      <div className="absolute inset-0 z-0">
        <Image
          src={imgSrc || DEFAULT_CAMPUS_HERO}
          alt={`${schoolName} Campus`}
          fill
          priority
          unoptimized
          sizes="100vw"
          onError={() => setImgSrc(DEFAULT_CAMPUS_HERO)}
          className="object-cover object-center brightness-[0.55]"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-slate-950/95 via-slate-950/75 to-slate-950/25" />
      </div>

      {/* Architectural Editorial Content */}
      <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20 w-full">
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.65 }}
          className="max-w-3xl space-y-7"
        >
          <div className="inline-flex items-center gap-2.5 px-4 py-1.5 rounded-full bg-white/10 backdrop-blur-md border border-white/20 text-amber-300 text-xs font-bold uppercase tracking-widest">
            <SparklesIcon className="w-4 h-4" />
            <EditableElement
              targetId="school.home.hero.badge"
              label="Admissions Badge"
              defaultValue="Admissions Open • Academic Year 2026"
              inline
            >
              Admissions Open • Academic Year 2026
            </EditableElement>
          </div>

          <h1 className="text-4xl sm:text-5xl lg:text-6xl font-black text-white leading-[1.08] tracking-tight">
            <EditableElement
              targetId="school.home.hero.headline"
              label="School Hero Headline"
              defaultValue={headline}
              inline
            >
              {headline}
            </EditableElement>
          </h1>

          <p className="text-base sm:text-lg text-slate-200/90 max-w-2xl leading-relaxed">
            <EditableElement
              targetId="school.home.hero.subline"
              label="School Hero Description"
              defaultValue={subline}
              inline
            >
              {subline}
            </EditableElement>
          </p>

          <div className="flex flex-wrap items-center gap-4 pt-2">
            <Link
              href={admissionsHref}
              className="inline-flex items-center gap-2.5 px-7 py-3.5 rounded-xl text-white font-bold text-sm shadow-xl hover:opacity-95 transition-all"
              style={{ backgroundColor: accent }}
            >
              <span>Apply for Admission</span>
              <ArrowRightIcon className="w-4 h-4" />
            </Link>
            <Link
              href={links.portal}
              className="inline-flex items-center gap-2.5 px-7 py-3.5 rounded-xl bg-white/10 hover:bg-white/20 backdrop-blur-md border border-white/25 text-white font-semibold text-sm transition-all"
            >
              <AcademicCapIcon className="w-5 h-5 text-amber-300" />
              <span>Parent &amp; Student Portal</span>
            </Link>
          </div>

          {/* Institutional Pillars Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-8 border-t border-white/15">
            {[
              { value: "K–12", label: "Full Academic Pathway" },
              { value: "100%", label: "Connected Parent Portal" },
              { value: "STEM+", label: "Labs, Arts & Sports" },
              { value: "Safe", label: "Verified Campus Care" },
            ].map((stat) => (
              <div
                key={stat.label}
                className="rounded-xl bg-white/5 backdrop-blur-sm border border-white/10 p-3.5"
              >
                <p className="text-xl font-black text-amber-300">{stat.value}</p>
                <p className="text-xs text-slate-300 mt-0.5">{stat.label}</p>
              </div>
            ))}
          </div>
        </motion.div>
      </div>

      {/* Bottom accent bar */}
      <div
        className="absolute bottom-0 inset-x-0 h-1.5"
        style={{ background: `linear-gradient(90deg, ${primary}, ${accent})` }}
      />
    </section>
  );
}

function PortalGatewaySection({ pageData }: { pageData: StoreForm }) {
  const links = useSchoolLinks();
  const primary = pageData?.themeSettings?.primaryColor || "#1E3A8A";

  const portals = [
    {
      title: "Parent & Guardian Portal",
      description:
        "View real-time attendance, exam report cards, fee statements, M-Pesa receipts, and direct teacher messages for your linked children.",
      href: links.portal,
      cta: "Open Parent Portal",
      icon: UserGroupIcon,
      badge: "Families",
    },
    {
      title: "Student Learning Portal",
      description:
        "Access class timetables, assignments, revision handouts, exam schedules, and academic progress securely from anywhere.",
      href: links.portal,
      cta: "Open Student Portal",
      icon: BookOpenIcon,
      badge: "Learners",
    },
    {
      title: "Faculty & Teachers",
      description:
        "Manage assigned classes, daily roll-call attendance, lesson plans, assignment grading, and parent communication.",
      href: links.portal,
      cta: "Faculty Sign In",
      icon: ClipboardDocumentCheckIcon,
      badge: "Educators",
    },
    {
      title: "School Administration",
      description:
        "Oversee admissions, classes, streams, fee structures, transport routes, library, hostel, and institutional reports.",
      href: links.portal,
      cta: "Admin Dashboard",
      icon: ShieldCheckIcon,
      badge: "Leadership",
    },
  ];

  return (
    <section id="portals" className="py-20 bg-white dark:bg-slate-900">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center max-w-2xl mx-auto mb-14">
          <span className="inline-block px-3.5 py-1 rounded-full bg-blue-50 dark:bg-blue-950/60 text-blue-800 dark:text-blue-300 text-xs font-bold uppercase tracking-widest mb-3">
            Connected Campus Ecosystem
          </span>
          <h2 className="text-3xl sm:text-4xl font-black text-slate-900 dark:text-white tracking-tight">
            <EditableElement targetId="school.home.portals.title" label="Portals title" defaultValue="Dedicated Role-Based School Portals" inline>Dedicated Role-Based School Portals</EditableElement>
          </h2>
          <p className="text-slate-600 dark:text-slate-400 mt-3 text-base">
            <EditableElement targetId="school.home.portals.subtitle" label="Portals introduction" defaultValue="Every stakeholder has a secure, role-isolated workspace tailored to their daily responsibilities." inline>Every stakeholder has a secure, role-isolated workspace tailored to their daily responsibilities.</EditableElement>
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          {portals.map((portal) => {
            const Icon = portal.icon;
            return (
              <div
                key={portal.title}
                className="group rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/70 p-6 flex flex-col justify-between hover:border-blue-500/60 hover:shadow-xl transition-all duration-300"
              >
                <div>
                  <div className="flex items-center justify-between mb-5">
                    <div
                      className="w-12 h-12 rounded-xl flex items-center justify-center text-white shadow-md"
                      style={{ backgroundColor: primary }}
                    >
                      <Icon className="w-6 h-6" />
                    </div>
                    <span className="text-[11px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full bg-amber-100 dark:bg-amber-900/30 text-amber-800 dark:text-amber-300">
                      {portal.badge}
                    </span>
                  </div>
                  <h3 className="text-lg font-bold text-slate-900 dark:text-white mb-2">
                    {portal.title}
                  </h3>
                  <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                    {portal.description}
                  </p>
                </div>

                <Link
                  href={portal.href}
                  className="mt-6 inline-flex items-center gap-2 text-sm font-bold text-blue-800 dark:text-amber-400 group-hover:gap-3 transition-all"
                >
                  <span>{portal.cta}</span>
                  <ArrowRightIcon className="w-4 h-4" />
                </Link>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

function AcademicDepartmentsSection({ pageData }: { pageData: StoreForm }) {
  const links = useSchoolLinks();
  const accent = pageData?.themeSettings?.secondaryColor || "#D97706";

  const defaultProgrammes = [
    {
      title: "Early Years & Kindergarten",
      level: "Ages 3 – 6",
      description:
        "Play-based literacy, numeracy, creative expression, and social foundations in nurturing classrooms.",
    },
    {
      title: "Primary & Junior School",
      level: "Grades 1 – 9",
      description:
        "Competency-based curriculum integrating languages, mathematics, sciences, coding, and leadership.",
    },
    {
      title: "Senior Secondary & STEM",
      level: "Grades 10 – 12",
      description:
        "Rigorous university-preparatory pathways across Sciences, Humanities, Business, and Creative Arts.",
    },
    {
      title: "Co-Curricular, Sports & Arts",
      level: "All Levels",
      description:
        "Robotics clubs, debate, music conservatory, athletics, swimming, and community stewardship.",
    },
  ];

  const dbCourses = Array.isArray((pageData as any)?.courses) ? (pageData as any).courses : [];
  const items =
    dbCourses.length > 0
      ? dbCourses.slice(0, 6).map((c: any) => ({
        title: c.title || c.name || "Academic Programme",
        level: c.code || c.level || "Academic Department",
        description: c.description || "Structured institutional academic programme.",
      }))
      : defaultProgrammes;

  return (
    <section id="academics" className="py-20 bg-slate-50 dark:bg-slate-950">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-12">
          <div className="max-w-2xl">
            <span className="inline-block px-3.5 py-1 rounded-full bg-amber-100 dark:bg-amber-900/30 text-amber-800 dark:text-amber-300 text-xs font-bold uppercase tracking-widest mb-3">
              Academic Excellence
            </span>
            <h2 className="text-3xl sm:text-4xl font-black text-slate-900 dark:text-white tracking-tight">
              <EditableElement targetId="school.home.academics.title" label="Academics title" defaultValue="Academic Pathways & Departments" inline>Academic Pathways &amp; Departments</EditableElement>
            </h2>
          </div>
          <Link
            href={links.contact}
            className="inline-flex items-center gap-2 text-sm font-bold text-blue-800 dark:text-amber-400 hover:underline"
          >
            <span>Request Prospectus &amp; Fee Structure</span>
            <ArrowRightIcon className="w-4 h-4" />
          </Link>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          {items.map((dept: any, idx: number) => (
            <div
              key={`${dept.title}-${idx}`}
              className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-sm hover:shadow-lg transition-all"
            >
              <div
                className="w-10 h-10 rounded-lg flex items-center justify-center text-white mb-4"
                style={{ backgroundColor: accent }}
              >
                <BuildingLibraryIcon className="w-5 h-5" />
              </div>
              <p className="text-xs font-bold uppercase tracking-wider text-blue-700 dark:text-blue-400 mb-1">
                {dept.level}
              </p>
              <h3 className="text-lg font-bold text-slate-900 dark:text-white mb-2">
                {dept.title}
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                {dept.description}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function AdmissionsJourneySection({ pageData }: { pageData: StoreForm }) {
  const links = useSchoolLinks();
  const primary = pageData?.themeSettings?.primaryColor || "#1E3A8A";

  const steps = [
    {
      num: "01",
      title: "Campus Inquiry & Tour",
      desc: "Schedule a guided campus visit to meet faculty, tour classrooms, and review our academic programmes.",
    },
    {
      num: "02",
      title: "Student Application",
      desc: "Submit student records, birth certificate, and prior school reports through our admissions office.",
    },
    {
      num: "03",
      title: "Placement & Fee Plan",
      desc: "Receive grade placement confirmation, transparent term fee structure, and payment schedule.",
    },
    {
      num: "04",
      title: "Portal Onboarding",
      desc: "Activate parent and student portal credentials for attendance, timetables, notices, and fee receipts.",
    },
  ];

  return (
    <section
      id="admissions"
      className="py-20 text-white relative overflow-hidden"
      style={{ backgroundColor: primary }}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-14">
          <div className="max-w-2xl">
            <span className="inline-block px-3.5 py-1 rounded-full bg-white/15 text-amber-300 text-xs font-bold uppercase tracking-widest mb-3">
              Admissions &amp; Enrollment
            </span>
            <h2 className="text-3xl sm:text-4xl font-black tracking-tight">
              <EditableElement targetId="school.home.admissions.title" label="Admissions title" defaultValue="Simple, Transparent Admissions Process" inline>Simple, Transparent Admissions Process</EditableElement>
            </h2>
          </div>
          <Link
            href={links.apply}
            className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm transition-colors w-fit"
          >
            <span><EditableElement targetId="school.home.admissions.button" label="Admissions button" defaultValue="Start Admission Inquiry" inline>Start Admission Inquiry</EditableElement></span>
            <ArrowRightIcon className="w-4 h-4" />
          </Link>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {steps.map((s) => (
            <div
              key={s.num}
              className="rounded-2xl bg-white/10 backdrop-blur-md border border-white/15 p-6"
            >
              <span className="text-3xl font-black text-amber-300/90">{s.num}</span>
              <h3 className="text-lg font-bold mt-3 mb-2">{s.title}</h3>
              <p className="text-sm text-white/80 leading-relaxed">{s.desc}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function NoticesAndEventsSection({ pageData }: { pageData: StoreForm }) {
  const events = Array.isArray((pageData as any)?.events) ? (pageData as any).events : [];
  const blogs = Array.isArray(pageData?.blogs) ? pageData.blogs : [];
  // The school's own notices for everyone. Those for staff, a class or one family stay in the portals.
  const announcements = (Array.isArray((pageData as any)?.Announcement) ? (pageData as any).Announcement : []).filter(
    (a: any) => a.status === "PUBLISHED" && a.audience === "ALL" && new Date(a.publishedAt) <= new Date() && (!a.expiresAt || new Date(a.expiresAt) > new Date()),
  );
  const notices = [
    ...announcements.slice(0, 3).map((a: any) => ({
      id: a.id,
      kind: "School Notice",
      title: a.title,
      summary: a.summary || a.content || "",
      date: new Date(a.publishedAt).toLocaleDateString("en-GB"),
    })),
    ...events.slice(0, 3).map((e: any) => ({
      id: e.id || e.title,
      kind: "Campus Event",
      title: e.title || "Upcoming School Event",
      summary: e.description || "Check the parent portal for schedule and attendance details.",
      date: e.startDateTime ? new Date(e.startDateTime).toLocaleDateString("en-GB") : "This Term",
    })),
    ...blogs.slice(0, 3).map((b: any) => ({
      id: b.id || b.title,
      kind: "Notice & News",
      title: b.title || "School Announcement",
      summary: b.excerpt || b.description || "Official update from school leadership.",
      date: b.createdAt ? new Date(b.createdAt).toLocaleDateString("en-GB") : "Latest",
    })),
  ].slice(0, 3);

  return (
    <section id="notices" className="py-20 bg-white dark:bg-slate-900">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between mb-10">
          <div>
            <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest text-blue-800 dark:text-amber-400 mb-2">
              <MegaphoneIcon className="w-4 h-4" />
              Noticeboard &amp; Term Calendar
            </span>
            <h2 className="text-3xl font-black text-slate-900 dark:text-white tracking-tight">
              <EditableElement targetId="school.home.notices.title" label="Notices title" defaultValue="Latest School Notices & Events" inline>Latest School Notices &amp; Events</EditableElement>
            </h2>
          </div>
        </div>

        {notices.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-10 text-center bg-slate-50 dark:bg-slate-950/50">
            <CalendarDaysIcon className="w-10 h-10 mx-auto text-blue-700 dark:text-amber-400 mb-3" />
            <h3 className="text-lg font-bold text-slate-900 dark:text-white">
              Term Notices &amp; Calendar Updates
            </h3>
            <p className="text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto mt-1">
              Official term dates, parent-teacher conferences, and school announcements published by administration appear here automatically.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {notices.map((n, idx) => (
              <div
                key={`${n.id}-${idx}`}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-6 flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between text-xs font-bold mb-3">
                    <span className="px-2.5 py-1 rounded-full bg-blue-100 dark:bg-blue-900/40 text-blue-800 dark:text-blue-300">
                      {n.kind}
                    </span>
                    <span className="text-slate-500">{n.date}</span>
                  </div>
                  <h3 className="text-lg font-bold text-slate-900 dark:text-white mb-2">
                    {n.title}
                  </h3>
                  <p className="text-sm text-slate-600 dark:text-slate-400 line-clamp-3">
                    {n.summary}
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

function SchoolFaqSection({ pageData }: { pageData: StoreForm }) {
  const [openIdx, setOpenIdx] = useState<number | null>(0);
  const dbFaqs = Array.isArray(pageData?.faqs) ? pageData.faqs : [];
  const faqs =
    dbFaqs.length > 0
      ? dbFaqs.map((f: any) => ({ q: f.question || f.title, a: f.answer || f.description }))
      : [
        {
          q: "How do parents access attendance, grades, and fee statements?",
          a: "Once your child is enrolled, the school office issues your Parent Portal credentials. Sign in via Parent & Guardian Portal to view only your linked children's records.",
        },
        {
          q: "How are school fees invoiced and paid?",
          a: "Term fee invoices are published to the Parent Portal and support verified M-Pesa, bank, and online payments with instant official receipts.",
        },
        {
          q: "How can I schedule a campus tour or submit an admission inquiry?",
          a: "Click 'Apply for Admission' in the navigation bar to submit an inquiry to our admissions team and book a guided campus visit.",
        },
      ];

  return (
    <section className="py-20 bg-slate-50 dark:bg-slate-950">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center mb-12">
          <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest text-amber-700 dark:text-amber-400 mb-2">
            <CheckBadgeIcon className="w-4 h-4" />
            Admissions &amp; Parent Guide
          </span>
          <h2 className="text-3xl font-black text-slate-900 dark:text-white">
            <EditableElement targetId="school.home.faqs.title" label="Questions title" defaultValue="Frequently Asked Questions" inline>Frequently Asked Questions</EditableElement>
          </h2>
        </div>

        <div className="space-y-3">
          {faqs.map((item: any, idx: number) => {
            const isOpen = openIdx === idx;
            return (
              <div
                key={item.q || idx}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden"
              >
                <button
                  type="button"
                  onClick={() => setOpenIdx(isOpen ? null : idx)}
                  className="w-full px-6 py-4 text-left flex items-center justify-between gap-4 font-bold text-slate-900 dark:text-white"
                >
                  <span>{item.q}</span>
                  <ChevronDownIcon
                    className={`w-5 h-5 shrink-0 transition-transform ${isOpen ? "rotate-180" : ""}`}
                  />
                </button>
                {isOpen && (
                  <div className="px-6 pb-5 text-sm text-slate-600 dark:text-slate-400 leading-relaxed border-t border-slate-100 dark:border-slate-800 pt-3">
                    {item.a}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

export default function SchoolSite({
  pageData,
}: {
  pageData: StoreForm;
  companyId: string;
}) {
  const sectionMap: Record<string, React.ReactNode> = {
    "school-hero": <SchoolHeroSection pageData={pageData} />,
    hero: <SchoolHeroSection pageData={pageData} />,
    "school-portals": <PortalGatewaySection pageData={pageData} />,
    "school-academics": <AcademicDepartmentsSection pageData={pageData} />,
    "school-admissions": <AdmissionsJourneySection pageData={pageData} />,
    "school-notices": <NoticesAndEventsSection pageData={pageData} />,
    "school-faqs": <SchoolFaqSection pageData={pageData} />,
    faqs: <SchoolFaqSection pageData={pageData} />,
  };

  const staticFallback = (
    <>
      <div id="section-school-hero" data-editor-section="school-hero" data-editor-component="SchoolHeroSection">
        <SchoolHeroSection pageData={pageData} />
      </div>
      <div id="section-school-portals" data-editor-section="school-portals" data-editor-component="PortalGatewaySection">
        <PortalGatewaySection pageData={pageData} />
      </div>
      <div id="section-school-academics" data-editor-section="school-academics" data-editor-component="AcademicDepartmentsSection">
        <AcademicDepartmentsSection pageData={pageData} />
      </div>
      <div id="section-school-admissions" data-editor-section="school-admissions" data-editor-component="AdmissionsJourneySection">
        <AdmissionsJourneySection pageData={pageData} />
      </div>
      <div id="section-school-notices" data-editor-section="school-notices" data-editor-component="NoticesAndEventsSection">
        <NoticesAndEventsSection pageData={pageData} />
      </div>
      <div id="section-school-faqs" data-editor-section="school-faqs" data-editor-component="SchoolFaqSection">
        <SchoolFaqSection pageData={pageData} />
      </div>
    </>
  );

  return (
    <div className="font-sans w-full overflow-x-clip">
      <ThemeSectionContainer
        sections={pageData?.sections}
        sectionMap={sectionMap}
        staticFallback={staticFallback}
      />
    </div>
  );
}
