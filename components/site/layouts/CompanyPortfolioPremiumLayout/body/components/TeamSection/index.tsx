'use client';

import React, { useMemo, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import Image from "next/image";
import { resolveProductMedia } from "@/lib/product-media-resolver";
import {
  ChevronLeftIcon,
  ChevronRightIcon,
} from "@heroicons/react/24/outline";
import { EditableElement } from "@/contexts/EditableContentContext";

interface LeaderProfile {
  id: string;
  name: string;
  role: string;
  quote: string;
  image?: string;
  isPrimary?: boolean;
}

function BottomZigzagBorder({ color }: { color: string }) {
  return (
    <div aria-hidden="true" className="w-full h-[7px] overflow-hidden opacity-75 select-none">
      <svg className="w-full h-full block" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <pattern id="team-zigzag-bottom" width="14" height="7" patternUnits="userSpaceOnUse">
            <polyline points="0,7 7,1 14,7" fill="none" stroke={color} strokeWidth="1.25" />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#team-zigzag-bottom)" />
      </svg>
    </div>
  );
}

function LeaderAvatar({
  image,
  name,
  goldAccent = "#EAB308",
  className = "",
  sizes = "(max-width: 1024px) 100vw, 33vw",
}: {
  image?: string;
  name: string;
  goldAccent?: string;
  className?: string;
  sizes?: string;
}) {
  const media = resolveProductMedia({ imageUrl: image });
  const src = media.thumbnailUrl || media.originalUrl || image;

  if (!src) {
    const initials = name
      .split(" ")
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase())
      .join("");
    return (
      <div
        className={`w-full h-full flex items-center justify-center bg-[#120D08] font-serif font-normal tracking-widest text-2xl select-none ${className}`}
        style={{ color: goldAccent }}
      >
        {initials || "OB"}
      </div>
    );
  }

  return (
    <Image
      decoding="async"
      src={src}
      alt={name}
      fill
      sizes={sizes}
      placeholder={media.blurDataUrl ? "blur" : "empty"}
      blurDataURL={media.blurDataUrl || undefined}
      className={`object-cover ${className}`}
    />
  );
}

export default function TeamSection({ storeFormData }: { storeFormData: any }) {
  const {
    founderImage,
    founderName,
    founderQuote,
    coFounders,
    themeSettings,
  } = storeFormData || {};

  const goldAccent = themeSettings?.primaryColor || "#EAB308";

  const leaders: LeaderProfile[] = useMemo(() => {
    const list: LeaderProfile[] = [];

    const hasPrimaryData = Boolean(
      founderName?.trim() || founderQuote?.trim() || founderImage
    );

    if (hasPrimaryData || !Array.isArray(coFounders) || coFounders.length === 0) {
      list.push({
        id: "primary-founder",
        name: founderName?.trim() || "Executive Leadership",
        role: "Managing Principal & Founder",
        quote:
          founderQuote?.trim() ||
          "When we commit capital, we enter as co-owners of the outcome — aligning our discipline, regional insight, and reputation with the long-term success of every enterprise we back.",
        image: founderImage || undefined,
        isPrimary: true,
      });
    }

    if (Array.isArray(coFounders)) {
      coFounders.forEach((cf: any, idx: number) => {
        if (!cf || (!cf.name?.trim() && !cf.quote?.trim() && !cf.image)) return;
        list.push({
          id: `cofounder-${idx}`,
          name: cf.name?.trim() || `Co-Founder ${idx + 1}`,
          role: cf.role?.trim() || "Co-Founder",
          quote: cf.quote?.trim() || "",
          image: cf.image || undefined,
          isPrimary: false,
        });
      });
    }

    return list;
  }, [founderName, founderQuote, founderImage, coFounders]);

  const [activeIndex, setActiveIndex] = useState(0);
  const safeActiveIndex = activeIndex < leaders.length ? activeIndex : 0;
  const activeLeader = leaders[safeActiveIndex] || leaders[0];

  const count = leaders.length;

  return (
    <section
      id="leadership"
      className="relative w-full bg-[#060504] text-white font-sans overflow-hidden"
    >
      {/* Subtle Ambient Radial Gold Glow & Architectural Grid */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden">
        <div
          className="absolute top-1/3 right-[-6%] w-[460px] h-[460px] rounded-full blur-[140px] opacity-[0.07]"
          style={{
            background: `radial-gradient(circle, ${goldAccent} 0%, transparent 70%)`,
          }}
        />
        <div
          className="absolute inset-0 opacity-[0.035]"
          style={{
            backgroundImage:
              "linear-gradient(to right, #ffffff 1px, transparent 1px), linear-gradient(to bottom, #ffffff 1px, transparent 1px)",
            backgroundSize: "96px 96px",
          }}
        />
      </div>

      <div className="max-w-[1360px] mx-auto px-5 sm:px-8 lg:px-12 py-20 sm:py-24 lg:py-28 relative z-10">
        {/* SECTION HEADER */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-12 sm:mb-16">
          <div className="space-y-3.5">
            <div className="flex items-center gap-3">
              <span
                className="w-5 h-[1.5px] shrink-0"
                style={{ backgroundColor: goldAccent }}
              />
              <EditableElement
                targetId="home.team.tag"
                field="tag"
                label="Leadership Eyebrow"
                type="text"
                defaultContent={count > 1 ? "FOUNDING LEADERSHIP" : "GOVERNANCE & STEWARDSHIP"}
              >
                <span
                  className="font-mono text-[10px] sm:text-[11px] font-semibold uppercase tracking-[0.24em]"
                  style={{ color: goldAccent }}
                >
                  {count > 1 ? "FOUNDING LEADERSHIP" : "GOVERNANCE & STEWARDSHIP"}
                </span>
              </EditableElement>
            </div>

            <h2 className="font-serif font-normal text-[#F5F5F0] text-[clamp(2rem,4vw+0.65rem,3.35rem)] leading-[1.1] tracking-[-0.02em]">
              {count > 1 ? (
                <>
                  Meet the{" "}
                  <span className="italic" style={{ color: goldAccent }}>
                    Founding
                  </span>{" "}
                  Principals
                </>
              ) : (
                <>
                  Founder{" "}
                  <span className="italic" style={{ color: goldAccent }}>
                    Perspective
                  </span>
                </>
              )}
            </h2>
          </div>

          {count > 1 && (
            <div className="inline-flex items-center gap-2.5 px-3.5 py-2 rounded-[4px] border border-amber-500/20 bg-[#090705] font-mono text-[10px] uppercase tracking-[0.2em] text-zinc-400 self-start md:self-auto">
              <span
                className="w-1.5 h-1.5 rounded-full"
                style={{ backgroundColor: goldAccent }}
              />
              <span>{String(count).padStart(2, "0")} Founding Principals</span>
            </div>
          )}
        </div>

        {/* ADAPTIVE LAYOUT BASED ON FOUNDER + CO-FOUNDER COUNT */}

        {/* CASE 1: SINGLE FOUNDER — Architectural Editorial Spotlight */}
        {count === 1 && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
            className="grid grid-cols-1 lg:grid-cols-12 rounded-[6px] border border-amber-500/20 bg-[#090705] overflow-hidden shadow-[0_24px_60px_rgba(0,0,0,0.8)]"
          >
            {/* Left Portrait Column */}
            <div className="lg:col-span-4 border-b lg:border-b-0 lg:border-r border-amber-500/15 bg-[#0C0906] p-6 sm:p-8 flex items-center justify-center">
              <div className="relative aspect-[4/5] w-full max-w-[320px] rounded-[6px] overflow-hidden border border-amber-500/20 bg-[#120D08] group">
                <EditableElement
                  targetId="home.team.founderImage"
                  field="imageUrl"
                  label="Founder Image"
                  type="image"
                  defaultContent={leaders[0].image || "/image77.png"}
                  className="w-full h-full block"
                >
                  <LeaderAvatar
                    image={leaders[0].image}
                    name={leaders[0].name}
                    goldAccent={goldAccent}
                    className="grayscale opacity-85 group-hover:grayscale-0 group-hover:opacity-100 group-hover:scale-105 transition-all duration-700"
                  />
                </EditableElement>
                <div className="absolute inset-0 bg-gradient-to-t from-[#090705]/85 via-transparent to-transparent pointer-events-none" />
                <div
                  className="absolute bottom-3.5 left-3.5 px-2.5 py-1 rounded-[3px] text-[9px] font-mono font-bold uppercase tracking-[0.2em] text-[#0A0A0A]"
                  style={{ backgroundColor: goldAccent }}
                >
                  Principal
                </div>
              </div>
            </div>

            {/* Right Quote & Credential Column */}
            <div className="lg:col-span-8 p-7 sm:p-10 lg:p-14 flex flex-col justify-between bg-gradient-to-br from-[#0F0B07] via-[#090705] to-[#090705]">
              <div>
                <span
                  style={{ color: goldAccent }}
                  className="block font-serif text-6xl leading-none select-none opacity-85 mb-4"
                >
                  &ldquo;
                </span>

                <blockquote className="font-serif text-xl sm:text-2xl lg:text-[26px] text-[#F5F5F0] leading-[1.5] font-normal">
                  <EditableElement
                    targetId="home.team.founderQuote"
                    field="founderQuote"
                    label="Founder Quote"
                    type="text"
                    defaultContent={leaders[0].quote}
                  >
                    {leaders[0].quote}
                  </EditableElement>
                </blockquote>
              </div>

              <div className="mt-10 pt-6 border-t border-amber-500/15 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h3 className="font-serif text-2xl sm:text-3xl font-normal tracking-tight text-white">
                    <EditableElement
                      targetId="home.team.founderName"
                      field="founderName"
                      label="Founder Name"
                      type="text"
                      defaultContent={leaders[0].name}
                    >
                      {leaders[0].name}
                    </EditableElement>
                  </h3>
                  <div className="flex items-center gap-2.5 mt-1.5">
                    <span
                      className="w-4 h-[1.5px]"
                      style={{ backgroundColor: goldAccent }}
                    />
                    <p
                      className="font-mono text-[10px] sm:text-[11px] uppercase tracking-[0.22em]"
                      style={{ color: goldAccent }}
                    >
                      <EditableElement
                        targetId="home.team.founderRole"
                        field="founderRole"
                        label="Founder Role"
                        type="text"
                        defaultContent={leaders[0].role}
                      >
                        {leaders[0].role}
                      </EditableElement>
                    </p>
                  </div>
                </div>

                <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-zinc-500">
                  Nairobi &bull; East &amp; Southern Africa
                </span>
              </div>
            </div>
          </motion.div>
        )}

        {/* CASE 2: TWO FOUNDERS — Unified Hairline-Divided 2-Column Frame */}
        {count === 2 && (
          <div className="grid grid-cols-1 md:grid-cols-2 rounded-[6px] border border-amber-500/20 bg-[#090705] overflow-hidden shadow-[0_24px_60px_rgba(0,0,0,0.8)]">
            {leaders.map((leader, idx) => (
              <motion.article
                key={leader.id}
                initial={{ opacity: 0, y: 16 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.6, delay: idx * 0.1 }}
                className={`group relative p-7 sm:p-9 lg:p-11 flex flex-col justify-between hover:bg-amber-500/[0.025] transition-colors ${
                  idx === 0
                    ? "border-b md:border-b-0 md:border-r border-amber-500/15"
                    : ""
                }`}
              >
                <span
                  className="absolute top-0 left-0 w-0 group-hover:w-full h-[1.5px] transition-all duration-500"
                  style={{ backgroundColor: goldAccent }}
                />

                <div>
                  <div className="flex items-center justify-between mb-5">
                    <span
                      style={{ color: goldAccent }}
                      className="font-serif text-5xl leading-none select-none opacity-85"
                    >
                      &ldquo;
                    </span>
                    <span className="font-mono text-[10px] tracking-[0.2em] text-zinc-500">
                      <span style={{ color: goldAccent }}>0{idx + 1}</span>
                      <span className="mx-1 text-zinc-700">/</span>
                      <span>02</span>
                    </span>
                  </div>

                  {leader.quote && (
                    <p className="text-zinc-300 text-sm sm:text-[15px] leading-[1.78] font-normal mb-8">
                      {leader.quote}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-4 pt-5 border-t border-amber-500/15 mt-auto">
                  <div className="relative w-14 h-16 rounded-[6px] overflow-hidden border border-amber-500/25 bg-[#120D08] shrink-0">
                    <LeaderAvatar
                      image={leader.image}
                      name={leader.name}
                      goldAccent={goldAccent}
                      sizes="96px"
                      className="grayscale opacity-85 group-hover:grayscale-0 group-hover:opacity-100 transition-all duration-500"
                    />
                  </div>
                  <div className="min-w-0">
                    <h3 className="font-serif text-xl font-normal tracking-tight text-[#F5F5F0] truncate">
                      {leader.name}
                    </h3>
                    <p
                      className="font-mono text-[10px] font-semibold uppercase tracking-[0.18em] mt-1 truncate"
                      style={{ color: goldAccent }}
                    >
                      {leader.role}
                    </p>
                  </div>
                </div>
              </motion.article>
            ))}
          </div>
        )}

        {/* CASE 3: THREE FOUNDERS — Unified Hairline-Divided 3-Column Frame */}
        {count === 3 && (
          <div className="grid grid-cols-1 lg:grid-cols-3 rounded-[6px] border border-amber-500/20 bg-[#090705] overflow-hidden shadow-[0_24px_60px_rgba(0,0,0,0.8)]">
            {leaders.map((leader, idx) => (
              <motion.article
                key={leader.id}
                initial={{ opacity: 0, y: 16 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.6, delay: idx * 0.08 }}
                className={`group relative p-7 sm:p-9 flex flex-col justify-between hover:bg-amber-500/[0.025] transition-colors ${
                  idx < 2
                    ? "border-b lg:border-b-0 lg:border-r border-amber-500/15"
                    : ""
                }`}
              >
                <span
                  className="absolute top-0 left-0 w-0 group-hover:w-full h-[1.5px] transition-all duration-500"
                  style={{ backgroundColor: goldAccent }}
                />

                <div>
                  <div className="flex items-center justify-between mb-5">
                    <span
                      style={{ color: goldAccent }}
                      className="font-serif text-5xl leading-none select-none opacity-85"
                    >
                      &ldquo;
                    </span>
                    <span className="font-mono text-[10px] tracking-[0.2em] text-zinc-500">
                      <span style={{ color: goldAccent }}>0{idx + 1}</span>
                      <span className="mx-1 text-zinc-700">/</span>
                      <span>03</span>
                    </span>
                  </div>

                  {leader.quote && (
                    <p className="text-zinc-300 text-sm leading-[1.78] font-normal mb-8">
                      {leader.quote}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-3.5 pt-5 border-t border-amber-500/15 mt-auto">
                  <div className="relative w-12 h-14 rounded-[6px] overflow-hidden border border-amber-500/25 bg-[#120D08] shrink-0">
                    <LeaderAvatar
                      image={leader.image}
                      name={leader.name}
                      goldAccent={goldAccent}
                      sizes="80px"
                      className="grayscale opacity-85 group-hover:grayscale-0 group-hover:opacity-100 transition-all duration-500"
                    />
                  </div>
                  <div className="min-w-0">
                    <h3 className="font-serif text-lg font-normal tracking-tight text-[#F5F5F0] truncate">
                      {leader.name}
                    </h3>
                    <p
                      className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] mt-0.5 truncate"
                      style={{ color: goldAccent }}
                    >
                      {leader.role}
                    </p>
                  </div>
                </div>
              </motion.article>
            ))}
          </div>
        )}

        {/* CASE 4+: FOUR OR MORE FOUNDERS — Interactive Architectural Spotlight + Roster */}
        {count >= 4 && activeLeader && (
          <div className="rounded-[6px] border border-amber-500/20 bg-[#090705] overflow-hidden shadow-[0_24px_60px_rgba(0,0,0,0.8)]">
            {/* Active Leader Spotlight */}
            <div className="p-7 sm:p-10 lg:p-12 border-b border-amber-500/15 bg-gradient-to-br from-[#0F0B07] via-[#090705] to-[#090705]">
              <AnimatePresence mode="wait">
                <motion.div
                  key={activeLeader.id}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.25 }}
                  className="grid grid-cols-1 md:grid-cols-12 gap-7 lg:gap-10 items-center"
                >
                  <div className="md:col-span-4 lg:col-span-3">
                    <div className="relative aspect-[4/5] max-w-[240px] mx-auto md:mx-0 rounded-[6px] overflow-hidden border border-amber-500/25 bg-[#120D08]">
                      <LeaderAvatar
                        image={activeLeader.image}
                        name={activeLeader.name}
                        goldAccent={goldAccent}
                        sizes="260px"
                      />
                    </div>
                  </div>

                  <div className="md:col-span-8 lg:col-span-9 space-y-5">
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <div className="flex items-center gap-2.5 mb-1.5">
                          <span
                            className="w-4 h-[1.5px]"
                            style={{ backgroundColor: goldAccent }}
                          />
                          <span
                            className="font-mono text-[10px] font-semibold uppercase tracking-[0.22em]"
                            style={{ color: goldAccent }}
                          >
                            {activeLeader.role}
                          </span>
                        </div>
                        <h3 className="font-serif text-2xl sm:text-3xl lg:text-4xl font-normal tracking-tight text-[#F5F5F0]">
                          {activeLeader.name}
                        </h3>
                      </div>

                      {/* Square Architectural Controls */}
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            setActiveIndex((prev) => (prev - 1 + count) % count)
                          }
                          aria-label="Previous principal"
                          className="w-9 h-9 rounded-[4px] border border-amber-500/20 bg-[#0D0906] text-zinc-300 hover:border-amber-400/50 hover:text-white flex items-center justify-center transition-colors"
                        >
                          <ChevronLeftIcon className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setActiveIndex((prev) => (prev + 1) % count)
                          }
                          aria-label="Next principal"
                          style={{ backgroundColor: goldAccent }}
                          className="w-9 h-9 rounded-[4px] text-[#0A0A0A] hover:brightness-110 flex items-center justify-center transition-all"
                        >
                          <ChevronRightIcon className="w-4 h-4 stroke-[2.5]" />
                        </button>
                      </div>
                    </div>

                    {activeLeader.quote && (
                      <blockquote className="text-base sm:text-lg text-zinc-300 leading-[1.78] border-l border-amber-500/35 pl-5 font-normal">
                        &ldquo;{activeLeader.quote}&rdquo;
                      </blockquote>
                    )}
                  </div>
                </motion.div>
              </AnimatePresence>
            </div>

            {/* Compact Clickable Principal Roster */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-amber-500/15 bg-[#070604]">
              {leaders.map((leader, idx) => {
                const isActive = idx === safeActiveIndex;
                return (
                  <button
                    key={leader.id}
                    type="button"
                    onClick={() => setActiveIndex(idx)}
                    className={`flex items-center gap-3.5 p-4 sm:p-5 text-left transition-colors relative ${
                      isActive
                        ? "bg-amber-500/[0.06]"
                        : "hover:bg-amber-500/[0.025]"
                    }`}
                  >
                    {isActive && (
                      <span
                        className="absolute top-0 inset-x-0 h-[2px]"
                        style={{ backgroundColor: goldAccent }}
                      />
                    )}
                    <div className="relative w-11 h-12 rounded-[4px] overflow-hidden border border-amber-500/20 bg-[#120D08] shrink-0">
                      <LeaderAvatar
                        image={leader.image}
                        name={leader.name}
                        goldAccent={goldAccent}
                        sizes="56px"
                      />
                    </div>
                    <div className="min-w-0">
                      <p className="font-serif text-base font-normal text-[#F5F5F0] truncate">
                        {leader.name}
                      </p>
                      <p
                        className="font-mono text-[9px] uppercase tracking-[0.16em] truncate mt-0.5"
                        style={{ color: isActive ? goldAccent : "#a1a1aa" }}
                      >
                        {leader.role}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* BOTTOM GOLD ZIGZAG FILIGREE BORDER */}
      <BottomZigzagBorder color={goldAccent} />
    </section>
  );
}