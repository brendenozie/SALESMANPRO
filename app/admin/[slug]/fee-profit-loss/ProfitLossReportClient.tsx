"use client";

import React, { useState, useEffect } from "react";
import toast, { Toaster } from "react-hot-toast";
import { 
  ArrowTrendingUpIcon, 
  ArrowTrendingDownIcon,
  ScaleIcon,
  DocumentArrowDownIcon,
  CalendarIcon,
  CircleStackIcon,
  BriefcaseIcon,
  PresentationChartLineIcon
} from "@heroicons/react/24/outline";
import { TrendChart } from "./TrendChart";

interface Props {
  companyId: string;
  currency?: string;
  initialData: any;
}

const ProfitLossReportClient = ({ companyId, currency = "KES", initialData }: Props) => {
  const [data, setData] = useState<any>(initialData || {});
  const [loading, setLoading] = useState(
    !(initialData && (initialData.netSurplus !== undefined || initialData.data?.netSurplus !== undefined))
  );
  const [trend, setTrend] = useState<any[]>([]);
  const [selectedYear, setSelectedYear] = useState<string>("2026");

  const loadReport = async (year: string) => {
    try {
      const start = new Date(parseInt(year), 0, 1).toISOString();
      const end = new Date(parseInt(year), 11, 31, 23, 59, 59).toISOString();
      const res = await fetch(
        `/api/admin/reports/profit-loss?companyId=${encodeURIComponent(companyId)}&start=${encodeURIComponent(start)}&end=${encodeURIComponent(end)}`
      );
      const result = await res.json();
      if (result?.data) {
        setData(result.data);
      }
    } catch (err) {
      console.error("Report load failed", err);
      toast.error("Failed to load P&L for selected fiscal year");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const fetchTrend = async () => {
      try {
        const res = await fetch("/api/admin/reports/profit-loss/trend?companyId=" + encodeURIComponent(companyId));
        const result = await res.json();
        setTrend(result?.data || result || []);
      } catch (err) {
        console.error("Trend load failed", err);
      }
    };
    fetchTrend();
  }, [companyId]);

  const handleYearChange = (year: string) => {
    setSelectedYear(year);
    loadReport(year);
    toast.success(`Fiscal period set to FY ${year}`);
  };

  const handleExportForBoard = () => {
    try {
      const lines = [
        `"EXECUTIVE BOARD P&L REPORT - FY ${selectedYear}"`,
        `"Generated","${new Date().toLocaleString()}"`,
        `"Currency","${currency}"`,
        "",
        `"FINANCIAL SUMMARY"`,
        `"Total Income",${totalIncome}`,
        `"Total Expenses",${totalExpenses}`,
        `"Net Surplus / (Deficit)",${netSurplus}`,
        "",
        `"REVENUE SOURCES"`,
        `"Stream","Amount (${currency})","Share (%)"`,
        ...incomeBreakdown.map((item: any) => `"${item.label}",${item.value},${item.percent || 0}`),
        "",
        `"OPERATIONAL EXPENSES"`,
        `"Category","Amount (${currency})","Share (%)"`,
        ...expenseBreakdown.map((item: any) => `"${item.label}",${item.value},${(item.percent || 0).toFixed(1)}`),
      ];

      const csvContent = "data:text/csv;charset=utf-8," + lines.join("\n");
      const encodedUri = encodeURI(csvContent);
      const link = document.createElement("a");
      link.setAttribute("href", encodedUri);
      link.setAttribute("download", `Executive_Board_PL_Report_${selectedYear}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      toast.success("Executive P&L dossier exported for board review");
    } catch {
      toast.error("Export generation failed");
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950">
        <div className="text-center text-slate-500 dark:text-slate-400 animate-pulse font-bold uppercase tracking-widest text-xs">
          Calculating Fiscal Position...
        </div>
      </div>
    );
  }

  // Safe defaults for map lists
  const incomeBreakdown = data.incomeBreakdown || [];
  const expenseBreakdown = data.expenseBreakdown || [];
  const netSurplus = data.netSurplus ?? 0;
  const totalIncome = data.totalIncome ?? 0;
  const totalExpenses = data.totalExpenses ?? 0;

  return (
    <main className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-100 p-6 md:p-8 font-sans transition-colors duration-200">
      <Toaster position="top-right" />
      <div className="max-w-7xl mx-auto">
        
        {/* Header */}
        <header className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-6 mb-10">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <span className="h-1.5 w-8 bg-amber-500 rounded-full" />
              <span className="text-amber-600 dark:text-amber-500 text-[10px] font-bold uppercase tracking-[0.2em]">
                Fiscal Intelligence
              </span>
            </div>
            <h1 className="text-3xl sm:text-4xl font-extrabold text-slate-900 dark:text-white tracking-tight">
              P&L <span className="text-amber-500">Statement</span>
            </h1>
          </div>

          <div className="flex gap-3 w-full sm:w-auto">
            <div className="relative flex-1 sm:flex-none">
              <select
                value={selectedYear}
                onChange={(e) => handleYearChange(e.target.value)}
                className="appearance-none w-full flex items-center justify-center gap-2 px-4 py-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl text-slate-600 dark:text-slate-300 font-semibold text-xs transition-colors shadow-sm outline-none cursor-pointer pr-9"
              >
                <option value="2026">Fiscal Year 2026</option>
                <option value="2025">Fiscal Year 2025</option>
                <option value="2024">Fiscal Year 2024</option>
              </select>
              <CalendarIcon className="h-4 w-4 absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
            </div>
            <button 
              onClick={handleExportForBoard}
              className="flex-1 sm:flex-none flex items-center justify-center gap-2 px-5 py-2.5 bg-amber-600 hover:bg-amber-700 text-white rounded-xl font-semibold text-xs transition-colors shadow-sm"
            >
              <DocumentArrowDownIcon className="h-4 w-4" /> Export for Board
            </button>
          </div>
        </header>

        {/* The Big Picture */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-10">
          <div className="lg:col-span-2 bg-white dark:bg-slate-900/50 border border-slate-200 dark:border-slate-800/80 p-8 rounded-2xl relative overflow-hidden group shadow-sm">
            <div className="relative z-10">
              <p className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest mb-3">Total Net Surplus</p>
              <h2 className={`text-4xl sm:text-5xl lg:text-6xl font-black ${netSurplus >= 0 ? 'text-slate-950 dark:text-white' : 'text-rose-600 dark:text-rose-500'}`}>
                {currency} {netSurplus.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </h2>
              <div className="flex items-center gap-2 mt-5 font-semibold text-xs">
                {netSurplus >= 0 ? (
                  <div className="flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                    <ArrowTrendingUpIcon className="h-4 w-4" /> 
                    <span>Operational Efficiency Optimized</span>
                  </div>
                ) : (
                  <div className="flex items-center gap-1 text-rose-600 dark:text-rose-400">
                    <ArrowTrendingDownIcon className="h-4 w-4" /> 
                    <span>Spending Exceeds Baseline Targets</span>
                  </div>
                )}
              </div>
            </div>
            <div className="absolute top-1/2 -translate-y-1/2 right-6 opacity-5 group-hover:opacity-10 transition-opacity pointer-events-none hidden sm:block">
              <ScaleIcon className="h-32 w-32 text-amber-500" />
            </div>
          </div>

          <div className="bg-white dark:bg-slate-900/50 border border-slate-200 dark:border-slate-800/80 p-8 rounded-2xl flex flex-col justify-center gap-5 shadow-sm">
            <div>
              <p className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest">Total Income</p>
              <p className="text-xl sm:text-2xl font-bold text-emerald-600 dark:text-emerald-400 mt-1">{currency} {totalIncome.toLocaleString()}</p>
            </div>
            <div className="h-px w-full bg-slate-200 dark:bg-slate-800" />
            <div>
              <p className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest">Total Expenses</p>
              <p className="text-xl sm:text-2xl font-bold text-rose-600 dark:text-rose-400 mt-1">({currency} {totalExpenses.toLocaleString()})</p>
            </div>
          </div>
        </div>

        {/* Detailed Reconciliation Section */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 mb-10">
          
          {/* Revenue Sources */}
          <div className="bg-white dark:bg-slate-900/30 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-8 shadow-sm">
            <h3 className="text-xs font-bold uppercase text-slate-900 dark:text-white tracking-widest mb-8 flex items-center gap-2">
              <CircleStackIcon className="h-4 w-4 text-emerald-500" /> Revenue Sources
            </h3>
            <div className="space-y-6">
              {incomeBreakdown.length === 0 ? (
                <p className="text-xs italic text-slate-400 dark:text-slate-500">No income streams logged.</p>
              ) : (
                incomeBreakdown.map((item: any, i: number) => (
                  <div key={i}>
                    <div className="flex justify-between text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                      <span>{item.label}</span>
                      <span>{currency} {item.value.toLocaleString()}</span>
                    </div>
                    <div className="h-2 w-full bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                      <div 
                        className="h-full bg-emerald-500 rounded-full transition-all duration-500" 
                        style={{ width: `${item.percent}%` }} 
                      />
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Operational Outflow */}
          <div className="bg-white dark:bg-slate-900/30 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-8 shadow-sm">
            <h3 className="text-xs font-bold uppercase text-slate-900 dark:text-white tracking-widest mb-8 flex items-center gap-2">
              <BriefcaseIcon className="h-4 w-4 text-rose-500" /> Operational Outflow
            </h3>
            <div className="space-y-6">
              {expenseBreakdown.length === 0 ? (
                <p className="text-xs italic text-slate-400 dark:text-slate-500">No expenses logged.</p>
              ) : (
                expenseBreakdown.map((item: any, i: number) => (
                  <div key={i}>
                    <div className="flex justify-between text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                      <span>{item.label}</span>
                      <span>{currency} {item.value.toLocaleString()}</span>
                    </div>
                    <div className="h-2 w-full bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                      <div 
                        className="h-full bg-rose-500 rounded-full transition-all duration-500" 
                        style={{ width: `${item.percent}%` }} 
                      />
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

        </div>

        {/* 6-Month Performance Trend Section */}
        <div className="bg-white dark:bg-slate-900/40 border border-slate-200 dark:border-slate-800 p-6 sm:p-8 rounded-2xl shadow-sm">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-8">
            <h3 className="text-xs font-bold uppercase text-slate-900 dark:text-white tracking-widest flex items-center gap-2">
              <PresentationChartLineIcon className="h-4 w-4 text-amber-500" /> 6-Month Performance Trend
            </h3>
            <div className="flex gap-4">
              <div className="flex items-center gap-1.5 text-[10px] font-bold text-slate-500 uppercase tracking-wide">
                <span className="h-2 w-2 rounded-full bg-emerald-500" /> Income
              </div>
              <div className="flex items-center gap-1.5 text-[10px] font-bold text-slate-500 uppercase tracking-wide">
                <span className="h-2 w-2 rounded-full bg-rose-500" /> Expenses
              </div>
            </div>
          </div>
          <div className="h-[300px] w-full">
            {trend.length > 0 ? (
              <TrendChart data={trend} />
            ) : (
              <div className="h-full flex items-center justify-center text-slate-400 dark:text-slate-600 text-xs italic">
                Analyzing historical performance trendlines...
              </div>
            )}
          </div>
        </div>

      </div>
    </main>
  );
};

export default ProfitLossReportClient;