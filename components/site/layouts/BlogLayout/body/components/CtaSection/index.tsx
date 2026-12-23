"use client";

import React, { useState } from "react";
import { EditableElement } from "@/components/site/EditableElement";
import { useStoreContext } from "@/contexts/StoreContext";
import { useEnquiry } from "@/components/blog/useEnquiry";
import { sectionText } from "../sectionText";

interface ContactSectionProps {
  themeSettings?: Record<string, any> | null;
  title?: string;
  subtitle?: string;
  buttonText?: string;
}

const TOPICS = ["General question", "Request a quote", "Work with us"];
const EMPTY = { name: "", email: "", phone: "", message: "" };
const fieldClass =
  "w-full rounded-lg bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 px-3 py-2.5 text-sm text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:border-slate-300 dark:focus:border-slate-700";

const ContactSection = ({ themeSettings, title, subtitle, buttonText }: ContactSectionProps) => {
  const { storeFormData } = useStoreContext();
  const primaryColor = themeSettings?.primaryColor || storeFormData?.themeSettings?.primaryColor || "#f97316";
  const { status, error, send, reset } = useEnquiry(storeFormData?.id);
  const [topic, setTopic] = useState(TOPICS[0]);
  const [form, setForm] = useState(EMPTY);

  const heading = sectionText(title, "Talk to us");
  const intro = sectionText(subtitle, "Have a question about something you read, or want to work with us? Send a message and we will reply by email.");
  const button = sectionText(buttonText === "Claim Offer" ? "" : buttonText, "Send message");

  const change = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (await send({ ...form, about: topic })) setForm(EMPTY);
  };

  return (
    <section className="w-full bg-white dark:bg-slate-950 py-24 px-4 sm:px-6 lg:px-8 border-b border-slate-200 dark:border-slate-900 font-sans">
      <div className="max-w-7xl mx-auto border border-slate-200 dark:border-slate-900 rounded-lg p-8 lg:p-12 grid grid-cols-1 lg:grid-cols-2 gap-12">
        <div className="max-w-xl">
          <EditableElement targetId="home.cta.title" componentKey="CtaSection" elementKey="title" label="Contact Title" defaultValue={heading}>
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white mb-4">{heading}</h2>
          </EditableElement>
          <EditableElement targetId="home.cta.description" componentKey="CtaSection" elementKey="description" label="Contact Text" type="textarea" defaultValue={intro}>
            <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">{intro}</p>
          </EditableElement>
        </div>

        {status === "sent" ? (
          <div role="status" className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 p-8 text-center self-center">
            <h3 className="text-lg font-bold text-slate-900 dark:text-white mb-2">Message sent</h3>
            <p className="text-sm text-slate-600 dark:text-slate-400">Thank you. We have your message and will reply by email.</p>
            <button type="button" onClick={reset} className="mt-4 text-sm font-semibold underline text-slate-700 dark:text-slate-300">
              Send another
            </button>
          </div>
        ) : (
          <form onSubmit={submit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <input name="name" required maxLength={150} autoComplete="name" aria-label="Your name" placeholder="Your name" value={form.name} onChange={change} className={fieldClass} />
              <input name="email" type="email" required maxLength={254} autoComplete="email" aria-label="Email address" placeholder="Email address" value={form.email} onChange={change} className={fieldClass} />
            </div>
            <input name="phone" type="tel" maxLength={40} autoComplete="tel" aria-label="Phone number (optional)" placeholder="Phone number (optional)" value={form.phone} onChange={change} className={fieldClass} />
            <fieldset>
              <legend className="text-xs text-slate-500 dark:text-slate-400 mb-2">What is it about?</legend>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {TOPICS.map((t) => (
                  <button
                    key={t}
                    type="button"
                    aria-pressed={topic === t}
                    onClick={() => setTopic(t)}
                    className="py-2 px-3 rounded-lg border border-slate-200 dark:border-slate-800 text-sm text-slate-700 dark:text-slate-300"
                    style={topic === t ? { borderColor: primaryColor, boxShadow: `inset 0 0 0 1px ${primaryColor}` } : undefined}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </fieldset>
            <textarea name="message" required maxLength={10000} rows={4} aria-label="Your message" placeholder="Your message" value={form.message} onChange={change} className={`${fieldClass} resize-y`} />
            {status === "error" && <p role="alert" className="text-sm text-rose-700 dark:text-rose-400">{error}</p>}
            <button
              type="submit"
              disabled={status === "sending"}
              className="w-full py-3 rounded-lg text-sm font-semibold text-white hover:brightness-110 disabled:opacity-60"
              style={{ backgroundColor: primaryColor }}
            >
              {status === "sending" ? (
                "Sending..."
              ) : (
                <EditableElement targetId="home.cta.buttonText" componentKey="CtaSection" elementKey="buttonText" label="Button Text" defaultValue={button} inline>
                  <span>{button}</span>
                </EditableElement>
              )}
            </button>
          </form>
        )}
      </div>
    </section>
  );
};

export default ContactSection;
