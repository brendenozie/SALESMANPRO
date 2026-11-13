"use client";

import React, { useState } from "react";
import { useParams } from "next/navigation";
import { ThemeTokens, SectionStyle } from "@/types/website-builder";
import toast from "react-hot-toast";

interface NewsletterProps {
  content: {
    title?: string;
    subtitle?: string;
    buttonText?: string;
    incentiveBadge?: string;
  };
  styles?: SectionStyle;
  theme: ThemeTokens;
  storeSlug?: string;
}

export default function NewsletterSection({
  content,
  styles = {},
  theme,
  storeSlug,
}: NewsletterProps) {
  const params = useParams();
  const resolvedSlug = storeSlug || (typeof params?.slug === "string" ? params.slug : "");
  const {
    title = "Unlock 10% Off Your First Order",
    subtitle = "Sign up for exclusive drops, restock alerts and private promotional codes.",
    buttonText = "Join VIP Club",
    incentiveBadge,
  } = content;

  const [email, setEmail] = useState("");
  const [subscribed, setSubscribed] = useState(false);
  const [loading, setLoading] = useState(false);

  const handleSubscribe = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !resolvedSlug) return;
    setLoading(true);
    try {
      const res = await fetch(`/api/site/${encodeURIComponent(resolvedSlug)}/newsletter/subscribe`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, consentSource: "website_builder_newsletter" }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Subscription failed");
      setSubscribed(true);
      toast.success("Subscribed! Welcome to our newsletter.");
    } catch (err: any) {
      toast.error(err?.message || "Failed to subscribe.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <section
      className="py-16 sm:py-20 px-4 sm:px-6 lg:px-8 border-t border-zinc-200/80 dark:border-zinc-800/80 transition-colors"
      style={{
        backgroundColor: styles.backgroundColor || "#F8FAFC",
        color: styles.textColor || undefined,
      }}
    >
      <div className="max-w-3xl mx-auto text-center space-y-4">
        {incentiveBadge && (
          <span
            className="inline-block text-xs uppercase font-bold tracking-widest px-3 py-1 rounded-full"
            style={{
              backgroundColor: `${theme.primaryColor}1A`,
              color: theme.primaryColor,
            }}
          >
            {incentiveBadge}
          </span>
        )}

        <h2 className="text-3xl sm:text-4xl font-black tracking-tight text-zinc-900 dark:text-white">
          {title}
        </h2>

        <p className="text-sm sm:text-base text-zinc-600 dark:text-zinc-400 max-w-xl mx-auto leading-relaxed">
          {subtitle}
        </p>

        {subscribed ? (
          <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 font-bold text-sm">
            ✓ You&apos;re subscribed! Thank you for joining.
          </div>
        ) : (
          <form
            onSubmit={handleSubscribe}
            className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-4 max-w-md mx-auto"
          >
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Enter your email address"
              aria-label="Email address"
              className="w-full px-5 py-3.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-sm focus:outline-hidden focus:ring-2 focus:ring-rose-500 shadow-xs"
            />
            <button
              type="submit"
              disabled={loading}
              className="w-full sm:w-auto shrink-0 px-6 py-3.5 text-sm font-bold text-white shadow-md transition-transform hover:-translate-y-0.5 active:scale-98 disabled:opacity-60"
              style={{
                backgroundColor: theme.primaryColor,
                borderRadius: theme.buttonRadius === "full" ? "9999px" : "12px",
              }}
            >
              {loading ? "Saving..." : buttonText}
            </button>
          </form>
        )}
      </div>
    </section>
  );
}
