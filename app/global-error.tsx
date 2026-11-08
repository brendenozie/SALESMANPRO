"use client";

import React from "react";

export default function GlobalRootError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="en">
      <body style={{ margin: 0, padding: 24, background: "#090d16", color: "#f8fafc", fontFamily: "-apple-system, BlinkMacSystemFont, Segoe UI, Roboto, sans-serif", display: "flex", alignItems: "center", justifyContent: "center", minHeight: "100vh" }}>
        <div style={{ maxWidth: 460, width: "100%", background: "#0f172a", border: "1px solid #1e293b", borderRadius: 24, padding: "36px 28px", textAlign: "center", boxShadow: "0 25px 50px -12px rgba(0,0,0,0.5)" }}>
          <div style={{ width: 64, height: 64, borderRadius: 18, background: "rgba(245,158,11,0.12)", border: "1px solid rgba(245,158,11,0.25)", display: "flex", alignItems: "center", justifyContent: "center", margin: "0 auto 20px" }}>
            <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="#f59e0b" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z" />
            </svg>
          </div>

          <h1 style={{ fontSize: 22, fontWeight: 800, margin: "0 0 8px", color: "#ffffff" }}>
            Application Offline
          </h1>
          <p style={{ color: "#94a3b8", fontSize: 14, lineHeight: "1.5", margin: "0 0 24px" }}>
            The application shell could not connect to the remote host. You can retry the page or navigate to the local offline workspace.
          </p>

          <button
            onClick={() => reset()}
            style={{ display: "block", width: "100%", padding: "14px 24px", background: "#f59e0b", color: "#000", fontWeight: 700, borderRadius: 14, border: "none", cursor: "pointer", fontSize: 14, marginBottom: 12 }}
          >
            Retry Connection
          </button>

          <a
            href="/offline"
            style={{ display: "block", width: "100%", padding: "14px 24px", background: "#1e293b", color: "#f8fafc", fontWeight: 700, borderRadius: 14, border: "1px solid #334155", textDecoration: "none", boxSizing: "border-box", fontSize: 14 }}
          >
            Open Offline Terminal
          </a>
        </div>
      </body>
    </html>
  );
}

