"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import toast, { Toaster } from "react-hot-toast";
import { 
  BanknotesIcon, 
  DocumentTextIcon,
  ExclamationCircleIcon,
  CheckBadgeIcon,
  FunnelIcon,
  ArrowUpRightIcon,
  XMarkIcon,
  PlusIcon
} from "@heroicons/react/24/outline";

// 1. Updated Interface to accept necessary relational data
interface FeeManagementClientProps {
  initialFees: any[];
  analytics: any;
  companyId: string;
  currency?: string;
  activeMembers: any[]; // Array of active hostel members to populate the dropdown
  rooms: any[];         // Array of available rooms
}

const FeeManagementClient: React.FC<FeeManagementClientProps> = ({ 
  initialFees, 
  analytics, 
  companyId,
  currency = "KES",
  activeMembers,
  rooms
}) => {
  const router = useRouter();
  const [fees, setFees] = useState(initialFees);
  const [isProcessing, setIsProcessing] = useState(false);
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [payTarget, setPayTarget] = useState<any>(null);
  const [payForm, setPayForm] = useState({ amount: "", method: "CASH", reference: "" });
  const money = (n: number) => `${currency} ${Number(n || 0).toLocaleString("en-US", { maximumFractionDigits: 2 })}`;
  // The page is loaded again after every change.
  useEffect(() => setFees(initialFees), [initialFees]);
  const shownFees = (fees || []).filter((inv) => statusFilter === "ALL" || inv.status === statusFilter);
  
  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [formData, setFormData] = useState({
    hostelMemberId: "",
    roomId: "",
    rentAmount: "",
    messAmount: "",
    dueDate: "",
  });

  // Handle Form Inputs
  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    // get rentPerMonth from selected room to auto-fill rentAmount when room is selected
    if (e.target.name === "roomId") {
      const selectedRoom = rooms.find(room => room.id === e.target.value);
      if (selectedRoom) {
        setFormData(prev => ({
          ...prev,
          rentAmount: selectedRoom.rentPerMonth.toString()
        }));
      }
    }
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  // Create New Fee Invoice
  const handleCreateInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsProcessing(true);

    try {
      const res = await fetch("/api/admin/property/fees", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...formData,
          // Generate a random invoice number for now, or handle on backend
          invoiceNumber: `INV-${new Date().toISOString().slice(0, 10).replace(/-/g, "")}-${crypto.randomUUID().slice(0, 6).toUpperCase()}`, 
        }),
      });

      const json = await res.json();
      if (!res.ok) throw new Error(json.message || "Failed to create invoice");

      toast.success("Invoice generated successfully!");
      setIsModalOpen(false);
      
      // Reset form
      setFormData({ hostelMemberId: "", roomId: "", rentAmount: "", messAmount: "", dueDate: "" });
      
      // Refresh server data
      router.refresh();
    } catch (error: any) {
      toast.error(error.message);
    } finally {
      setIsProcessing(false);
    }
  };

  // Send 1-Click M-Pesa / Checkout Payment Link
  const handleSendPaymentLink = async (feeId: string) => {
    setIsProcessing(true);
    const toastId = toast.loading("Generating & sending payment link...");
    try {
      const res = await fetch(`/api/admin/property/fees/${feeId}/send-payment-link`, {
        method: "POST",
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.message || "Failed to send payment link");
      if (json.data?.paymentLink && navigator?.clipboard) {
        await navigator.clipboard.writeText(json.data.paymentLink).catch(() => {});
      }
      toast.success(
        json.data?.sent ? "Payment link sent to the tenant, and copied" : `${json.message}`,
        { id: toastId }
      );
    } catch (error: any) {
      toast.error(error.message, { id: toastId });
    } finally {
      setIsProcessing(false);
    }
  };

  const openPayment = (inv: any) => {
    setPayTarget(inv);
    setPayForm({ amount: String(Math.max(0, inv.totalAmount - inv.amountPaid)), method: "CASH", reference: "" });
  };

  const handleCollectPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payTarget) return;
    setIsProcessing(true);
    try {
      const res = await fetch(`/api/admin/property/fees/${payTarget.id}/pay`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...payForm, amount: Number(payForm.amount) }),
      });

      const json = await res.json();
      if (!res.ok) throw new Error(json.message || "Failed to process payment");

      if (json.data.addedToWallet > 0) {
        toast.success(`Recorded. ${money(json.data.addedToWallet)} more than the invoice was added to the tenant's account.`);
      } else {
        toast.success("Payment recorded. The tenant gets a receipt.");
      }
      setPayTarget(null);
      router.refresh();
    } catch (error: any) {
      toast.error(error.message);
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <main className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-200 p-8 font-sans">
      <Toaster position="top-right" />
      
      <div className="max-w-7xl mx-auto relative">
        {/* Header */}
        <header className="flex flex-col lg:flex-row justify-between items-start lg:items-end gap-6 mb-12">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <span className="h-1 w-10 bg-emerald-500 rounded-full" />
              <span className="text-emerald-400 text-[10px] font-black uppercase tracking-[0.2em]">Financial Operations</span>
            </div>
            <h1 className="text-4xl font-extrabold text-slate-900 dark:text-white tracking-tight">
              Fee <span className="text-transparent bg-clip-text bg-gradient-to-r from-emerald-400 to-teal-400">Ledger.</span>
            </h1>
          </div>

          <div className="flex gap-3">
            <Link href="property-reports" className="px-6 py-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-all font-bold text-xs flex items-center gap-2">
              <DocumentTextIcon className="h-4 w-4" />
              Reports
            </Link>
            <button 
              onClick={() => setIsModalOpen(true)}
              className="px-6 py-3 bg-emerald-600 hover:bg-emerald-500 text-white rounded-2xl font-bold text-xs transition-all shadow-lg shadow-emerald-900/40 flex items-center gap-2"
            >
              <PlusIcon className="h-4 w-4" />
              Generate Invoice
            </button>
          </div>
        </header>

        {/* Revenue Analytics (Unchanged) */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-10">
          <div className="bg-white dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 p-6 rounded-[2.5rem]">
            <p className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">Rent Invoiced</p>
            <h3 className="text-3xl font-black text-slate-900 dark:text-white mt-1">{money(analytics?.expectedRevenue)}</h3>
          </div>
          <div className="bg-white dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 p-6 rounded-[2.5rem] relative overflow-hidden group">
            <p className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">Total Outstanding</p>
            <h3 className="text-3xl font-black text-rose-500 mt-1">{money(analytics?.totalOutstanding)}</h3>
            <p className="mt-4 text-[10px] text-slate-500 font-medium">{analytics?.outstandingCount || 0} unpaid {analytics?.outstandingCount === 1 ? "invoice" : "invoices"}</p>
          </div>
          <div className="bg-white dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 p-6 rounded-[2.5rem] relative overflow-hidden group">
            <p className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">Collection Rate</p>
            <h3 className="text-3xl font-black text-slate-900 dark:text-white mt-1">{analytics?.collectionRate || 0}%</h3>
            <div className="mt-4 h-1.5 w-full bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
              <div className="h-full bg-emerald-500" style={{ width: `${Math.min(100, analytics?.collectionRate || 0)}%` }} />
            </div>
          </div>
        </div>

        {/* Invoices List */}
        <div className="bg-white dark:bg-slate-900/40 border border-slate-200 dark:border-slate-800 rounded-[2.5rem] overflow-hidden">
          <div className="p-6 border-b border-slate-200 dark:border-slate-800/50 flex justify-between items-center bg-slate-50 dark:bg-slate-900/50">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white uppercase tracking-widest flex items-center gap-2">
              <BanknotesIcon className="h-5 w-5 text-emerald-400" />
              Resident Invoices
            </h3>
            <label className="text-xs text-slate-500 flex items-center gap-2">
              <FunnelIcon className="h-4 w-4" />
              <select aria-label="Filter invoices by status" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg px-2 py-1.5 text-xs font-semibold text-slate-900 dark:text-white">
                <option value="ALL">All invoices</option>
                <option value="PENDING">Pending</option>
                <option value="PARTIAL">Part paid</option>
                <option value="OVERDUE">Overdue</option>
                <option value="PAID">Paid</option>
              </select>
            </label>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="text-[10px] font-black uppercase text-slate-500 tracking-widest border-b border-slate-200 dark:border-slate-800/50">
                  <th className="p-6">Resident / Invoice</th>
                  <th className="p-6">Rent</th>
                  <th className="p-6">Service Charge</th>
                  <th className="p-6">Total Amount</th>
                  <th className="p-6">Status</th>
                  <th className="p-6 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800/30">
                {shownFees.length === 0 && (
                  <tr><td colSpan={6} className="p-10 text-center text-sm text-slate-500">{fees?.length ? "No invoices match this filter." : "No rent invoices yet. They are made from active leases, or you can generate one."}</td></tr>
                )}
                {shownFees.map((inv) => (
                  <tr key={inv.id} className="hover:bg-emerald-500/[0.02] transition-colors group">
                    <td className="p-6">
                      <p className="text-sm font-bold text-slate-900 dark:text-white">{inv.studentName || 'Unknown tenant'}</p>
                      <div className="flex items-center gap-2 mt-0.5">
                        <span className="text-[10px] font-mono text-slate-600">{inv.invoiceNumber}</span>
                        <span className="h-1 w-1 bg-slate-100 dark:bg-slate-800 rounded-full" />
                        <span className="text-[10px] text-slate-500">Unit {inv.room?.roomNumber}</span>
                      </div>
                    </td>
                    <td className="p-6 text-xs text-slate-400 font-mono">{money(inv.rentAmount)}</td>
                    <td className="p-6 text-xs text-slate-400 font-mono">{money(inv.messAmount)}</td>
                    <td className="p-6">
                      <p className="text-sm font-black text-slate-900 dark:text-white">{money(inv.totalAmount)}</p>
                      {inv.amountPaid > 0 && inv.status !== 'PAID' && <p className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">Paid {money(inv.amountPaid)}</p>}
                      <p className="text-[9px] text-slate-500 font-bold uppercase mt-1">
                        Due: {new Date(inv.dueDate).toLocaleDateString()}
                      </p>
                    </td>
                    <td className="p-6">
                      <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-[9px] font-black uppercase tracking-tighter border ${
                        inv.status === 'PAID' ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400' :
                        inv.status === 'OVERDUE' ? 'bg-rose-500/10 border-rose-500/20 text-rose-400' :
                        'bg-amber-500/10 border-amber-500/20 text-amber-400'
                      }`}>
                        {inv.status === 'PAID' ? <CheckBadgeIcon className="h-3 w-3" /> : <ExclamationCircleIcon className="h-3 w-3" />}
                        {inv.status}
                      </span>
                    </td>
                    <td className="p-6 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          onClick={() => handleSendPaymentLink(inv.id)}
                          disabled={isProcessing || inv.status === 'PAID'}
                          title="Send 1-click M-Pesa / Card payment link to tenant"
                          className="px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-indigo-50 text-indigo-700 hover:bg-indigo-100 dark:bg-indigo-950/60 dark:text-indigo-300 dark:hover:bg-indigo-900/60 transition-colors disabled:opacity-40"
                        >
                          Pay Link
                        </button>
                        <button 
                          onClick={() => openPayment(inv)}
                          aria-label={`Record a payment for ${inv.invoiceNumber}`}
                          disabled={isProcessing || inv.status === 'PAID'}
                          title="Record manual payment"
                          className="p-2 text-slate-600 dark:text-slate-400 hover:text-emerald-500 transition-colors disabled:opacity-50"
                        >
                          <ArrowUpRightIcon className="h-5 w-5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {payTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <form onSubmit={handleCollectPayment} className="bg-white dark:bg-[#0A0D14] border border-slate-200 dark:border-slate-800 w-full max-w-md rounded-[2.5rem] p-8 shadow-2xl space-y-5">
            <div>
              <h2 className="text-2xl font-bold text-slate-900 dark:text-white">Record a payment</h2>
              <p className="text-xs text-slate-500 mt-1">{payTarget.invoiceNumber}, {payTarget.studentName}. Balance: {money(payTarget.totalAmount - payTarget.amountPaid)}</p>
            </div>
            {([["amount", "Amount received", "number"], ["reference", "Receipt or M-Pesa code (optional)", "text"]] as const).map(([name, label, type]) => (
              <label key={name} className="block space-y-2">
                <span className="text-[10px] font-black text-slate-500 uppercase tracking-widest">{label}</span>
                <input type={type} min={type === "number" ? "0.01" : undefined} step={type === "number" ? "any" : undefined} required={name === "amount"} value={payForm[name]} onChange={(e) => setPayForm({ ...payForm, [name]: e.target.value })} className="w-full bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-white rounded-xl px-4 py-3 focus:outline-none focus:border-emerald-500" />
              </label>
            ))}
            <label className="block space-y-2">
              <span className="text-[10px] font-black text-slate-500 uppercase tracking-widest">How it was paid</span>
              <select value={payForm.method} onChange={(e) => setPayForm({ ...payForm, method: e.target.value })} className="w-full bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-white rounded-xl px-4 py-3">
                <option value="CASH">Cash</option>
                <option value="BANK_TRANSFER">Bank transfer</option>
                <option value="MPESA">M-Pesa</option>
                <option value="CHEQUE">Cheque</option>
              </select>
            </label>
            <div className="flex gap-3 pt-2">
              <button type="button" onClick={() => setPayTarget(null)} className="flex-1 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 rounded-xl font-bold py-3 text-sm">Cancel</button>
              <button type="submit" disabled={isProcessing} className="flex-1 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-bold py-3 text-sm disabled:opacity-50">{isProcessing ? "Saving..." : "Record"}</button>
            </div>
          </form>
        </div>
      )}

      {/* --- CREATE INVOICE MODAL --- */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm transition-opacity">
          <div className="bg-white dark:bg-[#0A0D14] border border-slate-200 dark:border-slate-800 w-full max-w-lg rounded-[2.5rem] p-8 shadow-2xl relative">
            <button 
              onClick={() => setIsModalOpen(false)}
              className="absolute top-8 right-8 text-slate-500 hover:text-white transition-colors"
            >
              <XMarkIcon className="h-6 w-6" />
            </button>
            
            <h2 className="text-2xl font-bold text-slate-900 dark:text-white mb-6">Generate Invoice</h2>
            
            <form onSubmit={handleCreateInvoice} className="space-y-5">
              
              <div className="space-y-2">
                <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Resident</label>
                <select 
                  name="hostelMemberId"
                  value={formData.hostelMemberId}
                  onChange={handleInputChange}
                  required
                  className="w-full bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-white rounded-xl px-4 py-3 focus:outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500"
                >
                  <option value="" disabled>Select Resident</option>
                  {activeMembers?.map(member => (
                    <option key={member.id} value={member.id}>{member.consumer?.user?.name || (member.student ? `${member.student.firstName} ${member.student.lastName}` : 'Unnamed')} ({member.memberId})</option>
                  ))}
                </select>
              </div>

              <div className="space-y-2">
                <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Room</label>
                <select 
                  name="roomId"
                  value={formData.roomId}
                  onChange={handleInputChange}
                  required
                  className="w-full bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-white rounded-xl px-4 py-3 focus:outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500"
                >
                  <option value="" disabled>Select Room</option>
                  {rooms?.map(room => (
                    <option key={room.id} value={room.id}>Room {room.roomNumber}</option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Rent Amount</label>
                  <input 
                    type="number"
                    name="rentAmount"
                    value={formData.rentAmount}
                    onChange={handleInputChange}
                    required
                    min="0"
                    placeholder="0.00"
                    className="w-full bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-white rounded-xl px-4 py-3 focus:outline-none focus:border-emerald-500"
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Service Charge</label>
                  <input 
                    type="number"
                    name="messAmount"
                    value={formData.messAmount}
                    onChange={handleInputChange}
                    min="0"
                    placeholder="0.00"
                    className="w-full bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-white rounded-xl px-4 py-3 focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Due Date</label>
                <input 
                  type="date"
                  name="dueDate"
                  value={formData.dueDate}
                  onChange={handleInputChange}
                  required
                  className="w-full bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-800 text-sm text-slate-900 dark:text-white rounded-xl px-4 py-3 focus:outline-none focus:border-emerald-500 color-scheme-dark"
                />
              </div>

              <div className="pt-4">
                <button 
                  type="submit"
                  disabled={isProcessing}
                  className="w-full bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-bold py-3 transition-all disabled:opacity-50"
                >
                  {isProcessing ? "Generating..." : "Generate Invoice"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </main>
  );
};

export default FeeManagementClient;