'use client';

import React, { useState } from 'react';
import { motion, AnimatePresence, useMotionValue, useSpring } from 'framer-motion';
import {
  CheckCircleIcon,
  SparklesIcon,
  GiftIcon,
  HeartIcon,
  UserIcon,
  EnvelopeIcon,
  ChatBubbleBottomCenterTextIcon,
  ExclamationCircleIcon,
  PaperAirplaneIcon,
  ClockIcon,
  ShieldCheckIcon,
} from '@heroicons/react/24/outline';

import { useStoreContext } from '@/contexts/StoreContext';

const QUICK_TOPICS = [
  'Sizing & Fit',
  'Order & Delivery',
  'Custom Gift Set',
  'Product Care',
];

export default function ContactSection({ className }: { className?: string }) {
  const { storeFormData } = useStoreContext();
  const primary = storeFormData?.themeSettings?.primaryColor || '#FF8FA3';
  const secondary = storeFormData?.themeSettings?.secondaryColor || '#70D6FF';

  const [formData, setFormData] = useState({
    name: '',
    email: '',
    message: '',
  });
  const [selectedTopic, setSelectedTopic] = useState<string | null>(null);
  const [status, setStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle');
  const [errorMessage, setErrorMessage] = useState('');
  const [focusedField, setFocusedField] = useState<string | null>(null);

  // Subtle ambient spotlight tracking
  const mouseX = useMotionValue(0);
  const mouseY = useMotionValue(0);
  const smoothX = useSpring(mouseX, { damping: 30, stiffness: 180 });
  const smoothY = useSpring(mouseY, { damping: 30, stiffness: 180 });

  const handleMouseMove = (e: React.MouseEvent<HTMLElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    mouseX.set(e.clientX - rect.left);
    mouseY.set(e.clientY - rect.top);
  };

  const handleTopicSelect = (topic: string) => {
    setSelectedTopic((prev) => (prev === topic ? null : topic));
    if (!formData.message.trim()) {
      setFormData((prev) => ({
        ...prev,
        message: `Hi! I have a quick question about ${topic.toLowerCase()}: `,
      }));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name.trim() || !formData.email.trim() || !formData.message.trim()) return;

    setStatus('loading');
    setErrorMessage('');

    try {
      const response = await fetch('/api/conversations/send-to-admin', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          storeId: storeFormData?._id || storeFormData?.id,
          topic: selectedTopic || undefined,
          ...formData,
        }),
      });

      if (!response.ok) {
        const errData = await response.json().catch(() => ({}));
        throw new Error(errData?.message || 'Failed to dispatch message. Please try again.');
      }

      setStatus('success');
      setFormData({ name: '', email: '', message: '' });
      setSelectedTopic(null);
    } catch (err: any) {
      console.error('Contact Submission Error:', err);
      setStatus('error');
      setErrorMessage(err?.message || 'Inquiry delivery failed.');
    }
  };

  return (
    <section
      aria-label="Contact Customer Care"
      onMouseMove={handleMouseMove}
      className={`relative py-16 sm:py-20 lg:py-28 bg-white dark:bg-zinc-950 transition-colors duration-500 overflow-hidden ${
        className || ''
      }`}
    >
      {/* Ambient Dual-Tone Nursery Glow */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden">
        <div
          className="absolute -top-24 left-[15%] w-[320px] sm:w-[480px] lg:w-[620px] h-[320px] sm:h-[480px] lg:h-[620px] rounded-full blur-[120px] sm:blur-[150px] opacity-25 dark:opacity-15"
          style={{ backgroundColor: `${primary}45` }}
        />
        <div
          className="absolute -bottom-24 right-[12%] w-[300px] sm:w-[460px] lg:w-[600px] h-[300px] sm:h-[460px] lg:h-[600px] rounded-full blur-[120px] sm:blur-[150px] opacity-25 dark:opacity-15"
          style={{ backgroundColor: `${secondary}40` }}
        />
      </div>

      <div className="max-w-[1680px] mx-auto px-4 sm:px-8 lg:px-12 relative z-10">
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: '-50px' }}
          transition={{ duration: 0.6, ease: 'easeOut' }}
          className="relative bg-zinc-50/90 dark:bg-zinc-900/85 backdrop-blur-2xl rounded-[2rem] sm:rounded-[3rem] lg:rounded-[3.5rem] p-6 sm:p-10 md:p-14 lg:p-16 xl:p-20 shadow-xl shadow-zinc-200/40 dark:shadow-none border border-zinc-200/75 dark:border-zinc-800 overflow-hidden"
        >
          {/* Interactive Pointer Spotlight (Desktop) */}
          <motion.div
            style={{
              left: smoothX,
              top: smoothY,
              background: `radial-gradient(320px circle, ${primary}14, transparent 80%)`,
            }}
            className="hidden lg:block pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 w-[640px] h-[640px] rounded-full z-0"
          />

          {/* Subtle Decorative Gift Watermark */}
          <div className="hidden sm:block absolute -top-8 -right-8 opacity-[0.04] dark:opacity-[0.06] -rotate-12 pointer-events-none">
            <GiftIcon className="w-56 h-56 lg:w-72 lg:h-72" style={{ color: primary }} />
          </div>

          <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-10 sm:gap-12 lg:gap-16 items-center">
            {/* Left Side: Editorial Content & Parent Assurance */}
            <div className="lg:col-span-6 space-y-6 sm:space-y-8 text-left">
              {/* Parent Community Pill */}
              <div className="inline-flex items-center gap-3 px-3.5 py-1.5 rounded-full bg-white/95 dark:bg-zinc-800/90 border border-zinc-200/70 dark:border-zinc-700 shadow-2xs">
                <div className="flex -space-x-2">
                  {[1, 2, 3].map((i) => (
                    <img
                      key={i}
                      src={`https://i.pravatar.cc/100?u=${i + 40}`}
                      className="w-6 h-6 rounded-full object-cover border-2 border-white dark:border-zinc-800"
                      alt="Parent community member"
                    />
                  ))}
                </div>
                <span className="text-[10px] sm:text-[11px] font-extrabold uppercase tracking-[0.2em] text-zinc-600 dark:text-zinc-300">
                  Joined by 12,000+ Parents
                </span>
              </div>

              {/* Fluid Headline */}
              <h2 className="text-[clamp(2.15rem,4.5vw,4.25rem)] font-black text-zinc-900 dark:text-white leading-[0.98] tracking-tight">
                We are here to{' '}
                <span className="relative inline-block">
                  <span
                    className="relative z-10 bg-clip-text text-transparent italic pr-1"
                    style={{
                      backgroundImage: `linear-gradient(135deg, ${primary}, ${secondary})`,
                    }}
                  >
                    support
                  </span>
                  <svg
                    viewBox="0 0 120 16"
                    className="absolute -bottom-1.5 left-0 w-full h-3 opacity-45"
                    style={{ color: primary }}
                    preserveAspectRatio="none"
                  >
                    <path
                      d="M2 10 Q 32 18 60 9 T 118 10"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="4"
                      strokeLinecap="round"
                    />
                  </svg>
                </span>{' '}
                you.
              </h2>

              <p className="text-sm sm:text-base lg:text-lg text-zinc-500 dark:text-zinc-400 font-medium max-w-xl leading-relaxed">
                Have questions about sizing, nursery delivery, or custom gift bundles? Send us a note and our care specialists will reply within{' '}
                <span className="text-zinc-900 dark:text-white font-extrabold underline decoration-2 underline-offset-4" style={{ textDecorationColor: primary }}>
                  24 hours
                </span>
                .
              </p>

              {/* Feature Guarantees Grid */}
              <div className="grid grid-cols-2 gap-3.5 sm:gap-4 pt-1">
                {[
                  { label: '24/7 Parent Support', color: primary },
                  { label: 'Hassle-Free Returns', color: secondary },
                  { label: 'Personalized Advice', color: secondary },
                  { label: 'Friendly Care Team', color: primary },
                ].map((item) => (
                  <div
                    key={item.label}
                    className="flex items-center gap-2.5 sm:gap-3 p-3 sm:p-3.5 rounded-2xl bg-white/80 dark:bg-zinc-800/50 border border-zinc-200/60 dark:border-zinc-800"
                  >
                    <div
                      className="p-1.5 rounded-xl shrink-0"
                      style={{ backgroundColor: `${item.color}18` }}
                    >
                      <CheckCircleIcon className="w-4 h-4 sm:w-5 sm:h-5" style={{ color: item.color }} />
                    </div>
                    <span className="text-xs sm:text-sm font-extrabold text-zinc-700 dark:text-zinc-200 leading-snug">
                      {item.label}
                    </span>
                  </div>
                ))}
              </div>

              {/* Quick Response Time Note */}
              <div className="hidden sm:flex items-center gap-2.5 text-xs font-semibold text-zinc-400 dark:text-zinc-500 pt-1">
                <ClockIcon className="w-4 h-4" style={{ color: secondary }} />
                <span>Average response time: under 2 hours during nursery hours</span>
              </div>
            </div>

            {/* Right Side: Interactive Contact Card */}
            <div className="lg:col-span-6 relative">
              <div className="bg-white dark:bg-zinc-900/95 rounded-[1.75rem] sm:rounded-[2.25rem] lg:rounded-[2.75rem] p-5 sm:p-8 lg:p-10 border border-zinc-200/80 dark:border-zinc-800 shadow-lg shadow-zinc-200/30 dark:shadow-none">
                <AnimatePresence mode="wait">
                  {status !== 'success' ? (
                    <motion.div
                      key="form-container"
                      initial={{ opacity: 0, y: 12 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -12 }}
                      transition={{ duration: 0.3 }}
                    >
                      {/* Quick Topic Selector */}
                      <div className="mb-5 sm:mb-6">
                        <p className="text-[10px] sm:text-[11px] font-extrabold uppercase tracking-[0.2em] text-zinc-400 dark:text-zinc-500 mb-2.5">
                          Quick Topic (Optional)
                        </p>
                        <div className="flex flex-wrap gap-2">
                          {QUICK_TOPICS.map((topic) => {
                            const isSelected = selectedTopic === topic;
                            return (
                              <button
                                key={topic}
                                type="button"
                                onClick={() => handleTopicSelect(topic)}
                                className={`px-3 sm:px-3.5 py-1.5 rounded-full text-xs font-bold transition-all duration-200 cursor-pointer border ${
                                  isSelected
                                    ? 'text-white border-transparent shadow-sm'
                                    : 'bg-zinc-50 dark:bg-zinc-800/80 text-zinc-600 dark:text-zinc-300 border-zinc-200/80 dark:border-zinc-700 hover:border-zinc-300 dark:hover:border-zinc-600'
                                }`}
                                style={
                                  isSelected
                                    ? {
                                        background: `linear-gradient(135deg, ${primary}, ${secondary})`,
                                      }
                                    : undefined
                                }
                              >
                                {topic}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <form onSubmit={handleSubmit} className="space-y-3.5 sm:space-y-4">
                        {/* Name & Email Row on Tablet+ */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 sm:gap-4">
                          {/* Name Field */}
                          <div
                            className="relative transition-all duration-200 bg-zinc-50/90 dark:bg-zinc-800/60 rounded-2xl border-2"
                            style={{
                              borderColor:
                                focusedField === 'name'
                                  ? primary
                                  : 'rgba(161, 161, 170, 0.15)',
                            }}
                          >
                            <div className="absolute inset-y-0 left-4 flex items-center pointer-events-none">
                              <UserIcon
                                className="h-4 w-4 sm:h-5 sm:w-5 transition-colors"
                                style={{
                                  color: focusedField === 'name' ? primary : '#9CA3AF',
                                }}
                              />
                            </div>
                            <input
                              type="text"
                              required
                              aria-label="Your Name"
                              placeholder="Your Name"
                              value={formData.name}
                              onFocus={() => setFocusedField('name')}
                              onBlur={() => setFocusedField(null)}
                              onChange={(e) =>
                                setFormData({ ...formData, name: e.target.value })
                              }
                              className="w-full bg-transparent py-3.5 sm:py-4 pl-11 sm:pl-12 pr-4 text-zinc-900 dark:text-white font-semibold text-sm placeholder:text-zinc-400 dark:placeholder:text-zinc-500 outline-none"
                            />
                          </div>

                          {/* Email Field */}
                          <div
                            className="relative transition-all duration-200 bg-zinc-50/90 dark:bg-zinc-800/60 rounded-2xl border-2"
                            style={{
                              borderColor:
                                focusedField === 'email'
                                  ? primary
                                  : 'rgba(161, 161, 170, 0.15)',
                            }}
                          >
                            <div className="absolute inset-y-0 left-4 flex items-center pointer-events-none">
                              <EnvelopeIcon
                                className="h-4 w-4 sm:h-5 sm:w-5 transition-colors"
                                style={{
                                  color: focusedField === 'email' ? primary : '#9CA3AF',
                                }}
                              />
                            </div>
                            <input
                              type="email"
                              required
                              aria-label="Email Address"
                              placeholder="Email Address"
                              value={formData.email}
                              onFocus={() => setFocusedField('email')}
                              onBlur={() => setFocusedField(null)}
                              onChange={(e) =>
                                setFormData({ ...formData, email: e.target.value })
                              }
                              className="w-full bg-transparent py-3.5 sm:py-4 pl-11 sm:pl-12 pr-4 text-zinc-900 dark:text-white font-semibold text-sm placeholder:text-zinc-400 dark:placeholder:text-zinc-500 outline-none"
                            />
                          </div>
                        </div>

                        {/* Message Field */}
                        <div
                          className="relative transition-all duration-200 bg-zinc-50/90 dark:bg-zinc-800/60 rounded-2xl border-2"
                          style={{
                            borderColor:
                              focusedField === 'message'
                                ? primary
                                : 'rgba(161, 161, 170, 0.15)',
                          }}
                        >
                          <div className="absolute left-4 top-4 flex items-center pointer-events-none">
                            <ChatBubbleBottomCenterTextIcon
                              className="h-4 w-4 sm:h-5 sm:w-5 transition-colors"
                              style={{
                                color: focusedField === 'message' ? primary : '#9CA3AF',
                              }}
                            />
                          </div>
                          <textarea
                            required
                            rows={4}
                            aria-label="Your Message"
                            placeholder="How can we help you and your little one?"
                            value={formData.message}
                            onFocus={() => setFocusedField('message')}
                            onBlur={() => setFocusedField(null)}
                            onChange={(e) =>
                              setFormData({ ...formData, message: e.target.value })
                            }
                            className="w-full bg-transparent py-3.5 sm:py-4 pl-11 sm:pl-12 pr-4 text-zinc-900 dark:text-white font-semibold text-sm placeholder:text-zinc-400 dark:placeholder:text-zinc-500 outline-none resize-none leading-relaxed"
                          />
                        </div>

                        {/* Error Banner */}
                        {status === 'error' && (
                          <motion.div
                            initial={{ opacity: 0, y: 8 }}
                            animate={{ opacity: 1, y: 0 }}
                            className="flex items-center gap-3 p-3.5 bg-red-500/10 border border-red-500/20 rounded-2xl text-red-600 dark:text-red-400 text-xs font-bold"
                          >
                            <ExclamationCircleIcon className="w-5 h-5 shrink-0" />
                            <p className="flex-1">{errorMessage}</p>
                            <button
                              type="button"
                              onClick={() => setStatus('idle')}
                              className="underline font-black hover:opacity-80 cursor-pointer"
                            >
                              Retry
                            </button>
                          </motion.div>
                        )}

                        {/* Submit Button */}
                        <motion.button
                          whileHover={{ y: -2 }}
                          whileTap={{ scale: 0.98 }}
                          type="submit"
                          disabled={status === 'loading'}
                          className="relative w-full py-4 sm:py-4.5 px-6 rounded-2xl text-white font-extrabold text-sm sm:text-base tracking-wide shadow-xl transition-all flex items-center justify-center gap-3 overflow-hidden group/btn disabled:opacity-60 cursor-pointer"
                          style={{
                            background: `linear-gradient(135deg, ${primary}, ${secondary})`,
                            boxShadow: `0 16px 32px -10px ${primary}66`,
                          }}
                        >
                          {status === 'loading' ? (
                            <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                          ) : (
                            <>
                              <PaperAirplaneIcon className="w-5 h-5 transition-transform duration-300 group-hover/btn:translate-x-1 group-hover/btn:-translate-y-0.5" />
                              <span>Send Message</span>
                            </>
                          )}
                          {/* Subtle Shimmer */}
                          <div className="absolute inset-0 w-full h-full bg-gradient-to-r from-transparent via-white/20 to-transparent -translate-x-full group-hover/btn:translate-x-full transition-transform duration-1000 pointer-events-none" />
                        </motion.button>
                      </form>

                      <div className="mt-5 flex items-center justify-center gap-2 text-[11px] font-semibold text-zinc-400 dark:text-zinc-500">
                        <ShieldCheckIcon className="w-4 h-4 shrink-0" style={{ color: secondary }} />
                        <span>Your details are safe. We never sell or share your data.</span>
                      </div>
                    </motion.div>
                  ) : (
                    <motion.div
                      key="success"
                      initial={{ opacity: 0, scale: 0.95 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.95 }}
                      transition={{ duration: 0.35 }}
                      className="text-center py-10 sm:py-14 px-4 sm:px-6"
                    >
                      <motion.div
                        initial={{ scale: 0 }}
                        animate={{ scale: 1 }}
                        transition={{ type: 'spring', bounce: 0.5 }}
                        className="w-20 h-20 rounded-3xl flex items-center justify-center mx-auto mb-6 shadow-xl text-white"
                        style={{
                          background: `linear-gradient(135deg, ${primary}, ${secondary})`,
                        }}
                      >
                        <SparklesIcon className="w-10 h-10" />
                      </motion.div>

                      <h3 className="text-2xl sm:text-3xl font-black text-zinc-900 dark:text-white mb-2.5 tracking-tight">
                        Message Sent!
                      </h3>
                      <p className="text-sm sm:text-base text-zinc-500 dark:text-zinc-400 font-medium max-w-sm mx-auto leading-relaxed">
                        Thank you for reaching out. One of our nursery specialists will get back to you shortly.
                      </p>

                      <button
                        type="button"
                        onClick={() => setStatus('idle')}
                        className="mt-7 inline-flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-zinc-700 dark:text-zinc-200 bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 rounded-2xl px-6 py-3.5 transition-colors cursor-pointer"
                      >
                        <HeartIcon className="w-4 h-4" style={{ color: primary }} />
                        <span>Send Another Message</span>
                      </button>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>
          </div>
        </motion.div>
      </div>
    </section>
  );
}