'use client';

import React from "react";
import Link from "next/link";
import {
  AcademicCapIcon,
  MapPinIcon,
  PhoneIcon,
  EnvelopeIcon,
  ClockIcon,
} from "@heroicons/react/24/outline";
import { useStoreContext } from "@/contexts/StoreContext";
import { useEditableContent } from "@/contexts/EditableContentContext";
import { useSchoolLinks } from "../schoolLinks";

export default function SchoolFooter() {
  const { storeFormData } = useStoreContext();
  const { buildUrl } = useEditableContent();
  const links = useSchoolLinks();

  const schoolName = storeFormData?.name || "Institutional Academy";
  const description =
    storeFormData?.description ||
    "Nurturing principled, curious, and future-ready learners through holistic academic excellence.";
  const primaryColor = storeFormData?.themeSettings?.primaryColor || "#0F294A";
  const year = new Date().getFullYear();

  return (
    <footer className="bg-slate-950 text-slate-300 border-t border-slate-800">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-10">
        {/* School Identity */}
        <div className="space-y-4">
          <div className="flex items-center gap-3">
            <div
              className="w-10 h-10 rounded-xl flex items-center justify-center text-white shadow-md"
              style={{ backgroundColor: primaryColor }}
            >
              <AcademicCapIcon className="w-6 h-6" />
            </div>
            <span className="text-lg font-extrabold text-white tracking-tight">
              {schoolName}
            </span>
          </div>
          <p className="text-sm text-slate-400 leading-relaxed">{description}</p>
        </div>

        {/* Institutional Portals */}
        <div>
          <h3 className="text-xs font-bold uppercase tracking-widest text-amber-400 mb-4">
            School Portals
          </h3>
          <ul className="space-y-2.5 text-sm">
            <li>
              <Link href={links.portal} className="hover:text-white transition-colors">
                Parent &amp; Guardian Portal
              </Link>
            </li>
            <li>
              <Link href={links.portal} className="hover:text-white transition-colors">
                Student Learning Portal
              </Link>
            </li>
            <li>
              <Link href={links.portal} className="hover:text-white transition-colors">
                Teacher &amp; Faculty Login
              </Link>
            </li>
            <li>
              <Link
                href={links.portal}
                className="hover:text-white transition-colors"
              >
                School Administration
              </Link>
            </li>
          </ul>
        </div>

        {/* Academics & Admissions */}
        <div>
          <h3 className="text-xs font-bold uppercase tracking-widest text-amber-400 mb-4">
            Academics &amp; Life
          </h3>
          <ul className="space-y-2.5 text-sm">
            <li>
              <Link href={links.section("academics")} className="hover:text-white transition-colors">
                Academic Departments
              </Link>
            </li>
            <li>
              <Link href={links.section("admissions")} className="hover:text-white transition-colors">
                Admissions Process
              </Link>
            </li>
            <li>
              <Link href={links.section("notices")} className="hover:text-white transition-colors">
                Notices &amp; Term Calendar
              </Link>
            </li>
            <li>
              <Link href={links.about} className="hover:text-white transition-colors">
                About Our School
              </Link>
            </li>
            <li>
              <Link href={links.apply} className="hover:text-white transition-colors">
                Admissions Office
              </Link>
            </li>
          </ul>
        </div>

        {/* Campus Contact */}
        <div>
          <h3 className="text-xs font-bold uppercase tracking-widest text-amber-400 mb-4">
            Campus Office
          </h3>
          <ul className="space-y-3 text-sm text-slate-400">
            {storeFormData?.address && (
              <li className="flex items-start gap-2.5">
                <MapPinIcon className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                <span>{storeFormData.address}</span>
              </li>
            )}
            {storeFormData?.contactPhone && (
              <li className="flex items-center gap-2.5">
                <PhoneIcon className="w-4 h-4 text-amber-400 shrink-0" />
                <span>{storeFormData.contactPhone}</span>
              </li>
            )}
            {storeFormData?.contactEmail && (
              <li className="flex items-center gap-2.5">
                <EnvelopeIcon className="w-4 h-4 text-amber-400 shrink-0" />
                <span>{storeFormData.contactEmail}</span>
              </li>
            )}
            <li className="flex items-center gap-2.5">
              <ClockIcon className="w-4 h-4 text-amber-400 shrink-0" />
              <span>Mon – Fri: 7:30 AM – 4:30 PM</span>
            </li>
          </ul>
        </div>
      </div>

      <div className="border-t border-slate-800/80 py-6">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500">
          <p>&copy; {year} {schoolName}. All rights reserved.</p>
          <div className="flex items-center gap-5">
            <Link href={buildUrl("/courses/privacypolicy")} className="hover:text-slate-300">
              Privacy Policy
            </Link>
            <Link href={buildUrl("/courses/termsofservice")} className="hover:text-slate-300">
              Terms of Service
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
