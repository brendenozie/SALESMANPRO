'use client';

import React from 'react';
import { EditableElement } from '@/contexts/EditableContentContext';
import { BookLink, EnquiryForm } from '@/components/site/healthcare/clinic';

export default function CTASection({ title, subtitle }: { title?: string; subtitle?: string }) {
  return (
    <section id="enquire" className="bg-slate-900 py-16 text-white dark:bg-slate-900 sm:py-24">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 sm:px-6 lg:grid-cols-2 lg:items-start lg:gap-16 lg:px-8">
        <div>
          <EditableElement targetId="healthcare.home.ctaSection.CtaSection.main.badgeText" componentKey="CtaSection" elementKey="badgeText" label="Badge Text" defaultValue="Ask the clinic" inline>
            {(val) => (val ? <span className="mb-3 inline-block text-sm font-bold text-slate-300">{val}</span> : null)}
          </EditableElement>
          <EditableElement targetId="healthcare.home.ctaSection.CtaSection.main.title" componentKey="CtaSection" elementKey="title" label="Section Title" defaultValue={title || 'Have a question before you book?'}>
            {(val) => <h2 className="text-3xl font-black tracking-tight sm:text-4xl">{val}</h2>}
          </EditableElement>
          <EditableElement targetId="healthcare.home.ctaSection.CtaSection.main.subtitle" componentKey="CtaSection" elementKey="subtitle" label="Section Subtitle" type="textarea" defaultValue={subtitle || 'Send us a message and our front desk will get back to you. If you already know what you need, book a time now.'}>
            {(val) => <p className="mt-4 max-w-lg leading-relaxed text-slate-300">{val}</p>}
          </EditableElement>
          <BookLink className="mt-8" />
        </div>
        <EnquiryForm
          submitLabel={
            <EditableElement targetId="healthcare.home.ctaSection.CtaSection.main.submitButton" componentKey="CtaSection" elementKey="submitButton" label="Submit Button Text" defaultValue="Send message" inline>
              {(val) => <span>{val || 'Send message'}</span>}
            </EditableElement>
          }
        />
      </div>
    </section>
  );
}
