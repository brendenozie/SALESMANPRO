'use client';

import React, { useState } from 'react';
import { 
  BanknotesIcon, 
  ArrowUpIcon, 
  ArrowDownIcon, 
  DocumentTextIcon,
  CreditCardIcon,
  MagnifyingGlassIcon,
  ArrowDownTrayIcon,
  ShieldCheckIcon
} from '@heroicons/react/24/outline';
import toast, { Toaster } from 'react-hot-toast';
import jsPDF from 'jspdf';
import { Invoice, BillingSummary } from './page';

export default function BillingClient({ params }: { params: { companyId: string, billingData: Invoice[], summary?: BillingSummary, currency?: string } }) {
  const currency = params.currency || 'KES';
  const [invoices] = useState<Invoice[]>(params.billingData);
  const [search, setSearch] = useState('');
  const [payoutsOpen, setPayoutsOpen] = useState(false);
  const [payoutsLoading, setPayoutsLoading] = useState(false);
  const [pendingPayouts, setPendingPayouts] = useState<any[]>([]);
  const [settlingOrderId, setSettlingOrderId] = useState<string | null>(null);

  const handleDownloadPdf = (inv: Invoice) => {
    const doc = new jsPDF();
    doc.setFontSize(18);
    doc.text('LOGISTICS INVOICE', 20, 24);
    doc.setFontSize(11);
    doc.text(`Invoice #: ${inv.invoiceNumber}`, 20, 40);
    doc.text(`Client: ${inv.clientName}`, 20, 48);
    doc.text(`Service Type: ${inv.serviceType}`, 20, 56);
    doc.text(`Status: ${inv.status}`, 20, 64);
    doc.text(`Due Date: ${new Date(inv.dueDate).toLocaleDateString()}`, 20, 72);
    doc.text(`Tax: ${currency} ${inv.tax.toLocaleString()}`, 20, 84);
    doc.setFontSize(14);
    doc.text(`Total Amount: ${currency} ${inv.amount.toLocaleString()}`, 20, 96);
    doc.save(`${inv.invoiceNumber}.pdf`);
    toast.success(`Downloaded ${inv.invoiceNumber}.pdf`);
  };

  const handleOpenPayouts = async () => {
    setPayoutsOpen(true);
    setPayoutsLoading(true);
    try {
      const res = await fetch(`/api/admin/rider-payouts?companyId=${encodeURIComponent(params.companyId)}`);
      const json = await res.json();
      if (res.ok && json.success) {
        setPendingPayouts((json.data?.orders || []).filter((o: any) => !o.isPaidToRider && o.deliveryFee > 0));
      } else {
        toast.error(json.error || 'Failed to load rider payouts');
      }
    } catch {
      toast.error('Failed to load rider payouts');
    } finally {
      setPayoutsLoading(false);
    }
  };

  const handleSettlePayout = async (order: any) => {
    setSettlingOrderId(order.id);
    try {
      const res = await fetch('/api/admin/rider-payouts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderId: order.id,
          amount: order.deliveryFee,
          method: 'MPESA',
          riderName: order.riderName,
          riderPhone: order.riderPhone,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Failed to settle payout');
      }
      toast.success(json.message || 'Payout settled');
      setPendingPayouts((prev) => prev.filter((o) => o.id !== order.id));
    } catch (err: any) {
      toast.error(err.message || 'Failed to settle payout');
    } finally {
      setSettlingOrderId(null);
    }
  };

  const filteredInvoices = invoices.filter((inv) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return inv.invoiceNumber.toLowerCase().includes(q) || inv.clientName.toLowerCase().includes(q);
  });

  const totalRevenue = params.summary?.totalRevenue ?? invoices.reduce((acc, curr) => acc + curr.amount, 0);
  const pendingAmount = params.summary?.pendingReceivables ?? invoices.filter(i => i.status === 'Pending' || i.status === 'Overdue').reduce((acc, curr) => acc + curr.amount, 0);
  const fuelAndMaintCost = (params.summary?.totalFuelCost ?? 0) + (params.summary?.totalMaintenanceCost ?? 0);

  const handleExportCsv = () => {
    if (filteredInvoices.length === 0) {
      toast.error('No invoices to export');
      return;
    }
    const headers = ['Invoice #', 'Client', 'Service Type', 'Due Date', 'Status', 'Tax', 'Amount'];
    const rows = filteredInvoices.map((i) => [
      `"${i.invoiceNumber}"`,
      `"${i.clientName}"`,
      `"${i.serviceType}"`,
      `"${new Date(i.dueDate).toISOString().split('T')[0]}"`,
      `"${i.status}"`,
      i.tax,
      i.amount,
    ]);
    const csv = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const a = document.createElement('a');
    a.href = encodeURI(csv);
    a.download = `logistics-billing-${Date.now()}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    toast.success('Billing ledger exported');
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 bg-slate-50 dark:bg-slate-950 min-h-screen text-slate-900 dark:text-slate-100 transition-colors">
      <Toaster />
      
      {/* 1. Financial Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between mb-10 gap-6">
        <div>
          <h1 className="text-3xl sm:text-4xl font-black text-slate-900 dark:text-white tracking-tight uppercase italic">Financial Ledger</h1>
          <p className="text-slate-500 dark:text-slate-400 font-medium">Verified Ledger • {params.companyId}</p>
        </div>
        <div className="flex gap-3">
          <button
            onClick={handleOpenPayouts}
            className="bg-slate-900 dark:bg-sky-600 text-white px-6 py-3 rounded-2xl font-black text-xs uppercase tracking-widest flex items-center gap-2 hover:bg-black dark:hover:bg-sky-700 transition-all"
          >
            <CreditCardIcon className="h-5 w-5" /> Run Payouts
          </button>
        </div>
      </div>

      {/* 2. Fiscal Performance Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-10">
        <FinanceCard 
          label="Gross Revenue" 
          value={`${currency} ${totalRevenue.toLocaleString()}`} 
          trend="Verified Ledger" 
          positive={true}
          icon={BanknotesIcon} 
        />
        <FinanceCard 
          label="Pending Receivables" 
          value={`${currency} ${pendingAmount.toLocaleString()}`} 
          trend={`${invoices.filter(i => i.status === 'Pending' || i.status === 'Overdue').length} open`} 
          positive={pendingAmount === 0}
          icon={DocumentTextIcon} 
        />
        <FinanceCard 
          label="Fleet Fuel & Maint." 
          value={`${currency} ${fuelAndMaintCost.toLocaleString()}`} 
          trend="Direct Ops Cost" 
          positive={false}
          icon={ArrowUpIcon} 
        />
      </div>

      {/* 3. Invoicing Ledger */}
      <div className="bg-white dark:bg-slate-900 rounded-[2.5rem] border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
        <div className="p-6 sm:p-8 border-b border-slate-100 dark:border-slate-800 flex flex-col md:flex-row justify-between items-center gap-4">
          <h2 className="text-xl font-black text-slate-900 dark:text-white uppercase">Recent Transactions</h2>
          <div className="flex gap-4 w-full md:w-auto">
            <div className="relative flex-1 md:w-64">
              <MagnifyingGlassIcon className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search Invoice # or Client"
                className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border-none rounded-xl text-sm"
              />
            </div>
            <button
              onClick={handleExportCsv}
              className="p-2.5 bg-slate-50 rounded-xl text-slate-400 hover:text-indigo-600"
              title="Export CSV"
            >
              <ArrowDownTrayIcon className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr className="bg-slate-50/50">
                <th className="px-8 py-4 text-[10px] font-black text-slate-400 uppercase tracking-widest">ID / Status</th>
                <th className="px-8 py-4 text-[10px] font-black text-slate-400 uppercase tracking-widest">Client / Service</th>
                <th className="px-8 py-4 text-[10px] font-black text-slate-400 uppercase tracking-widest">Due Date</th>
                <th className="px-8 py-4 text-[10px] font-black text-slate-400 uppercase tracking-widest text-right">Amount</th>
                <th className="px-8 py-4 text-[10px] font-black text-slate-400 uppercase tracking-widest"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-50 dark:divide-slate-800">
              {filteredInvoices.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-8 py-12 text-center text-sm text-slate-500 dark:text-slate-400">
                    No invoices match the current filter.
                  </td>
                </tr>
              ) : filteredInvoices.map((inv) => (
                <tr key={inv.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/50 transition-colors">
                  <td className="px-8 py-6">
                    <p className="font-mono text-xs font-black text-slate-900 dark:text-white mb-1.5">{inv.invoiceNumber}</p>
                    <StatusBadge status={inv.status} />
                  </td>
                  <td className="px-8 py-6">
                    <p className="text-sm font-black text-slate-800 dark:text-slate-100">{inv.clientName}</p>
                    <p className="text-[10px] font-bold text-slate-400 uppercase tracking-tight">{inv.serviceType}</p>
                  </td>
                  <td className="px-8 py-6">
                    <p className="text-sm font-bold text-slate-600 dark:text-slate-300">{new Date(inv.dueDate).toLocaleDateString()}</p>
                  </td>
                  <td className="px-8 py-6 text-right">
                    <p className="text-sm font-black text-slate-900 dark:text-white">{currency} {inv.amount.toLocaleString()}</p>
                    <p className="text-[10px] font-medium text-slate-400">Incl. Taxes</p>
                  </td>
                  <td className="px-8 py-6 text-right">
                    <button
                      onClick={() => handleDownloadPdf(inv)}
                      className="text-indigo-600 dark:text-sky-400 font-black text-[10px] uppercase tracking-widest hover:underline"
                    >
                      View PDF
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {payoutsOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-2xl w-full p-6 space-y-4 shadow-2xl max-h-[80vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <h3 className="text-lg font-black text-slate-900 dark:text-white uppercase">Pending Rider Payouts</h3>
              <button onClick={() => setPayoutsOpen(false)} className="text-xs font-bold text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white">
                Close
              </button>
            </div>
            {payoutsLoading ? (
              <p className="text-sm text-slate-500 py-6 text-center">Loading pending payouts...</p>
            ) : pendingPayouts.length === 0 ? (
              <p className="text-sm text-slate-500 py-6 text-center">All rider delivery fees are settled.</p>
            ) : (
              <div className="divide-y">
                {pendingPayouts.map((order) => (
                  <div key={order.id} className="py-3 flex items-center justify-between gap-4">
                    <div>
                      <p className="text-sm font-bold text-slate-900">{order.riderName} ({order.trackingNumber})</p>
                      <p className="text-xs text-slate-500">Customer: {order.customerName} • Fee: {currency} {order.deliveryFee.toLocaleString()}</p>
                    </div>
                    <button
                      disabled={settlingOrderId === order.id}
                      onClick={() => handleSettlePayout(order)}
                      className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-black uppercase rounded-xl"
                    >
                      {settlingOrderId === order.id ? 'Settling...' : 'Mark Paid'}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

// --- Helpers ---

function FinanceCard({ label, value, trend, positive, icon: Icon }: any) {
  return (
    <div className="bg-white p-8 rounded-[2rem] border border-slate-200 shadow-sm relative overflow-hidden group">
      <div className="absolute top-0 right-0 p-6 opacity-10 group-hover:opacity-20 transition-opacity">
        <Icon className="h-16 w-16" />
      </div>
      <p className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] mb-2">{label}</p>
      <div className="flex items-end gap-3">
        <h3 className="text-3xl font-black text-slate-900">{value}</h3>
        <span className={`text-[10px] font-black px-2 py-0.5 rounded-lg mb-1.5 ${
          positive ? 'bg-emerald-50 text-emerald-600' : 'bg-rose-50 text-rose-600'
        }`}>
          {trend}
        </span>
      </div>
    </div>
  );
}

function StatusBadge({ status }: { status: string }) {
  const styles: any = {
    'Paid': 'bg-emerald-50 text-emerald-600',
    'Pending': 'bg-amber-50 text-amber-600',
    'Overdue': 'bg-rose-50 text-rose-600',
    'Cancelled': 'bg-slate-900 text-white',
  };
  return (
    <span className={`px-2.5 py-1 rounded-md text-[9px] font-black uppercase tracking-tighter ${styles[status]}`}>
      {status}
    </span>
  );
}