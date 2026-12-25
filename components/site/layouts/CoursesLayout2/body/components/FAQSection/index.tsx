"use client";

import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  ChevronDownIcon, 
  PlusIcon, 
  MinusIcon, 
  LifebuoyIcon, 
  ArrowRightIcon,
  QuestionMarkCircleIcon 
} from '@heroicons/react/24/outline';
import { useStoreContext } from '@/contexts/StoreContext';
import { EditableElement } from '@/components/site/EditableElement';

const FAQItem = ({ faq, primaryColor, activeId, setActiveId, index }: any) => {
  const isOpen = activeId === faq.id;

  return (
    <motion.div
      layout
      className={`relative border-b border-gray-100 transition-all duration-300 ${
        isOpen ? 'bg-gray-50/50 dark:bg-slate-900/50' : 'bg-white dark:bg-slate-950 hover:bg-gray-50 dark:hover:bg-slate-800'
      }`}
    >
      <button
        type="button"
        onClick={() => setActiveId(isOpen ? null : faq.id)}
        className="w-full py-10 px-6 text-left flex items-start justify-between group"
      >
        <div className="flex gap-6 items-start">
          <span className="text-[10px] font-black text-gray-300 dark:text-slate-400 mt-1.5 tracking-tighter">
            {String(index + 1).padStart(2, '0')}
          </span>
          <EditableElement targetId={`courses2.home.faqs.faq${index}.question`} fieldType="text" label={`FAQ Question ${index + 1}`}>
            <span className={`text-xl font-bold tracking-tight transition-colors duration-300 ${
              isOpen ? 'text-gray-900 dark:text-white' : 'text-gray-600 dark:text-slate-300 group-hover:text-gray-900 dark:group-hover:text-white'
            }`}>
              {faq.question}
            </span>
          </EditableElement>
        </div>
        
        <div className="flex-shrink-0 ml-4">
          {isOpen ? (
            <MinusIcon className="w-5 h-5 text-gray-900 dark:text-white" />
          ) : (
            <PlusIcon className="w-5 h-5 text-gray-300 dark:text-slate-400 group-hover:text-gray-900 dark:group-hover:text-white" />
          )}
        </div>
      </button>

      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.3, ease: "circOut" }}
          >
            <div className="pl-16 pr-12 pb-10">
              <EditableElement targetId={`courses2.home.faqs.faq${index}.answer`} fieldType="textarea" label={`FAQ Answer ${index + 1}`}>
                <p className="text-gray-500 dark:text-slate-300 leading-relaxed text-base max-w-2xl border-l-2 pl-8" style={{ borderColor: primaryColor }}>
                  {faq.answer}
                </p>
              </EditableElement>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
};

export default function ProfessionalFAQ({ storeFormData: propStoreFormData }: { storeFormData?: any }) {
  const contextStore = useStoreContext();
  const storeFormData = propStoreFormData || contextStore?.storeFormData;

  const [activeId, setActiveId] = useState<string | null>(null);
  const primaryColor = storeFormData?.themeSettings?.primaryColor || '#1e40af';

  const faqs = storeFormData?.faqs?.length > 0 ? storeFormData.faqs : [
    { id: "1", question: "Institutional Enrollment Protocols", answer: "Our admission process is streamlined through a secure digital portal. Candidates are vetted based on prerequisite alignment and professional background." },
    { id: "2", question: "Prerequisite Technical Requirements", answer: "Standard tracks require a foundational baseline in relevant disciplines. Advanced fellowships may require prior certification or a portfolio review." },
    { id: "3", question: "Fiscal Payment Frameworks", answer: "We support corporate billing, institutional grants, and all major global credit facilities through encrypted gateways." },
    { id: "4", question: "Career Advancement Trajectory", answer: "Programs include strategic career counseling, industry networking, and direct access to our institutional partner ecosystem." }
  ];

  return (
    <section className="py-32 bg-white dark:bg-slate-950 relative">
      <div className="container mx-auto px-6 lg:px-8">
        <div className="grid lg:grid-cols-12 gap-16 items-start">
          
          {/* Left Column: The Help Desk Monolith */}
          <div className="lg:col-span-5 lg:sticky lg:top-32">
            <motion.div 
              initial={{ opacity: 0, x: -20 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ once: true }}
            >
              <div className="flex items-center gap-3 mb-8">
                <QuestionMarkCircleIcon className="w-5 h-5 text-gray-400 dark:text-slate-400" />
                <EditableElement targetId="courses2.home.faqs.badge" fieldType="text" label="FAQ Badge">
                  <span className="text-[11px] font-black uppercase tracking-[0.4em] text-gray-400 dark:text-slate-400">Institutional Knowledge</span>
                </EditableElement>
              </div>
              
              <EditableElement targetId="courses2.home.faqs.title" fieldType="text" label="FAQ Title">
                <h2 className="text-5xl lg:text-7xl font-bold text-gray-900 dark:text-white tracking-tighter leading-none mb-10">
                  Strategic <br />
                  <span className="text-gray-300 dark:text-slate-400 font-light italic">clarity.</span>
                </h2>
              </EditableElement>

              <EditableElement targetId="courses2.home.faqs.description" fieldType="textarea" label="FAQ Description">
                <p className="text-gray-500 dark:text-slate-300 text-lg leading-relaxed max-w-sm mb-12 font-medium">
                  Our support protocols ensure a seamless transition into the academic environment. Access our full library of documentation for deep technical inquiries.
                </p>
              </EditableElement>
              
              <div className="bg-gray-900 p-10 shadow-2xl relative overflow-hidden group">
                {/* Technical grid overlay */}
                <div className="absolute inset-0 opacity-[0.05] pointer-events-none" 
                     style={{ backgroundImage: 'radial-gradient(#fff 0.5px, transparent 0.5px)', backgroundSize: '20px 20px' }} />
                
                <p className="text-[10px] font-black uppercase tracking-[0.3em] text-gray-500 dark:text-slate-300 mb-2">Direct Inquiry</p>
                <EditableElement targetId="courses2.home.faqs.supportOffice" fieldType="text" label="Support Box Title">
                  <p className="text-xl font-bold text-white mb-8">Liaison Support Office</p>
                </EditableElement>
                
                <button type="button" className="flex items-center gap-4 text-[10px] font-black uppercase tracking-[0.2em] text-white group">
                  <span className="border-b border-white/20 pb-1 group-hover:border-white transition-all">Submit Support Ticket</span>
                  <div className="w-10 h-10 border border-white/10 flex items-center justify-center transition-all group-hover:bg-white group-hover:text-gray-900 dark:group-hover:text-white">
                    <ArrowRightIcon className="w-4 h-4" />
                  </div>
                </button>
              </div>
            </motion.div>
          </div>

          {/* Right Column: The Ledger Accordion */}
          <div className="lg:col-span-7 border-t border-gray-100 dark:border-slate-800">
            <motion.div
              initial="hidden"
              whileInView="visible"
              viewport={{ once: true }}
              variants={{
                visible: { transition: { staggerChildren: 0.1 } }
              }}
            >
              {faqs.map((faq: any, idx: number) => (
                <FAQItem 
                  key={faq.id || idx} 
                  index={idx}
                  faq={faq} 
                  primaryColor={primaryColor} 
                  activeId={activeId}
                  setActiveId={setActiveId}
                />
              ))}
            </motion.div>
            
            <div className="mt-12 flex items-center gap-4 text-gray-400 dark:text-slate-400">
              <div className="h-[1px] flex-grow bg-gray-100 dark:bg-slate-800" />
              <span className="text-[9px] font-black uppercase tracking-widest">End of Record</span>
              <div className="h-[1px] flex-grow bg-gray-100 dark:bg-slate-800" />
            </div>
          </div>

        </div>
      </div>
    </section>
  );
}