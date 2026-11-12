"use client";

import React, { useState, useEffect } from "react";
import {
  FilmIcon,
  SparklesIcon,
  CheckCircleIcon,
  ExclamationTriangleIcon,
  PlayIcon,
  ArrowDownTrayIcon,
  BookOpenIcon,
  TrophyIcon,
  TvIcon,
  DocumentTextIcon,
  ShieldCheckIcon,
  MegaphoneIcon,
  ArrowPathIcon,
} from "@heroicons/react/24/outline";

export interface CampaignItem {
  id: string;
  code: string;
  title: string;
  product: "SalesmanPro" | "Ghuba" | "Tulivu Apps";
  creativeApprovalStatus: "Approved by Creative Director" | "Under Review" | "Revisions Requested";
  publishingStatus: "Not Authorized" | "Authorized for Syndication" | "Live / Syndicated";
  format: "9:16 Vertical Reel" | "16:9 Landscape 4K" | "Multi-Format";
  duration: string;
  score: number;
  benchmarkTarget: string;
  headline: string;
  hookLine: string;
  ctaLine: string;
  videoSrc: string;
  thumbnailSrc?: string;
  scores: {
    hook: number;
    story: number;
    visual: number;
    motion: number;
    audio: number;
    demo: number;
    brand: number;
    clarity: number;
    cta: number;
    platform: number;
  };
  scriptExcerpt: string;
  storyboardSummary: string;
  revisionHistory?: Array<{ date: string; author: string; note: string }>;
}

const LEADERBOARD_ENTRIES = [
  { discipline: "SaaS Storytelling", gold: "Replit (Parallel Agents)", silver: "Shopify (Make You a Business)", bronze: "Slack", standard: "High-tension contrast between manual chaos and instant digital power" },
  { discipline: "Software Demonstration", gold: "Square for Retail POS (Vidico)", silver: "Airtable Dynamic Grid", bronze: "Loom", standard: "Tactile haptics, barcode optic beeps, and zero tutorial lag" },
  { discipline: "Marketplace Storytelling", gold: "Etsy (Difference Makes Us / Keep Commerce Human)", silver: "eBay (Another Chance)", bronze: "Jumia Kenya", standard: "Authentic human creators, emotional fulfillment, local trust" },
  { discipline: "Product Discovery Feeds", gold: "Amazon Sponsored Video", silver: "TikTok Shop Feed", bronze: "OLX Classic", standard: "100% mute-first clarity, 3-second hook, rapid swipe momentum" },
  { discipline: "Kinetic Motion & Text", gold: "Zelios SaaS Agency", silver: "Opzami Launch Films", bronze: "Markingo 2D", standard: "Typography slamming on musical downbeats, 2.5D floating UI cards" },
  { discipline: "Audio Engineering & SFX", gold: "Square for Retail", silver: "ElevenLabs MCP Launch", bronze: "Notion", standard: "48kHz neural voiceover, Foley button pops, sidechain ducking (-14dB)" },
];

export default function SuperAdminCreativeStudioClient({ currentUser }: { currentUser: any }) {
  const [activeTab, setActiveTab] = useState<"campaigns" | "scripts" | "benchmarks" | "sop">("campaigns");
  const [selectedProduct, setSelectedProduct] = useState<"All" | "SalesmanPro" | "Ghuba" | "Tulivu Apps">("All");
  const [campaigns, setCampaigns] = useState<CampaignItem[]>([]);
  const [selectedCampaign, setSelectedCampaign] = useState<CampaignItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [updating, setUpdating] = useState(false);
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [revisionInput, setRevisionInput] = useState("");
  const [showRevisionModal, setShowRevisionModal] = useState(false);

  const fetchCampaigns = async () => {
    try {
      setLoading(true);
      const res = await fetch("/api/super-admin/creative-studio");
      if (res.ok) {
        const data = await res.json();
        setCampaigns(data);
        if (data.length > 0) {
          setSelectedCampaign((prev) => (prev ? data.find((c: any) => c.id === prev.id) || data[0] : data[0]));
        }
      }
    } catch (err) {
      console.error("Failed to load campaigns", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCampaigns();
  }, []);

  const filteredCampaigns = campaigns.filter(
    (c) => selectedProduct === "All" || c.product === selectedProduct
  );

  const updateCampaignOnServer = async (payload: {
    campaignId: string;
    creativeApprovalStatus?: CampaignItem["creativeApprovalStatus"];
    publishingStatus?: CampaignItem["publishingStatus"];
    revisionNote?: string;
  }) => {
    try {
      setUpdating(true);
      const res = await fetch("/api/super-admin/creative-studio", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...payload,
          author: currentUser?.name || currentUser?.email || "Super Admin",
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Update failed");
      }

      setCampaigns((prev) =>
        prev.map((c) => (c.id === data.campaign.id ? data.campaign : c))
      );
      setSelectedCampaign(data.campaign);
      setActionNotice("Campaign status successfully updated and persisted!");
      setTimeout(() => setActionNotice(null), 4000);
    } catch (err: any) {
      alert(`Error: ${err.message}`);
    } finally {
      setUpdating(false);
    }
  };

  const handleCreativeStatusToggle = (camp: CampaignItem) => {
    const nextStatus =
      camp.creativeApprovalStatus === "Approved by Creative Director"
        ? "Revisions Requested"
        : "Approved by Creative Director";
    updateCampaignOnServer({
      campaignId: camp.id,
      creativeApprovalStatus: nextStatus,
    });
  };

  const handlePublishingToggle = (camp: CampaignItem) => {
    if (camp.creativeApprovalStatus !== "Approved by Creative Director") {
      alert("Validation Gate: You cannot authorize publishing until Creative Approval has been signed off.");
      return;
    }
    const nextStatus =
      camp.publishingStatus === "Authorized for Syndication"
        ? "Not Authorized"
        : "Authorized for Syndication";
    updateCampaignOnServer({
      campaignId: camp.id,
      publishingStatus: nextStatus,
    });
  };

  const handleAddRevisionNote = () => {
    if (!revisionInput.trim() || !selectedCampaign) return;
    updateCampaignOnServer({
      campaignId: selectedCampaign.id,
      creativeApprovalStatus: "Revisions Requested",
      revisionNote: revisionInput.trim(),
    });
    setRevisionInput("");
    setShowRevisionModal(false);
  };

  return (
    <div className="space-y-8">
      {/* Executive Header */}
      <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 border border-indigo-500/20 rounded-3xl p-6 sm:p-8 text-white shadow-2xl relative overflow-hidden">
        <div className="absolute -right-10 -bottom-10 w-72 h-72 bg-indigo-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-500/20 border border-indigo-400/30 text-indigo-300 text-xs font-black uppercase tracking-widest">
              <SparklesIcon className="w-3.5 h-3.5 text-indigo-300" />
              Executive Creative Studio & Marketing Review
            </div>
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-white">
              Commercial Production & Digital Campaigns Hub
            </h1>
            <p className="text-slate-300 text-sm max-w-2xl leading-relaxed">
              Super Admin authority for approving promotional videos, reels, scripts, storyboards, and platform-specific advertising masters for <span className="text-indigo-400 font-bold">SalesmanPro</span>, <span className="text-amber-400 font-bold">Ghuba</span>, and <span className="text-blue-400 font-bold">Tulivu Apps</span>.
            </p>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <div className="p-4 rounded-2xl bg-white/5 border border-white/10 backdrop-blur-md text-center">
              <span className="text-xs uppercase font-bold text-slate-400 block">Studio Quality Score</span>
              <span className="text-2xl font-black text-emerald-400">95 / 100</span>
              <span className="text-[10px] text-emerald-300/80 block mt-0.5">Broadcast Ready</span>
            </div>
            <div className="p-4 rounded-2xl bg-white/5 border border-white/10 backdrop-blur-md text-center">
              <span className="text-xs uppercase font-bold text-slate-400 block">Active Campaigns</span>
              <span className="text-2xl font-black text-indigo-400">{campaigns.length}</span>
              <span className="text-[10px] text-indigo-300/80 block mt-0.5">3 Brands</span>
            </div>
          </div>
        </div>
      </div>

      {actionNotice && (
        <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-700 dark:text-emerald-400 text-sm font-bold flex items-center gap-3 animate-fade-in">
          <CheckCircleIcon className="w-5 h-5 shrink-0" />
          <span>{actionNotice}</span>
        </div>
      )}

      {/* Primary Navigation & Filtering Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
        {/* Main Section Tabs */}
        <div className="flex items-center gap-2 overflow-x-auto">
          {[
            { id: "campaigns", label: "Campaigns & Video Reels", icon: FilmIcon },
            { id: "scripts", label: "Scripts & Storyboards", icon: DocumentTextIcon },
            { id: "benchmarks", label: "Benchmark Leaderboard", icon: TrophyIcon },
            { id: "sop", label: "SOPs & Infrastructure", icon: BookOpenIcon },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap ${
                activeTab === tab.id
                  ? "bg-indigo-600 text-white shadow-md shadow-indigo-600/20"
                  : "bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              <tab.icon className="w-4 h-4" />
              <span>{tab.label}</span>
            </button>
          ))}
        </div>

        {/* Product Filter Tabs & Refresh */}
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1.5 p-1 bg-slate-200/80 dark:bg-slate-900/80 rounded-2xl border border-slate-300 dark:border-slate-800">
            {(["All", "SalesmanPro", "Ghuba", "Tulivu Apps"] as const).map((prod) => (
              <button
                key={prod}
                onClick={() => setSelectedProduct(prod)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                  selectedProduct === prod
                    ? "bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs"
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                {prod}
              </button>
            ))}
          </div>

          <button
            onClick={fetchCampaigns}
            disabled={loading}
            className="p-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-500 hover:text-slate-900 dark:hover:text-white"
            title="Reload from disk"
          >
            <ArrowPathIcon className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

      {/* VIEW 1: CAMPAIGNS & VIDEO REELS */}
      {activeTab === "campaigns" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left Column: Campaigns List */}
          <div className="lg:col-span-5 space-y-4">
            <h2 className="text-xs font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Active Video Campaigns ({filteredCampaigns.length})
            </h2>

            <div className="space-y-3">
              {filteredCampaigns.map((camp) => (
                <div
                  key={camp.id}
                  onClick={() => setSelectedCampaign(camp)}
                  className={`p-5 rounded-2xl border transition-all cursor-pointer text-left relative ${
                    selectedCampaign?.id === camp.id
                      ? "bg-white dark:bg-slate-900 border-indigo-500 ring-2 ring-indigo-500/20 shadow-xl"
                      : "bg-white dark:bg-slate-900/60 border-slate-200 dark:border-slate-800/80 hover:border-slate-300 dark:hover:border-slate-700 hover:shadow-md"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span
                      className={`text-[10px] font-black uppercase px-2.5 py-0.5 rounded-full ${
                        camp.product === "SalesmanPro"
                          ? "bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20"
                          : camp.product === "Ghuba"
                          ? "bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20"
                          : "bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20"
                      }`}
                    >
                      {camp.product} • {camp.code}
                    </span>

                    <span
                      className={`text-[10px] font-black uppercase px-2.5 py-0.5 rounded-full flex items-center gap-1 ${
                        camp.creativeApprovalStatus === "Approved by Creative Director"
                          ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20"
                          : "bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20"
                      }`}
                    >
                      <CheckCircleIcon className="w-3 h-3" />
                      {camp.creativeApprovalStatus}
                    </span>
                  </div>

                  <h3 className="text-sm font-black text-slate-900 dark:text-white line-clamp-1 mb-1">
                    {camp.title}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2 leading-relaxed">
                    {camp.headline}
                  </p>

                  <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800/60 flex items-center justify-between text-xs text-slate-500">
                    <span className="flex items-center gap-1.5 font-bold">
                      <TvIcon className="w-3.5 h-3.5" />
                      {camp.format} ({camp.duration})
                    </span>
                    <span className="font-black text-emerald-600 dark:text-emerald-400">
                      Score: {camp.score} / 100
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Right Column: Detailed Video Review & Dual-Approval Console */}
          {selectedCampaign && (
            <div className="lg:col-span-7 space-y-6">
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-sm">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-slate-200 dark:border-slate-800">
                  <div>
                    <div className="flex items-center gap-2 mb-1">
                      <span className="text-[10px] font-black uppercase tracking-widest text-indigo-600 dark:text-indigo-400">
                        {selectedCampaign.code}
                      </span>
                      <span className="text-slate-400">•</span>
                      <span className="text-xs font-bold text-slate-500">
                        Benchmark: {selectedCampaign.benchmarkTarget}
                      </span>
                    </div>
                    <h2 className="text-xl font-black text-slate-900 dark:text-white">
                      {selectedCampaign.title}
                    </h2>
                  </div>

                  {/* Dual-Gated Approval Buttons (Architecture Rule: Separate Creative Approval from Publishing) */}
                  <div className="flex flex-col sm:flex-row items-end sm:items-center gap-2">
                    {/* Gate 1: Creative Direction Signoff */}
                    <button
                      onClick={() => handleCreativeStatusToggle(selectedCampaign)}
                      disabled={updating}
                      className={`px-3.5 py-2 rounded-xl text-xs font-black flex items-center gap-1.5 transition-all shadow-xs ${
                        selectedCampaign.creativeApprovalStatus === "Approved by Creative Director"
                          ? "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200"
                          : "bg-emerald-600 hover:bg-emerald-700 text-white shadow-emerald-600/20"
                      }`}
                    >
                      <ShieldCheckIcon className="w-4 h-4" />
                      {selectedCampaign.creativeApprovalStatus === "Approved by Creative Director"
                        ? "Revoke Creative Approval"
                        : "Sign Off Creative Quality"}
                    </button>

                    {/* Gate 2: Publishing Authorization */}
                    <button
                      onClick={() => handlePublishingToggle(selectedCampaign)}
                      disabled={updating}
                      className={`px-3.5 py-2 rounded-xl text-xs font-black flex items-center gap-1.5 transition-all shadow-xs ${
                        selectedCampaign.publishingStatus === "Authorized for Syndication"
                          ? "bg-purple-600 hover:bg-purple-700 text-white shadow-purple-600/20"
                          : "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200"
                      }`}
                    >
                      <MegaphoneIcon className="w-4 h-4" />
                      {selectedCampaign.publishingStatus === "Authorized for Syndication"
                        ? "Revoke Syndication Authorization"
                        : "Authorize for Ad Syndication"}
                    </button>
                  </div>
                </div>

                {/* Status Badges */}
                <div className="grid grid-cols-2 gap-3 mt-4">
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 flex items-center justify-between">
                    <div>
                      <span className="text-[10px] uppercase font-bold text-slate-400 block">Gate 1: Creative Review</span>
                      <span className="text-xs font-black text-slate-900 dark:text-white">{selectedCampaign.creativeApprovalStatus}</span>
                    </div>
                    <button
                      onClick={() => setShowRevisionModal(true)}
                      className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline"
                    >
                      + Request Revision
                    </button>
                  </div>

                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 flex items-center justify-between">
                    <div>
                      <span className="text-[10px] uppercase font-bold text-slate-400 block">Gate 2: Ad Publishing</span>
                      <span className="text-xs font-black text-slate-900 dark:text-white">{selectedCampaign.publishingStatus}</span>
                    </div>
                    <span className="text-[10px] font-mono text-slate-400">Strictly Enforced</span>
                  </div>
                </div>

                {/* Video Reel Mock / Preview Player Frame */}
                <div className="mt-6 space-y-4">
                  <div className="relative aspect-[9/16] sm:aspect-video max-h-[460px] mx-auto bg-slate-950 rounded-2xl overflow-hidden border border-slate-800 shadow-2xl flex flex-col items-center justify-center p-6 text-center group">
                    <div className="absolute inset-0 bg-radial from-indigo-900/30 via-slate-950 to-slate-950 pointer-events-none" />

                    {/* Safe Zone Boundary Overlay Indicator */}
                    <div className="absolute inset-x-8 top-12 bottom-20 border border-dashed border-indigo-500/20 rounded-xl pointer-events-none flex flex-col justify-between p-2">
                      <span className="text-[9px] uppercase font-mono text-indigo-400/40">Top Safe Area (240px Margin)</span>
                      <span className="text-[9px] uppercase font-mono text-indigo-400/40 self-center bg-black/60 px-2 py-0.5 rounded">
                        Mobile Safe Area: y=320px to y=1480px
                      </span>
                      <span className="text-[9px] uppercase font-mono text-indigo-400/40">Bottom Caption Bound (y=1480px)</span>
                    </div>

                    <div className="relative z-10 space-y-4 max-w-md">
                      <div className="w-16 h-16 rounded-full bg-indigo-600/90 text-white flex items-center justify-center mx-auto shadow-xl shadow-indigo-600/30 group-hover:scale-110 transition-transform cursor-pointer">
                        <PlayIcon className="w-8 h-8 ml-1" />
                      </div>
                      <div>
                        <h4 className="text-base font-black text-white">{selectedCampaign.title}</h4>
                        <p className="text-xs text-indigo-300 font-bold mt-1">
                          Native 1080×1920 • 30fps CFR • 15 Mbps H.264 Master
                        </p>
                        <p className="text-[11px] text-slate-400 mt-2 max-w-sm mx-auto italic">
                          "{selectedCampaign.hookLine}"
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Video Specifications & Audio Attributes */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
                    <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800">
                      <span className="text-[10px] uppercase font-bold text-slate-400 block">Duration</span>
                      <span className="text-xs font-black text-slate-800 dark:text-slate-200">{selectedCampaign.duration}</span>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800">
                      <span className="text-[10px] uppercase font-bold text-slate-400 block">Audio Engine</span>
                      <span className="text-xs font-black text-indigo-600 dark:text-indigo-400">48kHz Neural Stereo</span>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800">
                      <span className="text-[10px] uppercase font-bold text-slate-400 block">Music Ducking</span>
                      <span className="text-xs font-black text-emerald-600 dark:text-emerald-400">-14 dB Auto-Sidechain</span>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800">
                      <span className="text-[10px] uppercase font-bold text-slate-400 block">Bitrate Profile</span>
                      <span className="text-xs font-black text-slate-800 dark:text-slate-200">18.2 Mbps CRF 18</span>
                    </div>
                  </div>
                </div>

                {/* 10-Dimension Scorecard Inspection */}
                <div className="mt-8 pt-6 border-t border-slate-200 dark:border-slate-800">
                  <div className="flex items-center justify-between mb-4">
                    <h3 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
                      <TrophyIcon className="w-4 h-4 text-amber-500" />
                      10-Dimension 100-Point Quality Audit
                    </h3>
                    <span className="text-xs font-black text-emerald-600 dark:text-emerald-400">
                      Total: {selectedCampaign.score} / 100
                    </span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                    {[
                      { label: "Hook & Attention", score: selectedCampaign.scores.hook, max: 15 },
                      { label: "Story & Emotion", score: selectedCampaign.scores.story, max: 15 },
                      { label: "Visual Quality", score: selectedCampaign.scores.visual, max: 15 },
                      { label: "Editing & Motion", score: selectedCampaign.scores.motion, max: 15 },
                      { label: "Audio & Foley SFX", score: selectedCampaign.scores.audio, max: 10 },
                      { label: "Authentic Demo", score: selectedCampaign.scores.demo, max: 10 },
                      { label: "Brand Alignment", score: selectedCampaign.scores.brand, max: 5 },
                      { label: "Message Clarity", score: selectedCampaign.scores.clarity, max: 5 },
                      { label: "Call to Action", score: selectedCampaign.scores.cta, max: 5 },
                      { label: "Platform Safe Zones", score: selectedCampaign.scores.platform, max: 5 },
                    ].map((dim, i) => (
                      <div
                        key={i}
                        className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/80 dark:border-slate-800 text-left"
                      >
                        <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 block line-clamp-1">
                          {dim.label}
                        </span>
                        <div className="flex items-baseline justify-between mt-1">
                          <span className="text-sm font-black text-slate-900 dark:text-white">{dim.score}</span>
                          <span className="text-[10px] text-slate-400">/ {dim.max}</span>
                        </div>
                        <div className="w-full bg-slate-200 dark:bg-slate-700 h-1 rounded-full mt-1.5 overflow-hidden">
                          <div
                            className="bg-indigo-600 dark:bg-indigo-400 h-full rounded-full"
                            style={{ width: `${(dim.score / dim.max) * 100}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Revision History Log */}
                {selectedCampaign.revisionHistory && selectedCampaign.revisionHistory.length > 0 && (
                  <div className="mt-8 pt-6 border-t border-slate-200 dark:border-slate-800">
                    <h3 className="text-xs font-black uppercase tracking-wider text-slate-400 mb-3">
                      Revision & Audit Log
                    </h3>
                    <div className="space-y-2">
                      {selectedCampaign.revisionHistory.map((rev, idx) => (
                        <div key={idx} className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 text-xs border border-slate-200 dark:border-slate-800">
                          <div className="flex items-center justify-between text-[11px] text-slate-400 mb-1">
                            <span className="font-bold text-indigo-500">{rev.author}</span>
                            <span>{rev.date}</span>
                          </div>
                          <p className="text-slate-700 dark:text-slate-300">{rev.note}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* VIEW 2: SCRIPTS & STORYBOARD REVIEW */}
      {activeTab === "scripts" && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 sm:p-8 space-y-6">
          <div className="border-b border-slate-200 dark:border-slate-800 pb-4">
            <h2 className="text-lg font-black text-slate-900 dark:text-white">
              Approved Commercial Scripts & Visual Pacing Specifications
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              Verify spoken word pacing (max 140 WPM), exact syllable timing, and sound design triggers for each campaign.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {campaigns.map((camp) => (
              <div
                key={camp.id}
                className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 space-y-4"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-black uppercase text-indigo-600 dark:text-indigo-400">
                    {camp.product} • {camp.code}
                  </span>
                  <span className="text-xs font-bold text-slate-400">{camp.duration} Master</span>
                </div>

                <h3 className="text-base font-black text-slate-900 dark:text-white">{camp.title}</h3>

                <div className="space-y-2">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                    Spoken Narration Script
                  </h4>
                  <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 font-serif italic">
                    "{camp.scriptExcerpt}"
                  </p>
                </div>

                <div className="space-y-2">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                    Visual Storyboard Sequence
                  </h4>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800">
                    {camp.storyboardSummary}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* VIEW 3: BENCHMARK LEADERBOARD */}
      {activeTab === "benchmarks" && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 sm:p-8 space-y-6">
          <div className="border-b border-slate-200 dark:border-slate-800 pb-4">
            <h2 className="text-lg font-black text-slate-900 dark:text-white flex items-center gap-2">
              <TrophyIcon className="w-5 h-5 text-amber-500" />
              Commercial Benchmark Quality Leaderboard
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              Ranked advertising benchmarks across creative disciplines. Every new production is audited against the Gold Standard.
            </p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-100 dark:bg-slate-800/80 text-slate-700 dark:text-slate-300 uppercase font-black tracking-wider">
                <tr>
                  <th className="p-3.5 rounded-l-xl">Creative Discipline</th>
                  <th className="p-3.5 text-amber-600 dark:text-amber-400">🥇 Gold Benchmark (Rank 1)</th>
                  <th className="p-3.5 text-slate-500 dark:text-slate-300">🥈 Silver Benchmark (Rank 2)</th>
                  <th className="p-3.5 text-amber-800 dark:text-amber-600">🥉 Bronze Benchmark (Rank 3)</th>
                  <th className="p-3.5 rounded-r-xl">Target Quality Standard</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {LEADERBOARD_ENTRIES.map((entry, idx) => (
                  <tr key={idx} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/40 transition-colors">
                    <td className="p-3.5 font-bold text-slate-900 dark:text-white">{entry.discipline}</td>
                    <td className="p-3.5 font-black text-indigo-600 dark:text-indigo-400">{entry.gold}</td>
                    <td className="p-3.5 font-medium text-slate-600 dark:text-slate-400">{entry.silver}</td>
                    <td className="p-3.5 font-medium text-slate-500">{entry.bronze}</td>
                    <td className="p-3.5 text-slate-500 leading-relaxed">{entry.standard}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* VIEW 4: SOPS & PRODUCTION INFRASTRUCTURE */}
      {activeTab === "sop" && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 sm:p-8 space-y-6">
          <div className="border-b border-slate-200 dark:border-slate-800 pb-4">
            <h2 className="text-lg font-black text-slate-900 dark:text-white flex items-center gap-2">
              <BookOpenIcon className="w-5 h-5 text-indigo-500" />
              Standard Operating Procedures (SOP) Knowledge Base
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              Permanent documentation catalog in <code className="text-indigo-600 dark:text-indigo-400 font-mono">docs/creative-studio/</code> ensuring consistent production quality across all future agent turns.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {[
              { code: "SOP-MKT-001", name: "Master 9-Stage Production Workflow", desc: "End-to-end commercial lifecycle from brief to syndication." },
              { code: "SOP-MKT-002", name: "Campaign Planning & Creative Brief", desc: "Target persona segmentation and emotional core driver." },
              { code: "SOP-MKT-003", name: "7-Stage Commercial Script Writing", desc: "Hook, Problem, Pivot, Product, Demo, Benefit, CTA." },
              { code: "SOP-MKT-004", name: "Storyboarding & Safe Zones", desc: "Pacing timestamps, camera vectors, and mobile safe bounds." },
              { code: "SOP-MKT-005", name: "High-DPI Software Demo Capture", desc: "Authentic Playwright recording on live Duka Yangu tenant." },
              { code: "SOP-MKT-006", name: "Adobe Premiere Pro Assembly", desc: "Gzipped .prproj XML timeline synthesis and multi-track layout." },
              { code: "SOP-MKT-007", name: "Photoshop Smart Object Artwork", desc: "High-CTR landscape YouTube thumbnails and 9:16 covers." },
              { code: "SOP-MKT-008", name: "Illustrator Vector Motion Branding", desc: "SVG/AI kinetic typography, badge ribbons, and icons." },
              { code: "SOP-MKT-009", name: "Neural Audio & Dynamic Ducking", desc: "48kHz neural voiceover with -14dB sidechain music ducking." },
              { code: "SOP-MKT-010", name: "Broadcast H.264 / ProRes Encoding", desc: "15-20 Mbps CRF 18 render profiles and faststart flags." },
              { code: "SOP-MKT-011", name: "100-Point Quality Assurance Rubric", desc: "Objective scoring system with 85-point minimum gate." },
              { code: "SOP-MKT-012", name: "Social Media & Ad Syndication", desc: "Packaging, hashtags, safe zones, and Super Admin approvals." },
            ].map((sop, idx) => (
              <div
                key={idx}
                className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/20 hover:border-indigo-500/40 transition-colors"
              >
                <span className="text-[10px] font-black uppercase text-indigo-600 dark:text-indigo-400 block mb-1">
                  {sop.code}
                </span>
                <h4 className="text-xs font-black text-slate-900 dark:text-white mb-1.5">{sop.name}</h4>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">{sop.desc}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Revision Modal */}
      {showRevisionModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 max-w-lg w-full space-y-4 shadow-2xl">
            <h3 className="text-base font-black text-slate-900 dark:text-white">
              Request Creative Revision
            </h3>
            <p className="text-xs text-slate-500">
              Provide feedback on the script, pacing, motion design, or audio balance. This note will be recorded in the campaign revision history.
            </p>
            <textarea
              value={revisionInput}
              onChange={(e) => setRevisionInput(e.target.value)}
              placeholder="e.g. Please shorten the problem intro by 1.5 seconds and increase the volume of the barcode scanner beep..."
              rows={4}
              className="w-full p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
            />
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                onClick={() => setShowRevisionModal(false)}
                className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
              >
                Cancel
              </button>
              <button
                onClick={handleAddRevisionNote}
                className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold"
              >
                Submit Revision Request
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
