"use client";

import React, { useRef, useState } from "react";

interface Message { id: string; text: string; at: string; from: "ME" | "BUSINESS"; request?: boolean }
interface Props {
  slug: string;
  kind: "inquiry" | "offerContract";
  id: string;
  messages: Message[];
  /** An application takes files until it is decided. */
  documents?: { id: string; name: string; at: string }[];
  open: boolean;
  onChanged: () => void;
}

const BUTTON = "px-4 py-2 rounded-xl text-xs font-bold disabled:opacity-50";

/** What the customer and the business wrote to each other about an inquiry or application. */
export default function PropertyConversation({ slug, kind, id, messages, documents, open, onChanged }: Props) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState("");
  const [note, setNote] = useState("");
  const file = useRef<HTMLInputElement>(null);
  const site = `/api/site/${encodeURIComponent(slug)}/me`;

  const post = async (url: string, body: unknown) => {
    const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const json = await res.json().catch(() => null);
    if (!res.ok || !json?.success) throw new Error(json?.message || "It could not be sent. Please try again");
    return json.data;
  };
  const run = async (label: string, work: () => Promise<string>) => {
    setBusy(label);
    setNote("");
    try {
      setNote(await work());
      onChanged();
    } catch (error: any) {
      setNote(error.message);
    } finally {
      setBusy("");
    }
  };

  const send = (e: React.FormEvent) => {
    e.preventDefault();
    void run("message", async () => {
      await post(`${site}/tenancy-actions`, { action: "SEND_MESSAGE", kind, id, text });
      setText("");
      return "Sent";
    });
  };
  const upload = (chosen: File) => run("file", async () => {
    const url = `${site}/applications/${id}/documents`;
    const start = await post(url, { name: chosen.name, type: chosen.type, size: chosen.size });
    const put = await fetch(start.uploadUrl, { method: "PUT", body: chosen, headers: { "Content-Type": start.contentType } });
    if (!put.ok) throw new Error("The file could not be uploaded. Please try again");
    await post(url, { mediaId: start.mediaId });
    return `${chosen.name} was received`;
  });

  return (
    <div className="mt-4 space-y-3 border-t border-slate-100 dark:border-slate-800 pt-4">
      {messages.map((m) => (
        <div key={m.id} className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm ${m.from === "ME" ? "ml-auto bg-indigo-600 text-white" : m.request ? "bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 text-slate-900 dark:text-slate-100" : "bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100"}`}>
          {m.request && <p className="text-[11px] font-bold uppercase tracking-wide text-amber-700 dark:text-amber-300">Needed from you</p>}
          <p className="whitespace-pre-wrap break-words">{m.text}</p>
          <p className={`mt-1 text-[11px] ${m.from === "ME" ? "text-indigo-100" : "text-slate-500 dark:text-slate-400"}`}>{new Date(m.at).toLocaleString()}</p>
        </div>
      ))}
      {Boolean(documents?.length) && <p className="text-xs text-slate-500 dark:text-slate-400">Documents sent: {documents!.map((d) => d.name).join(", ")}</p>}
      {open && (
        <form onSubmit={send} className="flex flex-col sm:flex-row gap-2">
          <input value={text} onChange={(e) => setText(e.target.value)} aria-label="Write a message" placeholder="Write a message" className="flex-1 min-w-0 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white" />
          <button disabled={Boolean(busy) || !text.trim()} className={`${BUTTON} bg-indigo-600 hover:bg-indigo-700 text-white`}>{busy === "message" ? "Sending..." : "Send"}</button>
          {documents && (
            <>
              <input ref={file} type="file" accept="application/pdf,image/jpeg,image/png,image/webp" className="hidden" aria-label="Choose a document" onChange={(e) => { const chosen = e.target.files?.[0]; e.target.value = ""; if (chosen) void upload(chosen); }} />
              <button type="button" disabled={Boolean(busy)} onClick={() => file.current?.click()} className={`${BUTTON} border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200`}>{busy === "file" ? "Uploading..." : "Send Document"}</button>
            </>
          )}
        </form>
      )}
      {note && <p role="status" className="text-xs font-semibold text-slate-600 dark:text-slate-300">{note}</p>}
    </div>
  );
}
