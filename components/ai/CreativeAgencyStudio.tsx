"use client";

import React, { useState } from "react";
import {
  SparklesIcon,
  ShoppingBagIcon,
  MegaphoneIcon,
  VideoCameraIcon,
  ChatBubbleLeftRightIcon,
  CheckCircleIcon,
  XCircleIcon,
  ArrowPathIcon,
  ShieldCheckIcon,
  DocumentDuplicateIcon,
  CheckIcon,
  LightBulbIcon,
  StarIcon,
  PhotoIcon,
} from "@heroicons/react/24/outline";

interface CreativeAgencyStudioProps {
  companyId: string;
  slug?: string;
  initialProduct?: {
    productId?: string;
    name?: string;
    description?: string;
    price?: string;
    imageUrl?: string;
    category?: string;
    subcategory?: string;
  };
}

export default function CreativeAgencyStudio({
  companyId,
  slug,
  initialProduct,
}: CreativeAgencyStudioProps) {
  const [brief, setBrief] = useState(
    initialProduct?.name
      ? `Promote our new stock of ${initialProduct.name} (Price: ${initialProduct.price || "Competitive"}, Category: ${initialProduct.category || "General"}). Deliver a complete marketplace listing, promotional reel, social campaign, and WhatsApp sales broadcast.`
      : "I have new stock of premium running shoes. Help me market them across our store, marketplace, Reels, and WhatsApp."
  );

  const [productId, setProductId] = useState(initialProduct?.productId || "");
  const [loadingConcepts, setLoadingConcepts] = useState(false);
  const [concepts, setConcepts] = useState<any[]>([]);
  const [selectedConcept, setSelectedConcept] = useState<any>(null);

  // Production pipeline states
  const [productionState, setProductionState] = useState<
    "IDLE" | "ANALYZING" | "PLANNING" | "GENERATING" | "VALIDATING" | "CORRECTING" | "READY"
  >("IDLE");
  const [isProducing, setIsProducing] = useState(false);
  const [packageResult, setPackageResult] = useState<any>(null);
  const [activeDeliverableTab, setActiveDeliverableTab] = useState<
    "marketplace" | "social" | "whatsapp" | "video" | "graphics"
  >("marketplace");

  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [approvedDeliverables, setApprovedDeliverables] = useState<Record<string, boolean>>({});
  const [publishingToProduct, setPublishingToProduct] = useState(false);
  const [publishResult, setPublishResult] = useState<any>(null);

  const handlePublishToProduct = async () => {
    if (!packageResult?.deliverables?.marketplaceListing) return;
    setPublishingToProduct(true);
    setPublishResult(null);
    try {
      const res = await fetch("/api/ai/production/publish-product", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: productId ? "ATTACH_TO_EXISTING_PRODUCT" : "CREATE_NEW_PRODUCT",
          productId: productId || undefined,
          name: packageResult.deliverables.marketplaceListing.title,
          description: packageResult.deliverables.marketplaceListing.highlightSummary,
          longDescription: packageResult.deliverables.marketplaceListing.detailedDescription,
          tags: packageResult.deliverables.marketplaceListing.seoKeywords || [],
          images: packageResult.deliverables.promotionalGraphics?.concepts || [],
          videos: packageResult.deliverables.videoProductionPlan ? [packageResult.deliverables.videoProductionPlan] : [],
          publishToMarketplace: true,
        }),
      });
      const data = await res.json();
      if (data.success) {
        setPublishResult(data);
      } else {
        alert(data.error || "Failed to publish product.");
      }
    } catch (err: any) {
      alert(err.message || "Error publishing product.");
    } finally {
      setPublishingToProduct(false);
    }
  };

  const handleCopy = (key: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2500);
  };

  const handleGenerateConcepts = async () => {
    if (!brief.trim()) return;
    setLoadingConcepts(true);
    setConcepts([]);
    setSelectedConcept(null);
    try {
      const res = await fetch("/api/ai/production/concepts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: brief, productId: productId || undefined }),
      });
      const data = await res.json();
      if (data.success && Array.isArray(data.concepts)) {
        setConcepts(data.concepts);
        setSelectedConcept(data.concepts[0]);
      } else {
        alert(data.error || "Failed to generate creative concepts.");
      }
    } catch (err: any) {
      alert(err.message || "Error generating concepts.");
    } finally {
      setLoadingConcepts(false);
    }
  };

  const handleStartProduction = async () => {
    if (!brief.trim()) return;
    setIsProducing(true);
    setPackageResult(null);

    // Simulate animated 7-stage state progression
    setProductionState("ANALYZING");
    await new Promise((r) => setTimeout(r, 600));
    setProductionState("PLANNING");
    await new Promise((r) => setTimeout(r, 600));
    setProductionState("GENERATING");

    try {
      const res = await fetch("/api/ai/production/package", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: brief,
          chosenConcept: selectedConcept,
          productId: productId || undefined,
          includeVideoStoryboard: true,
          includeSocialCampaign: true,
          includeWhatsApp: true,
          includeMarketplaceListing: true,
        }),
      });

      setProductionState("VALIDATING");
      await new Promise((r) => setTimeout(r, 600));
      setProductionState("CORRECTING");
      await new Promise((r) => setTimeout(r, 500));

      const data = await res.json();
      if (data.success && data.package) {
        setPackageResult(data.package);
        setProductionState("READY");
      } else {
        alert(data.error || "Failed to produce creative package.");
        setProductionState("IDLE");
      }
    } catch (err: any) {
      alert(err.message || "Production failed.");
      setProductionState("IDLE");
    } finally {
      setIsProducing(false);
    }
  };

  const toggleApproval = (key: string) => {
    setApprovedDeliverables((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  };

  return (
    <div className="space-y-8 max-w-6xl mx-auto">
      {/* Hero Header */}
      <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 rounded-3xl p-6 sm:p-8 text-white shadow-xl relative overflow-hidden border border-indigo-500/20">
        <div className="relative z-10 max-w-2xl">
          <div className="inline-flex items-center gap-2 px-3 py-1 bg-indigo-500/20 border border-indigo-400/30 rounded-full text-xs font-bold text-indigo-300 mb-4">
            <SparklesIcon className="w-4 h-4 text-indigo-300" />
            <span>Autonomous Creative Production Agency</span>
          </div>
          <h2 className="text-2xl sm:text-3xl font-black tracking-tight text-white mb-2">
            One Brief. Complete Coordinated Campaign.
          </h2>
          <p className="text-xs sm:text-sm text-slate-300 leading-relaxed font-normal">
            Enter a natural-language brief. The agency retrieves verified store facts, develops 3 distinct creative concepts, generates marketplace listings, social campaigns, WhatsApp broadcasts, and promotional video storyboards, and independently audits quality before delivery.
          </p>
        </div>
      </div>

      {/* Brief Input & Concept Ideation Stage */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-5">
        <div>
          <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
            Commercial Request / Brief
          </label>
          <textarea
            rows={3}
            value={brief}
            onChange={(e) => setBrief(e.target.value)}
            placeholder="e.g. I have new shoes in stock. Help me market them across our store, marketplace, Reels, and WhatsApp."
            className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3.5 text-xs sm:text-sm text-slate-800 outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
          <div className="flex items-center gap-2">
            <button
              onClick={() =>
                setBrief(
                  "I have new sneakers in stock for KES 4,500. Help me market them across marketplace, reels, WhatsApp, and social."
                )
              }
              className="text-[11px] font-semibold text-slate-500 bg-slate-100 hover:bg-slate-200 px-2.5 py-1.5 rounded-lg transition"
            >
              Example: Sneakers Drop
            </button>
            <button
              onClick={() =>
                setBrief(
                  "Promote our new organic skincare collection with natural ingredients and fast countrywide shipping."
                )
              }
              className="text-[11px] font-semibold text-slate-500 bg-slate-100 hover:bg-slate-200 px-2.5 py-1.5 rounded-lg transition"
            >
              Example: Skincare Line
            </button>
          </div>

          <button
            onClick={handleGenerateConcepts}
            disabled={loadingConcepts || isProducing}
            className="flex items-center gap-2 bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs px-4 py-2.5 rounded-xl transition shadow-sm disabled:opacity-50"
          >
            {loadingConcepts ? (
              <ArrowPathIcon className="w-4 h-4 animate-spin" />
            ) : (
              <LightBulbIcon className="w-4 h-4 text-amber-400" />
            )}
            <span>{loadingConcepts ? "Ideating Concepts..." : "Propose 3 Creative Directions"}</span>
          </button>
        </div>

        {/* 3 Creative Directions Picker */}
        {concepts.length > 0 && (
          <div className="pt-4 border-t border-slate-100 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                Step 1: Choose Your Creative Direction
              </span>
              <span className="text-[11px] text-slate-500">
                Prevents repetitive content & aligns brand voice
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
              {concepts.map((concept) => {
                const isSelected = selectedConcept?.id === concept.id;
                return (
                  <div
                    key={concept.id}
                    onClick={() => setSelectedConcept(concept)}
                    className={`cursor-pointer rounded-xl p-4 border transition-all text-left flex flex-col justify-between ${
                      isSelected
                        ? "border-indigo-600 bg-indigo-50/60 ring-2 ring-indigo-500/20"
                        : "border-slate-200 hover:border-slate-300 bg-white"
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                          {concept.angle.replace("_", " ")}
                        </span>
                        {isSelected && <CheckCircleIcon className="w-4 h-4 text-indigo-600" />}
                      </div>
                      <h4 className="font-bold text-xs text-slate-900 mb-1">{concept.name}</h4>
                      <p className="text-[11px] font-semibold text-indigo-900 mb-2 italic">
                        "{concept.headline}"
                      </p>
                      <p className="text-[11px] text-slate-600 leading-snug mb-3">
                        {concept.coreMessage}
                      </p>
                    </div>

                    <div className="pt-2 border-t border-slate-200/60 text-[10px] text-slate-500 flex justify-between items-center">
                      <span>Mood: {concept.visualMood.slice(0, 24)}...</span>
                      <span className="font-bold text-amber-700">~10 Credits</span>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="pt-3 flex justify-end">
              <button
                onClick={handleStartProduction}
                disabled={isProducing || !selectedConcept}
                className="flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 active:scale-[0.98] transition-all text-white px-5 py-2.5 rounded-xl font-bold text-xs sm:text-sm shadow-md disabled:opacity-50"
              >
                {isProducing ? (
                  <ArrowPathIcon className="w-4 h-4 animate-spin" />
                ) : (
                  <SparklesIcon className="w-4 h-4 text-amber-300" />
                )}
                <span>
                  {isProducing
                    ? "Producing Deliverables..."
                    : `Execute Full Production (${selectedConcept?.name || "Selected Concept"})`}
                </span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Production 7-Stage Tracker */}
      {isProducing && (
        <div className="bg-white rounded-2xl border border-indigo-200 p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-indigo-950 uppercase tracking-wider flex items-center gap-2">
              <ArrowPathIcon className="w-4 h-4 text-indigo-600 animate-spin" />
              <span>Production Pipeline in Progress</span>
            </span>
            <span className="text-xs font-semibold text-indigo-600 capitalize">
              Current: {productionState.toLowerCase()}
            </span>
          </div>

          {/* Stepper bar */}
          <div className="grid grid-cols-6 gap-2 text-center text-[10px] font-bold">
            {[
              { id: "ANALYZING", label: "1. Analyzing" },
              { id: "PLANNING", label: "2. Planning" },
              { id: "GENERATING", label: "3. Generating" },
              { id: "VALIDATING", label: "4. QA Critic" },
              { id: "CORRECTING", label: "5. Correcting" },
              { id: "READY", label: "6. Review" },
            ].map((step, idx) => {
              const active = productionState === step.id;
              return (
                <div
                  key={step.id}
                  className={`p-2 rounded-lg transition-all ${
                    active
                      ? "bg-indigo-600 text-white shadow-xs"
                      : "bg-slate-100 text-slate-500"
                  }`}
                >
                  {step.label}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Finished Multi-Deliverable Workspace */}
      {packageResult && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          {/* Top Score & Approval Bar */}
          <div className="p-5 bg-slate-900 text-white flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-xl bg-emerald-500/20 border border-emerald-400/30 flex items-center justify-center font-black text-lg text-emerald-400">
                {packageResult.overallQualityScore}
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="font-bold text-sm text-white">Commercial QA Score: {packageResult.overallQualityScore}/100</h3>
                  <span className="text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 px-2 py-0.5 rounded-full">
                    Accepted & Verified
                  </span>
                </div>
                <p className="text-xs text-slate-400">
                  Concept: <span className="text-slate-200 font-semibold">{packageResult.chosenConcept?.name || "Direct Value"}</span> • Factual grounding verified against store records
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-xs text-slate-400 font-medium">Credits: {packageResult.totalCreditsConsumed}</span>
            </div>
          </div>

          {/* Deliverables Sub-Navigation */}
          <div className="border-b border-slate-200 bg-slate-50 px-5 flex items-center gap-2 overflow-x-auto">
            {[
              { id: "marketplace", label: "Marketplace Listing", icon: ShoppingBagIcon },
              { id: "social", label: "Social Campaign", icon: MegaphoneIcon },
              { id: "whatsapp", label: "WhatsApp Broadcast", icon: ChatBubbleLeftRightIcon },
              { id: "video", label: "Video Storyboard", icon: VideoCameraIcon },
              { id: "graphics", label: "Graphic Directions", icon: PhotoIcon },
            ].map((tab) => {
              const Icon = tab.icon;
              const active = activeDeliverableTab === tab.id;
              const isApproved = approvedDeliverables[tab.id];
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveDeliverableTab(tab.id as any)}
                  className={`flex items-center gap-2 py-3 px-3.5 border-b-2 text-xs font-bold transition-all whitespace-nowrap ${
                    active
                      ? "border-indigo-600 text-indigo-700 bg-white"
                      : "border-transparent text-slate-600 hover:text-slate-900"
                  }`}
                >
                  <Icon className="w-4 h-4 stroke-[1.75]" />
                  <span>{tab.label}</span>
                  {isApproved && <CheckIcon className="w-3.5 h-3.5 text-emerald-600 stroke-[3]" />}
                </button>
              );
            })}
          </div>

          {/* Tab 1: Marketplace Listing */}
          {activeDeliverableTab === "marketplace" && packageResult.deliverables?.marketplaceListing && (
            <div className="p-6 space-y-5">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <div>
                  <h4 className="text-base font-bold text-slate-900">
                    {packageResult.deliverables.marketplaceListing.title}
                  </h4>
                  <p className="text-xs text-slate-500">
                    Category: <span className="font-semibold text-slate-700">{packageResult.deliverables.marketplaceListing.category}</span>
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    onClick={() =>
                      handleCopy(
                        "mkt_listing",
                        `${packageResult.deliverables.marketplaceListing.title}\n\n${packageResult.deliverables.marketplaceListing.detailedDescription}`
                      )
                    }
                    className="flex items-center gap-1.5 px-3 py-1.5 border border-slate-200 hover:bg-slate-100 rounded-lg text-xs font-bold text-slate-700 transition"
                  >
                    {copiedKey === "mkt_listing" ? <CheckIcon className="w-4 h-4 text-emerald-600" /> : <DocumentDuplicateIcon className="w-4 h-4" />}
                    <span>{copiedKey === "mkt_listing" ? "Copied" : "Copy"}</span>
                  </button>

                  <button
                    onClick={() => toggleApproval("marketplace")}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                      approvedDeliverables.marketplace
                        ? "bg-emerald-600 text-white"
                        : "bg-slate-900 text-white hover:bg-slate-800"
                    }`}
                  >
                    <CheckCircleIcon className="w-4 h-4" />
                    <span>{approvedDeliverables.marketplace ? "Approved" : "Approve"}</span>
                  </button>

                  <button
                    onClick={handlePublishToProduct}
                    disabled={publishingToProduct}
                    className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white shadow-sm transition disabled:opacity-50"
                  >
                    {publishingToProduct ? (
                      <ArrowPathIcon className="w-4 h-4 animate-spin" />
                    ) : (
                      <ShoppingBagIcon className="w-4 h-4" />
                    )}
                    <span>{publishingToProduct ? "Packaging..." : "Publish Complete Item to Ghuba & Marketplace"}</span>
                  </button>
                </div>
              </div>

              {/* Publish Success Banner */}
              {publishResult && (
                <div className="bg-emerald-50 border border-emerald-300 p-4 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-emerald-950">
                  <div>
                    <span className="font-bold text-sm text-emerald-800 flex items-center gap-1.5">
                      <CheckCircleIcon className="w-4 h-4 text-emerald-600" />
                      Live Catalog Item Created!
                    </span>
                    <p className="text-emerald-700 mt-0.5">
                      AI images, graphic concepts, and promotional video plan attached to Product and synchronized to Ghuba Marketplace.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[11px] bg-emerald-100 text-emerald-800 font-bold px-2.5 py-1 rounded border border-emerald-200">
                      Product ID: {publishResult.product?.id?.slice(-8)}
                    </span>
                    <span className="bg-emerald-600 text-white font-bold px-2 py-0.5 rounded text-[10px] uppercase">
                      Live on Ghuba
                    </span>
                  </div>
                </div>
              )}

              {/* Summary Card */}
              <div className="bg-slate-50 border border-slate-200 p-4 rounded-xl text-xs sm:text-sm text-slate-800 leading-relaxed">
                <span className="font-bold block text-slate-900 mb-1">Mobile Card Summary:</span>
                {packageResult.deliverables.marketplaceListing.highlightSummary}
              </div>

              {/* Highlights & Bullet Points */}
              <div>
                <span className="text-xs font-bold text-slate-700 uppercase tracking-wider block mb-2">
                  Key Specifications & Value Highlights
                </span>
                <ul className="space-y-1.5 text-xs text-slate-800 list-disc list-inside">
                  {packageResult.deliverables.marketplaceListing.bulletPoints?.map((bp: string, i: number) => (
                    <li key={i}>{bp}</li>
                  ))}
                </ul>
              </div>

              {/* Long Description */}
              <div>
                <span className="text-xs font-bold text-slate-700 uppercase tracking-wider block mb-2">
                  Full Rich Description
                </span>
                <div className="bg-slate-50 border border-slate-200 p-4 rounded-xl text-xs text-slate-800 whitespace-pre-wrap leading-relaxed">
                  {packageResult.deliverables.marketplaceListing.detailedDescription}
                </div>
              </div>

              {/* FAQ */}
              {packageResult.deliverables.marketplaceListing.buyerFaq?.length > 0 && (
                <div>
                  <span className="text-xs font-bold text-slate-700 uppercase tracking-wider block mb-2">
                    Buyer FAQ & Answers
                  </span>
                  <div className="space-y-2">
                    {packageResult.deliverables.marketplaceListing.buyerFaq.map((faq: any, i: number) => (
                      <div key={i} className="bg-slate-50 border border-slate-200 p-3 rounded-lg text-xs">
                        <span className="font-bold text-slate-900 block mb-0.5">Q: {faq.question}</span>
                        <span className="text-slate-600">A: {faq.answer}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Tab 2: Social Media Campaign */}
          {activeDeliverableTab === "social" && packageResult.deliverables?.socialMediaCampaign && (
            <div className="p-6 space-y-5">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <div>
                  <h4 className="text-base font-bold text-slate-900">
                    Campaign Theme: {packageResult.deliverables.socialMediaCampaign.campaignTheme}
                  </h4>
                  <p className="text-xs text-slate-500">
                    Target Audience: {packageResult.deliverables.socialMediaCampaign.targetAudience}
                  </p>
                </div>

                <button
                  onClick={() => toggleApproval("social")}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                    approvedDeliverables.social
                      ? "bg-emerald-600 text-white"
                      : "bg-slate-900 text-white hover:bg-slate-800"
                  }`}
                >
                  <CheckCircleIcon className="w-4 h-4" />
                  <span>{approvedDeliverables.social ? "Approved" : "Approve Campaign"}</span>
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {/* Facebook */}
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 flex flex-col justify-between">
                  <div>
                    <span className="text-xs font-bold text-blue-700 uppercase tracking-wider block mb-2">
                      Facebook Ad
                    </span>
                    <h5 className="font-bold text-xs text-slate-900 mb-1">
                      {packageResult.deliverables.socialMediaCampaign.platforms.facebook?.headline}
                    </h5>
                    <p className="text-xs text-slate-700 leading-relaxed mb-3">
                      {packageResult.deliverables.socialMediaCampaign.platforms.facebook?.copy}
                    </p>
                  </div>
                  <div className="text-[11px] font-bold text-blue-600">
                    CTA: {packageResult.deliverables.socialMediaCampaign.platforms.facebook?.cta}
                  </div>
                </div>

                {/* Instagram */}
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 flex flex-col justify-between">
                  <div>
                    <span className="text-xs font-bold text-pink-700 uppercase tracking-wider block mb-2">
                      Instagram Post / Reel
                    </span>
                    <p className="text-xs text-slate-700 leading-relaxed mb-3 whitespace-pre-wrap">
                      {packageResult.deliverables.socialMediaCampaign.platforms.instagram?.caption}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1 text-[10px] text-pink-600 font-semibold">
                    {packageResult.deliverables.socialMediaCampaign.platforms.instagram?.hashtags?.map((ht: string, i: number) => (
                      <span key={i}>{ht}</span>
                    ))}
                  </div>
                </div>

                {/* TikTok */}
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 flex flex-col justify-between">
                  <div>
                    <span className="text-xs font-bold text-slate-900 uppercase tracking-wider block mb-2">
                      TikTok Video Hook
                    </span>
                    <p className="text-xs font-bold text-slate-900 mb-2 italic">
                      "{packageResult.deliverables.socialMediaCampaign.platforms.tiktok?.hook}"
                    </p>
                    <p className="text-xs text-slate-700 leading-relaxed mb-3">
                      {packageResult.deliverables.socialMediaCampaign.platforms.tiktok?.scriptSnippet}
                    </p>
                  </div>
                  <div className="text-[10px] text-slate-500 font-medium">
                    Audio: {packageResult.deliverables.socialMediaCampaign.platforms.tiktok?.audioRecommendation}
                  </div>
                </div>
              </div>

              {/* Schedule */}
              <div>
                <span className="text-xs font-bold text-slate-700 uppercase tracking-wider block mb-2">
                  Publishing Calendar
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {packageResult.deliverables.socialMediaCampaign.publishingSchedule?.map((sch: any, i: number) => (
                    <div key={i} className="bg-white border border-slate-200 p-3 rounded-lg text-xs">
                      <span className="font-bold text-indigo-700 block">{sch.day} • {sch.platform}</span>
                      <span className="text-slate-600">{sch.contentFocus}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Tab 3: WhatsApp Broadcast */}
          {activeDeliverableTab === "whatsapp" && packageResult.deliverables?.whatsAppBroadcast && (
            <div className="p-6 space-y-5">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <div>
                  <h4 className="text-base font-bold text-slate-900">WhatsApp Broadcast & Sales Copy</h4>
                  <p className="text-xs text-slate-500">Ready to dispatch to customer contacts via WhatsApp AI</p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => handleCopy("wa_broadcast", packageResult.deliverables.whatsAppBroadcast.broadcastText)}
                    className="flex items-center gap-1.5 px-3 py-1.5 border border-slate-200 hover:bg-slate-100 rounded-lg text-xs font-bold text-slate-700 transition"
                  >
                    {copiedKey === "wa_broadcast" ? <CheckIcon className="w-4 h-4 text-emerald-600" /> : <DocumentDuplicateIcon className="w-4 h-4" />}
                    <span>{copiedKey === "wa_broadcast" ? "Copied" : "Copy Message"}</span>
                  </button>

                  <button
                    onClick={() => toggleApproval("whatsapp")}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                      approvedDeliverables.whatsapp
                        ? "bg-emerald-600 text-white"
                        : "bg-slate-900 text-white hover:bg-slate-800"
                    }`}
                  >
                    <CheckCircleIcon className="w-4 h-4" />
                    <span>{approvedDeliverables.whatsapp ? "Approved" : "Approve Broadcast"}</span>
                  </button>
                </div>
              </div>

              {/* WhatsApp Mock Chat Bubble */}
              <div className="max-w-md mx-auto bg-emerald-50/50 border border-emerald-200/60 p-4 rounded-2xl shadow-xs">
                <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs text-xs text-slate-800 whitespace-pre-wrap leading-relaxed">
                  {packageResult.deliverables.whatsAppBroadcast.broadcastText}
                </div>

                {packageResult.deliverables.whatsAppBroadcast.suggestedQuickReplies?.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {packageResult.deliverables.whatsAppBroadcast.suggestedQuickReplies.map((reply: string, i: number) => (
                      <span key={i} className="bg-emerald-100 text-emerald-800 font-bold text-[11px] px-2.5 py-1 rounded-full border border-emerald-300/40">
                        💬 {reply}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Tab 4: Promotional Video Storyboard */}
          {activeDeliverableTab === "video" && packageResult.deliverables?.promotionalVideoPlan && (
            <div className="p-6 space-y-5">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <div>
                  <h4 className="text-base font-bold text-slate-900">
                    {packageResult.deliverables.promotionalVideoPlan.title}
                  </h4>
                  <p className="text-xs text-slate-500">
                    Format: {packageResult.deliverables.promotionalVideoPlan.aspectRatio} • Duration: ~{packageResult.deliverables.promotionalVideoPlan.totalDurationSeconds}s • Status: <span className="font-semibold text-indigo-700">{packageResult.deliverables.promotionalVideoPlan.productionStatus}</span>
                  </p>
                </div>

                <button
                  onClick={() => toggleApproval("video")}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                    approvedDeliverables.video
                      ? "bg-emerald-600 text-white"
                      : "bg-slate-900 text-white hover:bg-slate-800"
                  }`}
                >
                  <CheckCircleIcon className="w-4 h-4" />
                  <span>{approvedDeliverables.video ? "Approved" : "Approve Storyboard"}</span>
                </button>
              </div>

              {/* Opening Hook */}
              <div className="bg-amber-50 border border-amber-200 p-3.5 rounded-xl text-xs text-amber-950 font-medium">
                <span className="font-bold text-amber-900 block mb-0.5">3-Second Opening Hook:</span>
                "{packageResult.deliverables.promotionalVideoPlan.openingHook}"
              </div>

              {/* Scene Progression */}
              <div className="space-y-3">
                <span className="text-xs font-bold text-slate-700 uppercase tracking-wider block">
                  Scene-by-Scene Storyboard
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                  {packageResult.deliverables.promotionalVideoPlan.scenes?.map((scene: any) => (
                    <div key={scene.sceneNumber} className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 flex flex-col justify-between">
                      <div>
                        <div className="flex items-center justify-between mb-1.5">
                          <span className="font-bold text-xs text-slate-900">Scene {scene.sceneNumber} ({scene.durationSeconds}s)</span>
                          <span className="text-[10px] bg-slate-200 text-slate-700 px-2 py-0.5 rounded font-semibold">{scene.cameraMovement}</span>
                        </div>
                        <p className="text-xs text-slate-600 mb-2">{scene.visualDescription}</p>
                        <p className="text-xs font-bold text-indigo-900 mb-2">Voiceover: "{scene.voiceoverLine}"</p>
                      </div>
                      <div className="pt-2 border-t border-slate-200/60 text-[10px] text-slate-500 flex justify-between">
                        <span>Overlay: {scene.onScreenText}</span>
                        <span>Transition: {scene.transitionToNext}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Audio Direction */}
              <div className="bg-slate-50 border border-slate-200 p-4 rounded-xl text-xs space-y-1">
                <span className="font-bold text-slate-900 block">Music & Audio Direction:</span>
                <span className="text-slate-700">Style: {packageResult.deliverables.promotionalVideoPlan.audioDirection?.musicStyle} ({packageResult.deliverables.promotionalVideoPlan.audioDirection?.bpm} BPM)</span>
              </div>
            </div>
          )}

          {/* Tab 5: Graphic Concepts */}
          {activeDeliverableTab === "graphics" && packageResult.deliverables?.promotionalGraphicConcepts && (
            <div className="p-6 space-y-5">
              <div>
                <h4 className="text-base font-bold text-slate-900">Promotional Graphic Prompts & Styles</h4>
                <p className="text-xs text-slate-500">Aesthetically aligned with your store brand guidelines</p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                {packageResult.deliverables.promotionalGraphicConcepts.map((graphic: any, i: number) => (
                  <div key={i} className="bg-slate-50 border border-slate-200 rounded-xl p-4 flex flex-col justify-between">
                    <div>
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-xs font-bold text-indigo-700 uppercase tracking-wider">{graphic.assetType.replace("_", " ")}</span>
                        <span className="text-[10px] bg-slate-200 px-1.5 py-0.5 rounded font-semibold">{graphic.aspectRatio}</span>
                      </div>
                      <p className="text-xs text-slate-700 leading-relaxed mb-3">{graphic.prompt}</p>
                      <p className="text-xs font-bold text-slate-900 mb-2">Banner Text: "{graphic.overlayText}"</p>
                    </div>

                    <div className="flex items-center gap-1 pt-2 border-t border-slate-200/60">
                      <span className="text-[10px] text-slate-500 mr-1">Brand Palette:</span>
                      {graphic.brandColorPalette?.map((color: string, cIdx: number) => (
                        <div
                          key={cIdx}
                          style={{ backgroundColor: color }}
                          className="w-4 h-4 rounded-full border border-slate-300 shadow-2xs"
                        />
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

