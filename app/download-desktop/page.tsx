import React from "react";
import Link from "next/link";

export const metadata = {
  title: "Download SalesmanPro Desktop (v2.7.3) — Local-First Windows Runtime",
  description:
    "Download the standalone, offline-first SalesmanPro Windows Desktop application with encrypted SQLCipher storage, thermal ESC/POS printing, and automatic cloud sync.",
};

export default function DownloadDesktopPage() {
  return (
    <div className="min-h-screen bg-[#090d16] text-slate-100 flex items-center justify-center p-6">
      <div className="max-w-2xl w-full bg-[#0f172a] border border-slate-800 rounded-3xl p-8 md:p-10 shadow-2xl">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-400 text-xs font-bold uppercase tracking-wider mb-5">
          v2.7.3 • Self-Contained Windows x64
        </div>

        <h1 className="text-3xl md:text-4xl font-black tracking-tight text-white mb-3">
          SalesmanPro <span className="text-amber-400">Desktop</span>
        </h1>
        <p className="text-slate-400 text-sm md:text-base leading-relaxed mb-8">
          Run POS, inventory, orders, customers, expenses, bookings, school fees, clinic visits, and thermal receipt printing completely offline. Changes commit to an AES-256 encrypted local database and synchronize automatically when internet returns.
        </p>

        <div className="flex flex-col sm:flex-row gap-3 mb-8">
          <a
            href="https://github.com/brendenozie/SalesmanProDesktop/releases/download/v2.7.3/SalesmanProDesktop-win-x64-OfflineUSB.zip"
            download="SalesmanProDesktop-2.7.3-win-x64-OfflineUSB.zip"
            className="flex-1 text-center px-6 py-3.5 rounded-2xl bg-amber-500 hover:bg-amber-400 text-black font-extrabold text-sm transition-all shadow-lg shadow-amber-500/20"
          >
            Download Windows x64 Package (v2.7.3 • ~91 MB)
          </a>
          <Link
            href="/dashboards"
            className="px-6 py-3.5 rounded-2xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 font-bold text-sm text-center transition-all"
          >
            Back to Dashboard
          </Link>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs text-slate-300 mb-8">
          <div className="p-4 rounded-2xl bg-slate-900/80 border border-slate-800">
            <div className="font-bold text-white mb-1">Zero Runtime Prerequisites</div>
            Includes self-contained .NET 8 Desktop Runtime, SQLCipher AES-256 encryption, and packaged offline UI.
          </div>
          <div className="p-4 rounded-2xl bg-slate-900/80 border border-slate-800">
            <div className="font-bold text-white mb-1">Hardware & Backups Built-In</div>
            Native USB/Serial/LAN ESC/POS thermal printers, cash drawer kick, ZKTeco/Hikvision LAN scan, and encrypted `.spbak` backups.
          </div>
        </div>

        <div className="border-t border-slate-800 pt-6 text-xs text-slate-400 space-y-1.5">
          <div className="font-bold text-slate-200 mb-2">Quick Setup (3 Steps):</div>
          <div>1. Download and extract <code className="text-amber-300">SalesmanProDesktop-2.7.3-win-x64-OfflineUSB.zip</code> to any folder (e.g. <code className="text-slate-300">C:\SalesmanProDesktop</code>).</div>
          <div>2. Run <code className="text-amber-300">SalesmanProDesktop.exe</code> and sign in once while online to bootstrap your 90-day catalog, customers, and offline grant.</div>
          <div>3. Disconnect internet anytime — continue selling, printing receipts, and managing operations seamlessly.</div>
        </div>
      </div>
    </div>
  );
}
