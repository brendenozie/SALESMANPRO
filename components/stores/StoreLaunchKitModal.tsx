"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import QRCode from "qrcode";
import {
  ArrowDownTrayIcon,
  CheckIcon,
  ClipboardDocumentIcon,
  RocketLaunchIcon,
  ShareIcon,
  SparklesIcon,
  XMarkIcon,
} from "@heroicons/react/24/outline";
import toast from "react-hot-toast";

interface StoreLaunchKitModalProps {
  isOpen: boolean;
  onClose: () => void;
  storeSlug: string;
  storeName?: string;
  welcomeCredits?: number;
}

/**
 * Day-1 "Share Your Store" Launch Kit shown immediately after store creation.
 * Generates a downloadable QR Code PNG, 1-click WhatsApp share, and Copy URL
 * so merchants can bring in their first live visitors during their 2-day trial.
 */
export default function StoreLaunchKitModal({
  isOpen,
  onClose,
  storeSlug,
  storeName,
  welcomeCredits = 0,
}: StoreLaunchKitModalProps) {
  const [qrDataUrl, setQrDataUrl] = useState<string>("");
  const [copied, setCopied] = useState(false);

  const publicUrl = storeSlug
    ? `https://${storeSlug}.salesmanpro.store`
    : "https://salesmanpro.store";

  useEffect(() => {
    if (!isOpen || !storeSlug) return;
    let cancelled = false;
    QRCode.toDataURL(publicUrl, {
      width: 320,
      margin: 2,
      color: { dark: "#0F172A", light: "#FFFFFF" },
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [isOpen, storeSlug, publicUrl]);

  if (!isOpen || !storeSlug) return null;

  const displayName = storeName || storeSlug;
  const whatsappMessage = encodeURIComponent(
    `We're now live online! Visit ${displayName} to browse, order, or connect with us: ${publicUrl}`
  );
  const whatsappShareUrl = `https://wa.me/?text=${whatsappMessage}`;

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(publicUrl);
      setCopied(true);
      toast.success("Store link copied!");
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Could not copy link.");
    }
  };

  const handleDownloadQr = () => {
    if (!qrDataUrl) return;
    const link = document.createElement("a");
    link.href = qrDataUrl;
    link.download = `${storeSlug}-store-qr.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.success("QR Code downloaded!");
  };

  return (
    <div className="fixed inset-0 z-50 bg-zinc-950/70 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-lg bg-white dark:bg-zinc-900 rounded-3xl border border-zinc-200 dark:border-zinc-800 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-6 py-5 bg-gradient-to-r from-indigo-600 to-violet-600 text-white flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-white/15 flex items-center justify-center shrink-0">
              <RocketLaunchIcon className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-black tracking-tight">
                Your Store Is Live!
              </h3>
              <p className="text-xs text-indigo-100 mt-0.5">
                2-Day Full Trial activated
                {welcomeCredits > 0 ? ` • ${welcomeCredits} AI Credits added` : ""}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-white/80 hover:text-white hover:bg-white/10 transition"
            aria-label="Close launch kit"
          >
            <XMarkIcon className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-5">
          {/* QR Code & Link */}
          <div className="flex flex-col sm:flex-row items-center gap-5 p-4 rounded-2xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200/80 dark:border-zinc-800">
            <div className="w-32 h-32 rounded-2xl bg-white p-2 border border-zinc-200 shadow-xs flex items-center justify-center shrink-0">
              {qrDataUrl ? (
                <img
                  src={qrDataUrl}
                  alt={`QR Code for ${displayName}`}
                  className="w-full h-full object-contain"
                />
              ) : (
                <SparklesIcon className="w-6 h-6 text-zinc-300 animate-pulse" />
              )}
            </div>
            <div className="flex-1 min-w-0 space-y-2.5 text-center sm:text-left">
              <div className="text-xs font-extrabold uppercase tracking-wider text-zinc-400">
                Day-1 Launch Kit
              </div>
              <p className="text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed">
                Print this QR code for your shop counter or receipts, and share your store link on WhatsApp right away.
              </p>
              <div className="flex items-center gap-1.5 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl px-3 py-1.5">
                <span className="text-[11px] font-mono text-zinc-700 dark:text-zinc-200 truncate flex-1">
                  {publicUrl}
                </span>
                <button
                  type="button"
                  onClick={handleCopyUrl}
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline shrink-0"
                >
                  {copied ? (
                    <>
                      <CheckIcon className="w-3.5 h-3.5" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <ClipboardDocumentIcon className="w-3.5 h-3.5" />
                      <span>Copy</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>

          {/* Share Actions */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <a
              href={whatsappShareUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs transition shadow-xs"
            >
              <ShareIcon className="w-4 h-4" />
              <span>Share on WhatsApp</span>
            </a>
            <button
              type="button"
              onClick={handleDownloadQr}
              disabled={!qrDataUrl}
              className="flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-zinc-900 dark:bg-zinc-100 hover:bg-zinc-800 dark:hover:bg-zinc-200 text-white dark:text-zinc-950 font-bold text-xs transition disabled:opacity-40"
            >
              <ArrowDownTrayIcon className="w-4 h-4" />
              <span>Download QR PNG</span>
            </button>
          </div>

          {/* Next Steps */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-zinc-100 dark:border-zinc-800">
            <Link
              href={`/admin/${encodeURIComponent(storeSlug)}/website-builder`}
              className="text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:underline"
            >
              Customize in Website Builder →
            </Link>
            <Link
              href={`/admin/${encodeURIComponent(storeSlug)}`}
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition"
            >
              Open Store Dashboard →
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
