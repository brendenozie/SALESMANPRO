"use client";

import React, { useState } from "react";
import Link from "next/link";
import { toast } from "react-hot-toast";
import { motion, AnimatePresence } from "framer-motion";
import {
  AiFillHeart,
  AiOutlineHeart,
  AiOutlineMessage,
  AiOutlineShareAlt,
  AiFillBook,
  AiOutlineBook,
  AiOutlineSound,
} from "react-icons/ai";
import { IoVolumeMuteOutline, IoLogoWhatsapp } from "react-icons/io5";
import { HiEllipsisHorizontal, HiCheckBadge } from "react-icons/hi2";
import { GhubaFeedItem } from "@/lib/ghuba-feed-service";

interface GhubaFeedActionsProps {
  item: GhubaFeedItem;
  isMuted: boolean;
  isDataSaver?: boolean;
  onToggleSound: () => void;
  onOpenComments: (item: GhubaFeedItem) => void;
  onOpenEnquiry?: (item: GhubaFeedItem) => void;
  onUpdateEngagement?: (listingId: string, updates: Partial<GhubaFeedItem>) => void;
}

export const GhubaFeedActions: React.FC<GhubaFeedActionsProps> = ({
  item,
  isMuted,
  isDataSaver = false,
  onToggleSound,
  onOpenComments,
  onOpenEnquiry,
  onUpdateEngagement,
}) => {
  const [liked, setLiked] = useState(item.viewerState.liked);
  const [likesCount, setLikesCount] = useState(item.engagement.likesCount);
  const [isLiking, setIsLiking] = useState(false);

  const [saved, setSaved] = useState(item.viewerState.saved);
  const [savesCount, setSavesCount] = useState(item.engagement.savesCount);
  const [isSaving, setIsSaving] = useState(false);

  const [showMoreMenu, setShowMoreMenu] = useState(false);

  const formatCount = (count: number) => {
    if (count >= 1_000_000) return `${(count / 1_000_000).toFixed(1)}M`;
    if (count >= 1_000) return `${(count / 1_000).toFixed(1)}K`;
    return count.toString();
  };

  const handleToggleLike = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (isLiking) return;

    const nextLiked = !liked;
    const nextCount = nextLiked ? likesCount + 1 : Math.max(0, likesCount - 1);

    setLiked(nextLiked);
    setLikesCount(nextCount);
    setIsLiking(true);

    if (nextLiked && typeof navigator !== "undefined" && navigator.vibrate) {
      try {
        navigator.vibrate([15]);
      } catch {}
    }

    try {
      const res = await fetch(`/api/ghuba/listings/${item.listingId}/like`, {
        method: nextLiked ? "POST" : "DELETE",
        headers: { "Content-Type": "application/json" },
      });

      if (!res.ok) throw new Error(res.status === 401 ? "unauthorized" : "failed");

      const data = await res.json();
      if (typeof data.likesCount === "number") setLikesCount(data.likesCount);
      onUpdateEngagement?.(item.listingId, {
        viewerState: { ...item.viewerState, liked: nextLiked },
        engagement: { ...item.engagement, likesCount: nextCount },
      });
    } catch (err: any) {
      setLiked(!nextLiked);
      setLikesCount(likesCount);
      toast.error(err.message === "unauthorized" ? "Please sign in to like" : "Failed to update like");
    } finally {
      setIsLiking(false);
    }
  };

  const handleToggleSave = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (isSaving) return;

    const nextSaved = !saved;
    const nextCount = nextSaved ? savesCount + 1 : Math.max(0, savesCount - 1);

    setSaved(nextSaved);
    setSavesCount(nextCount);
    setIsSaving(true);

    if (nextSaved && typeof navigator !== "undefined" && navigator.vibrate) {
      try {
        navigator.vibrate([15]);
      } catch {}
    }

    try {
      const res = await fetch(`/api/ghuba/listings/${item.listingId}/save`, {
        method: nextSaved ? "POST" : "DELETE",
        headers: { "Content-Type": "application/json" },
      });

      if (!res.ok) throw new Error(res.status === 401 ? "unauthorized" : "failed");

      const data = await res.json();
      if (typeof data.savesCount === "number") setSavesCount(data.savesCount);
      toast.success(nextSaved ? "Saved to Wishlist!" : "Removed from Wishlist", { icon: nextSaved ? "🔖" : undefined });

      onUpdateEngagement?.(item.listingId, {
        viewerState: { ...item.viewerState, saved: nextSaved },
        engagement: { ...item.engagement, savesCount: nextCount },
      });
    } catch (err: any) {
      setSaved(!nextSaved);
      setSavesCount(savesCount);
      toast.error(err.message === "unauthorized" ? "Please sign in to save" : "Failed to save listing");
    } finally {
      setIsSaving(false);
    }
  };

  const handleShare = async (e: React.MouseEvent) => {
    e.stopPropagation();
    const reelId = item.id || item.listingId;
    const reelPath = `/ghuba/feed?item=${encodeURIComponent(reelId)}`;
    const shareUrl = typeof window !== "undefined" ? `${window.location.origin}${reelPath}` : reelPath;

    if (typeof navigator !== "undefined" && navigator.share) {
      try {
        await navigator.share({
          title: `${item.title} — Ghuba Reel`,
          text: `Watch "${item.title}" reel on Ghuba Marketplace!`,
          url: shareUrl,
        });
        toast.success("Reel shared successfully!");
        return;
      } catch (err: any) {
        if (err.name === "AbortError") return;
      }
    }
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      await navigator.clipboard.writeText(shareUrl);
      toast.success("Reel link copied to clipboard!");
    }
  };

  const handleWhatsApp = (e: React.MouseEvent) => {
    e.stopPropagation();

    // Sanitize and format phone number for WhatsApp
    const rawPhone = item.seller?.phone || "";
    const cleanDigits = rawPhone.replace(/\D/g, "");

    let targetPhone = "";
    if (cleanDigits.length > 0) {
      if (cleanDigits.startsWith("0") && cleanDigits.length === 10) {
        // Kenyan standard mobile: 07xx / 01xx -> 2547xx / 2541xx
        targetPhone = `254${cleanDigits.slice(1)}`;
      } else if (cleanDigits.startsWith("254") || cleanDigits.length >= 11) {
        targetPhone = cleanDigits;
      } else if (cleanDigits.length === 9) {
        targetPhone = `254${cleanDigits}`;
      } else {
        targetPhone = cleanDigits;
      }
    }

    const reelPath = `/ghuba/feed?item=${encodeURIComponent(item.id || item.listingId)}`;
    const reelUrl = typeof window !== "undefined" ? `${window.location.origin}${reelPath}` : reelPath;
    const msg = `Hi ${item.seller.name}, I found your listing "${item.title}" on Ghuba Marketplace (${reelUrl}). Is it still available?`;

    if (targetPhone) {
      const waUrl = `https://wa.me/${targetPhone}?text=${encodeURIComponent(msg)}`;
      window.open(waUrl, "_blank", "noopener,noreferrer");
    } else {
      // Graceful fallback: If seller has no phone number attached, open in-app Enquiry modal
      if (onOpenEnquiry) {
        toast("Opening seller contact...", { icon: "💬" });
        onOpenEnquiry(item);
      } else {
        toast.error("Seller direct WhatsApp is currently unavailable for this listing.");
      }
    }
  };

  const actionButtonClass = `flex h-11 w-11 items-center justify-center rounded-full ${
    isDataSaver ? "bg-black/75" : "bg-black/50 backdrop-blur-md"
  } border border-white/15 text-white shadow-lg transition-colors hover:bg-black/70 active:scale-95`;

  return (
    <div className="flex flex-col items-center gap-4 text-white">
      {/* 1. Seller Profile Avatar */}
      <motion.div whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.95 }} className="relative mb-1 flex flex-col items-center">
        <Link
          href={item.seller.slug ? `/site/${item.seller.slug}` : item.publicUrl}
          className="relative block h-11 w-11 overflow-hidden rounded-full border-2 border-white shadow-xl"
          onClick={(e) => e.stopPropagation()}
          aria-label={`Visit ${item.seller.name}`}
        >
          {item.seller.logoUrl ? (
            <img src={item.seller.logoUrl} alt={item.seller.name} className="h-full w-full object-cover" />
          ) : (
            <div className="flex h-full w-full items-center justify-center bg-gradient-to-tr from-amber-500 to-rose-500 font-bold text-white text-xs">
              {item.seller.name.slice(0, 2).toUpperCase()}
            </div>
          )}
        </Link>
        {item.seller.isVerified && (
          <span className="absolute -bottom-1 -right-1 rounded-full bg-blue-500 p-0.5 border border-white text-white shadow-md">
            <HiCheckBadge className="h-3.5 w-3.5" />
          </span>
        )}
      </motion.div>

      {/* 2. Like Button */}
      <div className="flex flex-col items-center gap-1">
        <button
          type="button"
          onClick={handleToggleLike}
          aria-label={liked ? "Unlike this listing" : "Like this listing"}
          className={
            liked
              ? "flex h-11 w-11 items-center justify-center rounded-full bg-rose-600 text-white shadow-[0_0_12px_rgba(225,29,72,0.6)] border border-rose-400 active:scale-95 transition-transform"
              : actionButtonClass
          }
        >
          {liked ? <AiFillHeart className="h-6 w-6" /> : <AiOutlineHeart className="h-6 w-6" />}
        </button>
        <span className="text-[11px] font-bold drop-shadow-md tracking-wide">{formatCount(likesCount)}</span>
      </div>

      {/* 3. Comment Button */}
      <div className="flex flex-col items-center gap-1">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onOpenComments(item);
          }}
          aria-label={`View comments (${item.engagement.commentsCount})`}
          className={actionButtonClass}
        >
          <AiOutlineMessage className="h-6 w-6" />
        </button>
        <span className="text-[11px] font-bold drop-shadow-md tracking-wide">{formatCount(item.engagement.commentsCount)}</span>
      </div>

      {/* 4. Save Button */}
      <div className="flex flex-col items-center gap-1">
        <button
          type="button"
          onClick={handleToggleSave}
          aria-label={saved ? "Remove from wishlist" : "Save to wishlist"}
          className={
            saved
              ? "flex h-11 w-11 items-center justify-center rounded-full bg-amber-500 text-white shadow-[0_0_12px_rgba(245,158,11,0.6)] border border-amber-300 active:scale-95 transition-transform"
              : actionButtonClass
          }
        >
          {saved ? <AiFillBook className="h-6 w-6" /> : <AiOutlineBook className="h-6 w-6" />}
        </button>
        <span className="text-[11px] font-bold drop-shadow-md tracking-wide">{formatCount(savesCount)}</span>
      </div>

      {/* 5. Share Button */}
      <div className="flex flex-col items-center gap-1">
        <button
          type="button"
          onClick={handleShare}
          aria-label="Share this listing"
          className={actionButtonClass}
        >
          <AiOutlineShareAlt className="h-6 w-6" />
        </button>
        <span className="text-[11px] font-bold drop-shadow-md tracking-wide">Share</span>
      </div>

      {/* 6. WhatsApp Direct Seller Contact */}
      <div className="flex flex-col items-center gap-1">
        <button
          type="button"
          onClick={handleWhatsApp}
          aria-label={`Chat with ${item.seller.name} on WhatsApp`}
          title={`WhatsApp ${item.seller.name}`}
          className="flex h-11 w-11 items-center justify-center rounded-full bg-[#25D366] text-white shadow-[0_0_12px_rgba(37,211,102,0.6)] border border-[#25D366]/50 hover:bg-[#20ba5a] active:scale-95 transition-all"
        >
          <IoLogoWhatsapp className="h-6 w-6" />
        </button>
        <span className="text-[10px] font-bold drop-shadow-md tracking-tight text-white/95">WhatsApp</span>
      </div>

      {/* 7. Sound Toggle */}
      {item.media.primaryType === "VIDEO" && (
        <div className="flex flex-col items-center gap-1 mt-1">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleSound();
            }}
            aria-label={isMuted ? "Unmute video sound" : "Mute video sound"}
            className="flex h-9 w-9 items-center justify-center rounded-full bg-black/60 border border-white/15 text-white shadow-lg active:scale-95 transition-transform"
          >
            {isMuted ? <IoVolumeMuteOutline className="h-5 w-5" /> : <AiOutlineSound className="h-5 w-5 text-emerald-400" />}
          </button>
        </div>
      )}

      {/* 7. More Options Menu */}
      <div className="relative mt-1">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setShowMoreMenu((p) => !p);
          }}
          aria-label="More options"
          className="flex h-8 w-8 items-center justify-center rounded-full bg-black/40 border border-white/10 text-white/80 hover:text-white active:scale-95"
        >
          <HiEllipsisHorizontal className="h-5 w-5" />
        </button>

        <AnimatePresence>
          {showMoreMenu && (
            <motion.div
              initial={{ opacity: 0, y: 10, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 10, scale: 0.95 }}
              className="absolute right-0 bottom-11 w-48 rounded-xl border border-white/15 bg-zinc-950 p-1.5 shadow-2xl text-sm font-medium text-white z-50 origin-bottom-right"
              onClick={(e) => e.stopPropagation()}
            >
              <Link
                href={item.publicUrl}
                className="block rounded-lg px-3 py-2.5 transition-colors hover:bg-white/15"
                onClick={() => setShowMoreMenu(false)}
              >
                View Full Details
              </Link>
              <Link
                href={item.seller.slug ? `/site/${item.seller.slug}` : "#"}
                className="block rounded-lg px-3 py-2.5 transition-colors hover:bg-white/15"
                onClick={() => setShowMoreMenu(false)}
              >
                Visit Store Profile
              </Link>
              <button
                type="button"
                className="w-full rounded-lg px-3 py-2.5 text-left transition-colors hover:bg-white/15"
                onClick={(e) => {
                  handleShare(e);
                  setShowMoreMenu(false);
                }}
              >
                Copy Link
              </button>
              <div className="h-px w-full bg-white/10 my-1" />
              <button
                type="button"
                className="w-full rounded-lg px-3 py-2.5 text-left text-rose-400 transition-colors hover:bg-rose-500/20"
                onClick={() => {
                  toast.success("Our team will review this listing.");
                  setShowMoreMenu(false);
                }}
              >
                Report Listing
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
};