"use client";

import React, { useState, useEffect } from "react";
import { DocumentDuplicateIcon, PlusIcon, TrashIcon, SparklesIcon } from "@heroicons/react/24/outline";
import toast from "react-hot-toast";

export default function BusinessEmailTemplatesTab({ companyId }: { companyId: string }) {
  const [templates, setTemplates] = useState<any[]>([]);
  const [starters, setStarters] = useState<any[]>([]);
  const [vars, setVars] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);

  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [category, setCategory] = useState("TRANSACTIONAL");
  const [subjectTemplate, setSubjectTemplate] = useState("");
  const [htmlTemplate, setHtmlTemplate] = useState("");

  const load = async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/email/templates?companyId=${encodeURIComponent(companyId)}`);
      const json = await res.json();
      if (json.success && json.data) {
        setTemplates(json.data.templates || []);
        setStarters(json.data.starters || []);
        setVars(json.data.supportedVariables || []);
      }
    } catch {
      toast.error("Failed to load templates");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [companyId]);

  const applyStarter = (s: any) => {
    setName(s.name);
    setSlug(s.slug);
    setCategory(s.category);
    setSubjectTemplate(s.subjectTemplate);
    setHtmlTemplate(s.htmlTemplate);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch("/api/admin/email/templates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, slug, category, subjectTemplate, htmlTemplate }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.message);
      toast.success("Template saved!");
      setName("");
      setSlug("");
      setSubjectTemplate("");
      setHtmlTemplate("");
      await load();
    } catch (err: any) {
      toast.error(err.message || "Failed to save template");
    }
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm("Delete this template?")) return;
    const res = await fetch(`/api/admin/email/templates/${id}`, { method: "DELETE" });
    if (res.ok) {
      toast.success("Template deleted");
      await load();
    }
  };

  return (
    <div className="space-y-6">
      <div className="p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-2">
            <DocumentDuplicateIcon className="w-5 h-5 text-orange-500" />
            <h3 className="font-bold text-base">Tenant Email Template Studio</h3>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {starters.map((s) => (
              <button
                key={s.slug}
                type="button"
                onClick={() => applyStarter(s)}
                className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1 rounded-lg bg-orange-50 dark:bg-orange-950/30 text-orange-600 dark:text-orange-400"
              >
                <SparklesIcon className="w-3 h-3" />
                {s.name}
              </button>
            ))}
          </div>
        </div>

        <form onSubmit={handleSave} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              type="text"
              required
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (!slug) setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9]+/g, "-"));
              }}
              placeholder="Template Name"
              className="px-3.5 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            />
            <input
              type="text"
              required
              value={slug}
              onChange={(e) => setSlug(e.target.value)}
              placeholder="template-slug"
              className="px-3.5 py-2 text-xs font-mono rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            />
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            >
              {["TRANSACTIONAL", "INVOICE", "BOOKING", "CRM", "SUPPORT", "SALES", "MARKETING"].map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>

          <input
            type="text"
            required
            value={subjectTemplate}
            onChange={(e) => setSubjectTemplate(e.target.value)}
            placeholder="Subject: Invoice #{{invoiceNumber}} from {{businessName}}"
            className="w-full px-3.5 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
          />

          <div className="flex flex-wrap gap-1.5">
            {vars.map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => setHtmlTemplate((prev) => `${prev}{{${v}}}`)}
                className="text-[10px] font-mono px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 hover:bg-orange-100 dark:hover:bg-orange-950/40"
              >
                {`{{${v}}}`}
              </button>
            ))}
          </div>

          <textarea
            rows={5}
            required
            value={htmlTemplate}
            onChange={(e) => setHtmlTemplate(e.target.value)}
            placeholder="<p>Hello {{customerName}},</p><p>Your order #{{orderNumber}} is confirmed.</p>"
            className="w-full px-3.5 py-2 text-xs font-mono rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
          />

          <button
            type="submit"
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-xl bg-orange-600 text-white"
          >
            <PlusIcon className="w-4 h-4" />
            Save Reusable Template
          </button>
        </form>
      </div>

      {/* Saved Templates */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {loading ? (
          <p className="text-xs text-slate-400">Loading templates...</p>
        ) : templates.length === 0 ? (
          <p className="text-xs text-slate-400">No custom templates created yet. Pick a starter preset above.</p>
        ) : (
          templates.map((t) => (
            <div key={t.id} className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
              <div className="flex items-center justify-between">
                <div>
                  <span className="font-bold text-sm">{t.name}</span>
                  <span className="ml-2 text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800">
                    {t.category}
                  </span>
                </div>
                <button type="button" onClick={() => handleDelete(t.id)} className="text-rose-500 p-1">
                  <TrashIcon className="w-4 h-4" />
                </button>
              </div>
              <div className="text-xs font-mono text-slate-500 truncate">{t.subjectTemplate}</div>
              <div className="flex flex-wrap gap-1">
                {(t.variables || []).map((v: string) => (
                  <span key={v} className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-orange-50 dark:bg-orange-950/30 text-orange-600">
                    {`{{${v}}}`}
                  </span>
                ))}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
