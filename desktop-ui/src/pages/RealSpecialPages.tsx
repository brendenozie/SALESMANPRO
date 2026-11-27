import React, { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useRuntime } from "../context/RuntimeContext";
import { localFetch, ProductItem } from "../lib/localApi";
import {
  QuestionMarkCircleIcon,
  PhotoIcon,
  FilmIcon,
  ChatBubbleBottomCenterTextIcon,
  IdentificationIcon,
  PrinterIcon,
  ArrowLeftIcon,
} from "@heroicons/react/24/outline";

export function PropertiesFaqsDesktopPage() {
  const { session } = useRuntime();
  const [faqs, setFaqs] = useState<any[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    const cid = session?.company?.id || "";
    fetch(`/api/admin/faqs?companyId=${encodeURIComponent(cid)}`)
      .then((r) => (r.ok ? r.json() : { data: [] }))
      .then((d) => setFaqs(Array.isArray(d?.data) ? d.data : Array.isArray(d?.faqs) ? d.faqs : []))
      .catch(() => setFaqs([]))
      .finally(() => setLoaded(true));
  }, [session?.company?.id]);

  return (
    <div className="p-6 md:p-8 space-y-6 bg-slate-50 dark:bg-slate-950 min-h-screen text-slate-900 dark:text-slate-100">
      <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
        <h1 className="text-2xl md:text-3xl font-black flex items-center gap-3">
          <QuestionMarkCircleIcon className="w-8 h-8 text-indigo-600" />
          Property FAQs & Tenant Guidelines
        </h1>
        <p className="text-slate-500 text-sm mt-1">
          Configure frequently asked questions regarding leases, security deposits, viewing appointments, and building policies.
        </p>
      </div>
      {!loaded ? (
        <div className="text-sm text-slate-400">Loading FAQs...</div>
      ) : faqs.length > 0 ? (
        <div className="space-y-4 max-w-4xl">
          {faqs.map((f, idx) => (
            <div key={f.id || idx} className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <h3 className="font-bold text-base">{f.question || f.title || "FAQ"}</h3>
              <p className="text-sm text-slate-600 dark:text-slate-400 mt-2">{f.answer || f.description || ""}</p>
            </div>
          ))}
        </div>
      ) : (
        <div className="p-8 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-sm text-slate-500">
          No property FAQs cached offline yet. Sync while online to populate FAQ records.
        </div>
      )}
    </div>
  );
}

export function PropertiesMediaDesktopPage() {
  const [products, setProducts] = useState<ProductItem[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    localFetch<{ products: ProductItem[] }>("/api/local/pos/products")
      .then((d) => setProducts(d.products || []))
      .catch(() => setProducts([]))
      .finally(() => setLoaded(true));
  }, []);

  return (
    <div className="p-6 md:p-8 space-y-6 bg-slate-50 dark:bg-slate-950 min-h-screen text-slate-900 dark:text-slate-100">
      <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm flex flex-wrap justify-between items-center gap-4">
        <div>
          <h1 className="text-2xl md:text-3xl font-black flex items-center gap-3">
            <PhotoIcon className="w-8 h-8 text-emerald-500" /> Property Media & Virtual Tours
          </h1>
          <p className="text-slate-500 text-sm mt-1">Manage photo galleries and media assets linked to property listings.</p>
        </div>
        <div className="flex gap-4 text-xs font-bold">
          <span className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center gap-1.5">
            <PhotoIcon className="w-4 h-4" /> {products.length} Cached Listings
          </span>
          <span className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center gap-1.5">
            <FilmIcon className="w-4 h-4" /> Local Media Index
          </span>
        </div>
      </div>
      {!loaded ? (
        <div className="text-sm text-slate-400">Loading media catalog...</div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {products.map((p) => (
            <div key={p.id} className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <div className="font-bold text-sm">{p.name}</div>
              <div className="text-xs text-slate-500 mt-1">{p.categoryName || "Property"}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function PropertiesTestimonialsDesktopPage() {
  const { session } = useRuntime();
  const [reviews, setReviews] = useState<any[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    const cid = session?.company?.id || "";
    fetch(`/api/admin/testimonials?companyId=${encodeURIComponent(cid)}`)
      .then((r) => (r.ok ? r.json() : { data: [] }))
      .then((d) => setReviews(Array.isArray(d?.data) ? d.data : []))
      .catch(() => setReviews([]))
      .finally(() => setLoaded(true));
  }, [session?.company?.id]);

  return (
    <div className="p-6 md:p-8 space-y-6 bg-slate-50 dark:bg-slate-950 min-h-screen text-slate-900 dark:text-slate-100">
      <div className="bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
        <h1 className="text-2xl md:text-3xl font-black flex items-center gap-3">
          <ChatBubbleBottomCenterTextIcon className="w-8 h-8 text-amber-500" />
          Client Testimonials & Reviews
        </h1>
        <p className="text-slate-500 text-sm mt-1">
          Manage verified client reviews, tenant endorsements, and buyer testimonials showcased on your property storefront.
        </p>
      </div>
      {!loaded ? (
        <div className="text-sm text-slate-400">Loading testimonials...</div>
      ) : reviews.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {reviews.map((t, idx) => (
            <div key={t.id || idx} className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <div className="font-bold">{t.author || t.name || "Client"}</div>
              <p className="text-sm text-slate-500 mt-2">{t.content || t.quote || ""}</p>
            </div>
          ))}
        </div>
      ) : (
        <div className="p-8 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-sm text-slate-500">
          No property testimonials cached locally yet.
        </div>
      )}
    </div>
  );
}

export function StudentIdCardDesktopPage() {
  const { slug, studentId } = useParams();
  const { session } = useRuntime();
  const [student, setStudent] = useState<any>(null);

  useEffect(() => {
    localFetch<{ customers: any[] }>("/api/local/customers")
      .then((d) => {
        const match = (d.customers || []).find((c) => c.id === studentId || c.customerNumber === studentId);
        setStudent(match || { id: studentId, name: "Student Learner", customerNumber: studentId });
      })
      .catch(() => setStudent({ id: studentId, name: "Student Learner", customerNumber: studentId }));
  }, [studentId]);

  return (
    <div className="p-6 md:p-10 bg-slate-950 min-h-screen text-white flex flex-col items-center justify-center space-y-6">
      <div className="w-full max-w-md flex justify-between items-center print:hidden">
        <Link to={`/admin/${slug || "store"}/students`} className="inline-flex items-center gap-2 text-xs font-bold text-slate-300 hover:text-white">
          <ArrowLeftIcon className="w-4 h-4" /> Back to Students
        </Link>
        <button onClick={() => window.print()} className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-amber-500 text-black text-xs font-bold">
          <PrinterIcon className="w-4 h-4" /> Print ID Card
        </button>
      </div>
      <div className="w-full max-w-md rounded-3xl bg-gradient-to-br from-slate-900 to-slate-800 border border-amber-500/30 p-6 shadow-2xl space-y-4">
        <div className="flex items-center justify-between border-b border-slate-700 pb-3">
          <div>
            <div className="text-[10px] uppercase tracking-widest text-amber-400 font-bold">Official Student ID</div>
            <div className="text-lg font-black">{session?.company?.name || "SalesmanPro Academy"}</div>
          </div>
          <IdentificationIcon className="w-8 h-8 text-amber-400" />
        </div>
        <div className="space-y-1">
          <div className="text-xl font-bold">{student?.name || "Loading..."}</div>
          <div className="text-xs text-slate-400">Admission / ID: {student?.customerNumber || studentId}</div>
          {student?.phone ? <div className="text-xs text-slate-400">Contact: {student.phone}</div> : null}
        </div>
      </div>
    </div>
  );
}
