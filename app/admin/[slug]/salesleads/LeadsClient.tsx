"use client";

import { useState, useRef, useEffect } from "react";
import Link from "next/link";
import {
  SparklesIcon,
  ChatBubbleLeftRightIcon,
  EnvelopeIcon,
  DevicePhoneMobileIcon,
  PaperAirplaneIcon,
  UserGroupIcon,
  CheckCircleIcon,
  ExclamationCircleIcon,
  ClockIcon,
  PauseIcon,
  PlayIcon,
  XMarkIcon,
  PlusIcon,
  ArrowPathIcon,
  MagnifyingGlassIcon,
  SunIcon,
  MoonIcon,
  FunnelIcon,
  ArrowRightOnRectangleIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ChartBarIcon,
  Cog6ToothIcon,
  InboxStackIcon,
  BoltIcon,
  ShieldCheckIcon,
  CurrencyDollarIcon,
  CheckIcon,
} from "@heroicons/react/24/outline";

type ActiveTab = "overview" | "leads" | "ai-studio" | "campaigns" | "inbox" | "settings";
type OutreachChannel = "WHATSAPP" | "EMAIL" | "SMS" | "OMNICHANNEL";

interface Lead {
  id: string;
  name?: string;
  phone: string;
  email?: string;
  businessType?: string;
  stage: string;
  preferredChannel?: OutreachChannel;
  consentStatus?: string;
  automationStatus?: string;
  lastMessageAt?: string;
  notes?: string;
}

interface PaginationMeta {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

interface Campaign {
  id: string;
  name: string;
  objective: string;
  channel: OutreachChannel;
  status: string;
  contentSubject?: string;
  contentBody: string;
  totalRecipients: number;
  sentCount: number;
  deliveredCount: number;
  failedCount: number;
  repliedCount: number;
  aiCreditsUsed: number;
  estimatedCommCost: number;
  createdAt: string;
}

interface MessageLog {
  id: string;
  recipient: string;
  recipientName?: string;
  channel: string;
  direction: string;
  status: string;
  provider: string;
  contentSubject?: string;
  contentBody: string;
  costEstimate: number;
  createdAt: string;
  sentAt?: string;
  lead?: { id: string; name?: string; phone: string; stage: string };
  campaign?: { id: string; name: string };
}

interface AnalyticsData {
  totalMessages: number;
  sentCount: number;
  deliveredCount: number;
  readCount: number;
  repliedCount: number;
  failedCount: number;
  deliveryRate: number;
  replyRate: number;
  totalCostEstimate: number;
  aiCreditsConsumed: number;
  byChannel: {
    email: { sent: number; delivered: number; failed: number };
    whatsapp: { sent: number; delivered: number; read: number; failed: number };
    sms: { sent: number; delivered: number; failed: number };
  };
}

export default function LeadsClient({
  initialLeads = [],
  initialPagination = { total: 0, page: 1, limit: 10, totalPages: 1 },
  companyId,
}: {
  initialLeads: Lead[];
  initialPagination?: PaginationMeta;
  companyId: string;
}) {
  // Theme & Navigation States
  const [theme, setTheme] = useState<"dark" | "light">("dark");
  const [activeTab, setActiveTab] = useState<ActiveTab>("leads");

  // Leads CRM States
  const [leads, setLeads] = useState<Lead[]>(initialLeads);
  const [pagination, setPagination] = useState<PaginationMeta>(initialPagination);
  const [selectedLeads, setSelectedLeads] = useState<string[]>([]);
  const [activeStage, setActiveStage] = useState("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [isLoadingLeads, setIsLoadingLeads] = useState(false);

  // Add Lead Modal
  const [isAddLeadOpen, setIsAddLeadOpen] = useState(false);
  const [isSubmittingLead, setIsSubmittingLead] = useState(false);
  const [newLeadForm, setNewLeadForm] = useState({
    name: "",
    phone: "",
    email: "",
    businessType: "",
    preferredChannel: "WHATSAPP" as OutreachChannel,
  });

  // Convert Lead Modal
  const [convertingLead, setConvertingLead] = useState<Lead | null>(null);
  const [isSubmittingConvert, setIsSubmittingConvert] = useState(false);
  const [convertForm, setConvertForm] = useState({
    name: "",
    email: "",
    phone: "",
    password: "",
    notes: "",
  });

  // AI Campaign Studio States
  const [aiPrompt, setAiPrompt] = useState("");
  const [aiChannel, setAiChannel] = useState<OutreachChannel>("WHATSAPP");
  const [aiAudience, setAiAudience] = useState("cold leads");
  const [aiTone, setAiTone] = useState("Friendly & Persuasive");
  const [isGeneratingAi, setIsGeneratingAi] = useState(false);
  const [generatedCopy, setGeneratedCopy] = useState<any>(null);
  const [smsAnalysis, setSmsAnalysis] = useState<any>(null);

  // Direct Send / Quick Composer Modal & State
  const [directSendModal, setDirectSendModal] = useState<{
    open: boolean;
    lead?: Lead;
    channel: OutreachChannel;
    recipient: string;
    recipientName: string;
    subject: string;
    body: string;
  }>({
    open: false,
    channel: "WHATSAPP",
    recipient: "",
    recipientName: "",
    subject: "",
    body: "",
  });
  const [isSendingDirect, setIsSendingDirect] = useState(false);

  // Campaigns State
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [isLoadingCampaigns, setIsLoadingCampaigns] = useState(false);
  const [isCreatingCampaign, setIsCreatingCampaign] = useState(false);

  // Inbox & History State
  const [inboxLogs, setInboxLogs] = useState<MessageLog[]>([]);
  const [isLoadingInbox, setIsLoadingInbox] = useState(false);
  const [inboxChannelFilter, setInboxChannelFilter] = useState("ALL");

  // Analytics State
  const [analytics, setAnalytics] = useState<AnalyticsData | null>(null);
  const [isLoadingAnalytics, setIsLoadingAnalytics] = useState(false);

  // Settings States
  const [settingsData, setSettingsData] = useState<any>(null);
  const [isLoadingSettings, setIsLoadingSettings] = useState(false);
  const [isSavingSms, setIsSavingSms] = useState(false);
  const [isSendingTestPing, setIsSendingTestPing] = useState(false);
  const [smsForm, setSmsForm] = useState({
    senderId: "",
    partnerId: "",
    apiKey: "",
  });
  const [testPingForm, setTestPingForm] = useState({
    testChannel: "WHATSAPP" as OutreachChannel,
    testRecipient: "",
  });

  // Toast Notification
  const [toast, setToast] = useState<{ message: string; type: "success" | "error" | "info" } | null>(null);

  const showToast = (message: string, type: "success" | "error" | "info" = "info") => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 4000);
  };

  // Toggle Theme
  const toggleTheme = () => {
    setTheme((prev) => (prev === "dark" ? "light" : "dark"));
  };

  // Fetch Leads from API
  const fetchLeads = async (page = pagination.page, limit = pagination.limit, stage = activeStage, search = searchQuery) => {
    setIsLoadingLeads(true);
    try {
      const params = new URLSearchParams({
        companyId,
        stage,
        page: page.toString(),
        limit: limit.toString(),
      });
      if (search.trim()) params.append("search", search.trim());

      const res = await fetch(`/api/admin/leads?${params.toString()}`);
      if (res.ok) {
        const json = await res.json();
        setLeads(json.data?.leads || []);
        if (json.data?.pagination) setPagination(json.data.pagination);
      }
    } catch (e) {
      console.error("Error fetching leads:", e);
    } finally {
      setIsLoadingLeads(false);
    }
  };

  // Fetch Campaigns from API
  const fetchCampaigns = async () => {
    setIsLoadingCampaigns(true);
    try {
      const res = await fetch(`/api/admin/outreach/campaigns`);
      if (res.ok) {
        const json = await res.json();
        setCampaigns(json.data?.campaigns || []);
      }
    } catch (e) {
      console.error("Error fetching campaigns:", e);
    } finally {
      setIsLoadingCampaigns(false);
    }
  };

  // Fetch Inbox Logs from API
  const fetchInbox = async (channel = inboxChannelFilter) => {
    setIsLoadingInbox(true);
    try {
      const res = await fetch(`/api/admin/outreach/inbox?channel=${channel}`);
      if (res.ok) {
        const json = await res.json();
        setInboxLogs(json.data?.logs || []);
      }
    } catch (e) {
      console.error("Error fetching inbox:", e);
    } finally {
      setIsLoadingInbox(false);
    }
  };

  // Fetch Analytics from API
  const fetchAnalytics = async () => {
    setIsLoadingAnalytics(true);
    try {
      const res = await fetch(`/api/admin/outreach/analytics`);
      if (res.ok) {
        const json = await res.json();
        setAnalytics(json.data);
      }
    } catch (e) {
      console.error("Error fetching analytics:", e);
    } finally {
      setIsLoadingAnalytics(false);
    }
  };

  // Fetch Communication Settings
  const fetchSettings = async () => {
    setIsLoadingSettings(true);
    try {
      const res = await fetch(`/api/admin/outreach/settings`);
      if (res.ok) {
        const json = await res.json();
        setSettingsData(json.data);
        if (json.data?.sms) {
          setSmsForm({
            senderId: json.data.sms.senderId || "",
            partnerId: json.data.sms.partnerId || "",
            apiKey: "",
          });
        }
      }
    } catch (e) {
      console.error("Error fetching settings:", e);
    } finally {
      setIsLoadingSettings(false);
    }
  };

  const handleSaveSms = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!smsForm.senderId.trim()) return showToast("Sender ID is required", "error");
    setIsSavingSms(true);
    try {
      const res = await fetch(`/api/admin/outreach/settings`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(smsForm),
      });
      const json = await res.json();
      if (res.ok) {
        showToast("SMS settings saved successfully", "success");
        fetchSettings();
      } else {
        showToast(json.message || "Failed to save SMS settings", "error");
      }
    } catch {
      showToast("Error saving SMS settings", "error");
    } finally {
      setIsSavingSms(false);
    }
  };

  const handleSendTestPing = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!testPingForm.testRecipient.trim()) return showToast("Test recipient is required", "error");
    setIsSendingTestPing(true);
    try {
      const res = await fetch(`/api/admin/outreach/settings`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "test_ping",
          testChannel: testPingForm.testChannel,
          testRecipient: testPingForm.testRecipient,
        }),
      });
      const json = await res.json();
      if (res.ok && json.success) {
        showToast(`Test ping dispatched successfully to ${testPingForm.testRecipient}!`, "success");
      } else {
        showToast(json.message || "Test ping failed", "error");
      }
    } catch {
      showToast("Error dispatching test ping", "error");
    } finally {
      setIsSendingTestPing(false);
    }
  };

  // Refresh data on tab change
  useEffect(() => {
    if (activeTab === "campaigns") fetchCampaigns();
    if (activeTab === "inbox") fetchInbox();
    if (activeTab === "overview") fetchAnalytics();
    if (activeTab === "settings") fetchSettings();
  }, [activeTab]);

  // Lead Creation Handler
  const handleCreateLead = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newLeadForm.phone) return showToast("Phone number is required", "error");

    setIsSubmittingLead(true);
    try {
      const res = await fetch("/api/admin/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...newLeadForm, companyId }),
      });
      const data = await res.json();
      if (res.ok && data.data) {
        setIsAddLeadOpen(false);
        setNewLeadForm({ name: "", phone: "", email: "", businessType: "", preferredChannel: "WHATSAPP" });
        showToast("Lead created successfully", "success");
        fetchLeads(1);
      } else {
        showToast(data.message || "Failed to add lead", "error");
      }
    } catch {
      showToast("Error creating lead", "error");
    } finally {
      setIsSubmittingLead(false);
    }
  };

  // Convert Lead Handler
  const handleConvertLead = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!convertingLead || !convertForm.email) {
      return showToast("Email address is required for customer onboarding", "error");
    }

    setIsSubmittingConvert(true);
    try {
      const res = await fetch("/api/admin/leads/convert", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          leadId: convertingLead.id,
          companyId,
          ...convertForm,
        }),
      });
      const data = await res.json();
      if (res.ok && data.data) {
        setConvertingLead(null);
        showToast("Lead successfully converted to Customer profile!", "success");
        fetchLeads();
      } else {
        showToast(data.message || "Conversion failed", "error");
      }
    } catch {
      showToast("Error onboarding lead", "error");
    } finally {
      setIsSubmittingConvert(false);
    }
  };

  // AI Generation Handler
  const handleGenerateAiCopy = async (customPrompt?: string) => {
    const promptToUse = customPrompt || aiPrompt;
    if (!promptToUse.trim()) return showToast("Please enter an objective or prompt", "error");

    setIsGeneratingAi(true);
    try {
      const res = await fetch("/api/admin/outreach/ai-generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: promptToUse,
          channel: aiChannel,
          targetAudience: aiAudience,
          tone: aiTone,
        }),
      });

      const json = await res.json();
      if (res.ok && json.data) {
        setGeneratedCopy(json.data.content);
        setSmsAnalysis(json.data.smsAnalysis);
        showToast("AI outreach copy prepared!", "success");
      } else {
        showToast(json.message || "AI generation failed", "error");
      }
    } catch {
      showToast("Error calling AI copywriter", "error");
    } finally {
      setIsGeneratingAi(false);
    }
  };

  // Direct Message Send Handler
  const handleSendDirectMessage = async () => {
    if (!directSendModal.recipient || !directSendModal.body) {
      return showToast("Recipient and message content are required", "error");
    }

    setIsSendingDirect(true);
    try {
      const res = await fetch("/api/admin/outreach/send-direct", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          leadId: directSendModal.lead?.id,
          recipient: directSendModal.recipient,
          recipientName: directSendModal.recipientName,
          channel: directSendModal.channel,
          contentSubject: directSendModal.subject,
          contentBody: directSendModal.body,
        }),
      });

      const json = await res.json();
      if (res.ok && json.success) {
        showToast(`Message dispatched via ${json.data.provider} (${json.data.status})`, "success");
        setDirectSendModal((prev) => ({ ...prev, open: false }));
        fetchLeads();
      } else {
        showToast(json.message || "Failed to dispatch message", "error");
      }
    } catch {
      showToast("Error sending message", "error");
    } finally {
      setIsSendingDirect(false);
    }
  };

  // Campaign Action Handler (Execute, Pause, Resume, Cancel)
  const handleCampaignAction = async (campaignId: string, action: string) => {
    try {
      const res = await fetch(`/api/admin/outreach/campaigns/${campaignId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const json = await res.json();
      if (res.ok) {
        showToast(`Campaign ${action} applied`, "success");
        fetchCampaigns();
      } else {
        showToast(json.message || "Action failed", "error");
      }
    } catch {
      showToast("Error applying campaign action", "error");
    }
  };

  // Open Direct Send Modal for a Lead
  const openDirectSendForLead = (lead: Lead, channel?: OutreachChannel) => {
    const ch = channel || lead.preferredChannel || "WHATSAPP";
    const recipient = ch === "EMAIL" ? (lead.email || lead.phone) : lead.phone;
    const body = ch === "SMS"
      ? `Hi ${lead.name || "there"}, thank you for connecting with us! Visit our store or reply to this SMS with any questions. Reply STOP to opt out.`
      : `Hello ${lead.name || "there"}! 👋 Hope your day is going great. How can we assist your business today?`;

    setDirectSendModal({
      open: true,
      lead,
      channel: ch,
      recipient,
      recipientName: lead.name || "",
      subject: `Update from our store`,
      body,
    });
  };

  // Manual WhatsApp Fallback Link (Clearly distinguished from API send)
  const openManualWhatsAppHandoff = (lead: Lead) => {
    const cleanPhone = lead.phone.replace(/\D/g, "");
    const msg = `Hello ${lead.name || "there"}! 👋 Hope biashara is good today. Let us know how we can assist you!`;
    const url = `https://api.whatsapp.com/send/?phone=${cleanPhone}&text=${encodeURIComponent(msg)}`;
    window.open(url, "_blank");
    showToast("Opened WhatsApp conversation in new tab (Manual handoff)", "info");
  };

  const stages = [
    { id: "all", label: "All Contacts", icon: UserGroupIcon },
    { id: "cold", label: "Discovery (Cold)", icon: ClockIcon },
    { id: "replied", label: "Engaged", icon: SparklesIcon },
    { id: "interested", label: "Warm Leads", icon: BoltIcon },
    { id: "paid", label: "Converted Customers", icon: CheckCircleIcon },
  ];

  return (
    <div className={theme === "dark" ? "dark" : ""}>
      <div className="min-h-screen bg-slate-50 dark:bg-[#09090b] text-slate-800 dark:text-zinc-200 font-sans pb-32 transition-colors duration-200">
        
        {/* Toast Notification */}
        {toast && (
          <div className="fixed bottom-6 right-6 z-50 animate-bounce">
            <div
              className={`flex items-center gap-3 px-4 py-3 rounded-2xl shadow-xl text-sm font-medium border ${
                toast.type === "success"
                  ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-400"
                  : toast.type === "error"
                  ? "bg-rose-500/10 border-rose-500/30 text-rose-400"
                  : "bg-indigo-500/10 border-indigo-500/30 text-indigo-400"
              }`}
            >
              <span>{toast.message}</span>
              <button onClick={() => setToast(null)} className="opacity-70 hover:opacity-100">
                <XMarkIcon className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* Top Header */}
        <header className="border-b border-slate-200 dark:border-zinc-800/80 bg-white/80 dark:bg-[#09090b]/90 backdrop-blur-md sticky top-0 z-30">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-2xl bg-indigo-600 text-white shadow-lg shadow-indigo-600/25">
                <SparklesIcon className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h1 className="text-slate-900 dark:text-white font-bold tracking-tight text-base sm:text-lg">
                    AI Engagement Centre
                  </h1>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20">
                    Selly Mascot Active
                  </span>
                </div>
                <p className="text-xs text-slate-500 dark:text-zinc-400 hidden sm:block">
                  Omnichannel Outreach • AI Personalization • Customer Engagement
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 sm:gap-3">
              {/* AI Credit Wallet Link */}
              <Link
                href={`/admin/${slug}/ai-settings`}
                title="Manage & Top Up Store AI Credits"
                className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-indigo-50 dark:bg-zinc-900 border border-indigo-200/80 dark:border-zinc-800 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-zinc-850 transition shadow-sm"
              >
                <SparklesIcon className="w-3.5 h-3.5 text-indigo-500" />
                <span>AI Credits</span>
                <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-extrabold">+ Refill</span>
              </Link>

              {/* Theme Toggle */}
              <button
                onClick={toggleTheme}
                className="p-2 rounded-xl bg-slate-100 dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 text-slate-600 dark:text-zinc-400 hover:text-indigo-600 dark:hover:text-white transition-all cursor-pointer"
                title="Toggle Theme"
              >
                {theme === "dark" ? <SunIcon className="w-4 h-4" /> : <MoonIcon className="w-4 h-4" />}
              </button>

              {/* Add Lead Quick Button */}
              <button
                onClick={() => setIsAddLeadOpen(true)}
                className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold shadow-md shadow-indigo-600/20 transition-all cursor-pointer"
              >
                <PlusIcon className="w-4 h-4" />
                <span className="hidden sm:inline">Add Lead</span>
              </button>
            </div>
          </div>

          {/* Navigation Bar */}
          <div className="max-w-7xl mx-auto px-4 sm:px-6 flex overflow-x-auto gap-1 border-t border-slate-100 dark:border-zinc-800/40 py-2 scrollbar-none">
            {[
              { id: "leads", label: "Leads CRM", icon: UserGroupIcon },
              { id: "ai-studio", label: "AI Campaign Studio", icon: SparklesIcon },
              { id: "campaigns", label: "Campaigns", icon: BoltIcon },
              { id: "inbox", label: "Unified Inbox", icon: InboxStackIcon },
              { id: "overview", label: "Analytics & Costs", icon: ChartBarIcon },
              { id: "settings", label: "Settings & Providers", icon: Cog6ToothIcon },
            ].map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id as ActiveTab)}
                  className={`flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-xs font-medium whitespace-nowrap transition-all cursor-pointer ${
                    isActive
                      ? "bg-indigo-600 text-white shadow-sm"
                      : "text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-zinc-900"
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        </header>

        {/* Mascot Quick Action Banner */}
        <section className="max-w-7xl mx-auto px-4 sm:px-6 pt-5">
          <div className="rounded-2xl bg-gradient-to-r from-indigo-950/50 via-slate-900 to-indigo-950/30 border border-indigo-500/20 p-4 sm:p-5 flex flex-col md:flex-row items-start md:items-center justify-between gap-4 shadow-lg shadow-indigo-950/20">
            <div className="flex items-center gap-3.5">
              <div className="relative">
                <div className="w-11 h-11 rounded-2xl bg-indigo-600/30 border border-indigo-400/40 flex items-center justify-center text-xl shadow-inner">
                  🤖
                </div>
                <span className="absolute -bottom-1 -right-1 w-3.5 h-3.5 rounded-full bg-emerald-500 border-2 border-slate-900"></span>
              </div>
              <div>
                <h2 className="text-sm font-semibold text-white flex items-center gap-2">
                  Selly AI Assistant
                  <span className="text-[10px] text-zinc-400 font-normal">• Authoritative Outreach Engine</span>
                </h2>
                <p className="text-xs text-zinc-300">
                  Ready to draft campaigns, personalize WhatsApp & SMS copy, and verify provider delivery.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 w-full md:w-auto">
              <button
                onClick={() => {
                  setActiveTab("ai-studio");
                  setAiChannel("WHATSAPP");
                  handleGenerateAiCopy("Prepare a friendly WhatsApp follow-up for leads who haven't responded yet.");
                }}
                className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 text-zinc-200 border border-white/10 text-xs font-medium transition cursor-pointer flex items-center gap-1.5"
              >
                <span>💬 Draft WhatsApp Follow-up</span>
              </button>
              <button
                onClick={() => {
                  setActiveTab("ai-studio");
                  setAiChannel("SMS");
                  handleGenerateAiCopy("Write a high-converting SMS announcement for our weekend special offer.");
                }}
                className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 text-zinc-200 border border-white/10 text-xs font-medium transition cursor-pointer flex items-center gap-1.5"
              >
                <span>📱 Draft SMS Promo</span>
              </button>
              <button
                onClick={() => {
                  setActiveTab("overview");
                  fetchAnalytics();
                }}
                className="px-3 py-1.5 rounded-xl bg-indigo-600/20 hover:bg-indigo-600/30 text-indigo-300 border border-indigo-500/30 text-xs font-medium transition cursor-pointer flex items-center gap-1.5"
              >
                <span>📊 Delivery Stats</span>
              </button>
            </div>
          </div>
        </section>

        {/* Main Content Area */}
        <main className="max-w-7xl mx-auto px-4 sm:px-6 pt-6">

          {/* ========================================================================= */}
          {/* TAB 1: LEADS CRM                                                          */}
          {/* ========================================================================= */}
          {activeTab === "leads" && (
            <div className="space-y-5">
              {/* Stage Filter Tabs & Search */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
                <div className="flex items-center gap-1 overflow-x-auto pb-1 sm:pb-0 scrollbar-none">
                  {stages.map((st) => (
                    <button
                      key={st.id}
                      onClick={() => {
                        setActiveStage(st.id);
                        fetchLeads(1, pagination.limit, st.id, searchQuery);
                      }}
                      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium transition-all cursor-pointer whitespace-nowrap ${
                        activeStage === st.id
                          ? "bg-slate-900 dark:bg-white text-white dark:text-zinc-900 shadow-sm"
                          : "bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white"
                      }`}
                    >
                      <st.icon className="w-3.5 h-3.5" />
                      <span>{st.label}</span>
                    </button>
                  ))}
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    fetchLeads(1, pagination.limit, activeStage, searchQuery);
                  }}
                  className="flex items-center gap-2"
                >
                  <div className="relative w-full sm:w-64">
                    <MagnifyingGlassIcon className="w-4 h-4 absolute left-3 top-2.5 text-slate-400 dark:text-zinc-500" />
                    <input
                      type="text"
                      placeholder="Search name, phone, email..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="w-full pl-9 pr-3 py-2 rounded-xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 text-xs text-slate-900 dark:text-zinc-200 placeholder-slate-400 dark:placeholder-zinc-500 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                  <button
                    type="submit"
                    className="p-2 rounded-xl bg-slate-100 dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 text-slate-700 dark:text-zinc-300 hover:bg-slate-200 dark:hover:bg-zinc-800 transition"
                  >
                    <FunnelIcon className="w-4 h-4" />
                  </button>
                </form>
              </div>

              {/* Leads Table */}
              <div className="bg-white dark:bg-zinc-900/60 border border-slate-200 dark:border-zinc-800/80 rounded-2xl overflow-hidden shadow-sm">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 dark:bg-zinc-900 border-b border-slate-200 dark:border-zinc-800 text-slate-500 dark:text-zinc-400 font-semibold uppercase tracking-wider text-[11px]">
                      <tr>
                        <th className="py-3.5 px-4">Contact / Lead</th>
                        <th className="py-3.5 px-4">Channel & Status</th>
                        <th className="py-3.5 px-4">Stage</th>
                        <th className="py-3.5 px-4">Consent</th>
                        <th className="py-3.5 px-4 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-zinc-800/60">
                      {isLoadingLeads ? (
                        <tr>
                          <td colSpan={5} className="py-12 text-center text-slate-400 dark:text-zinc-500">
                            <ArrowPathIcon className="w-5 h-5 animate-spin mx-auto mb-2 text-indigo-500" />
                            Loading leads...
                          </td>
                        </tr>
                      ) : leads.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="py-12 text-center text-slate-400 dark:text-zinc-500">
                            No leads found for this stage or filter.
                          </td>
                        </tr>
                      ) : (
                        leads.map((lead) => (
                          <tr key={lead.id} className="hover:bg-slate-50/60 dark:hover:bg-zinc-800/30 transition">
                            <td className="py-3.5 px-4">
                              <div className="font-semibold text-slate-900 dark:text-zinc-100">
                                {lead.name || "Unnamed Lead"}
                              </div>
                              <div className="text-[11px] text-slate-500 dark:text-zinc-400 flex items-center gap-2 mt-0.5">
                                <span>📞 {lead.phone}</span>
                                {lead.email && <span>• ✉️ {lead.email}</span>}
                              </div>
                            </td>
                            <td className="py-3.5 px-4">
                              <div className="flex items-center gap-2">
                                <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wider ${
                                  lead.preferredChannel === "SMS"
                                    ? "bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20"
                                    : lead.preferredChannel === "EMAIL"
                                    ? "bg-sky-500/10 text-sky-600 dark:text-sky-400 border border-sky-500/20"
                                    : "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20"
                                }`}>
                                  {lead.preferredChannel || "WHATSAPP"}
                                </span>
                                <span className="text-[10px] text-slate-400 dark:text-zinc-500">
                                  {lead.automationStatus === "sent" ? "Delivered" : "Pending"}
                                </span>
                              </div>
                            </td>
                            <td className="py-3.5 px-4">
                              <span className={`px-2 py-0.5 rounded-md text-[11px] font-medium capitalize ${
                                lead.stage === "paid"
                                  ? "bg-emerald-500/10 text-emerald-500"
                                  : lead.stage === "interested"
                                  ? "bg-indigo-500/10 text-indigo-400"
                                  : lead.stage === "replied"
                                  ? "bg-amber-500/10 text-amber-400"
                                  : "bg-slate-100 dark:bg-zinc-800 text-slate-500 dark:text-zinc-400"
                              }`}>
                                {lead.stage}
                              </span>
                            </td>
                            <td className="py-3.5 px-4">
                              <span className="flex items-center gap-1 text-[11px] text-emerald-600 dark:text-emerald-400">
                                <ShieldCheckIcon className="w-3.5 h-3.5" />
                                {lead.consentStatus || "Opted-In"}
                              </span>
                            </td>
                            <td className="py-3.5 px-4 text-right">
                              <div className="flex items-center justify-end gap-1.5">
                                {/* Direct Send Button */}
                                <button
                                  onClick={() => openDirectSendForLead(lead)}
                                  className="px-2.5 py-1.5 rounded-xl bg-indigo-600/10 hover:bg-indigo-600/20 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20 font-medium transition cursor-pointer flex items-center gap-1"
                                  title="Send Message via API"
                                >
                                  <PaperAirplaneIcon className="w-3.5 h-3.5" />
                                  <span>Send</span>
                                </button>

                                {/* WhatsApp Web Manual Handoff Option */}
                                <button
                                  onClick={() => openManualWhatsAppHandoff(lead)}
                                  className="p-1.5 rounded-xl bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 transition cursor-pointer"
                                  title="Manual WhatsApp Web Handoff"
                                >
                                  <ChatBubbleLeftRightIcon className="w-3.5 h-3.5" />
                                </button>

                                {/* Convert to Consumer Profile */}
                                {lead.stage !== "paid" && (
                                  <button
                                    onClick={() => {
                                      setConvertingLead(lead);
                                      setConvertForm({
                                        name: lead.name || "",
                                        email: lead.email || "",
                                        phone: lead.phone || "",
                                        password: "",
                                        notes: `Onboarded from Lead (${lead.phone})`,
                                      });
                                    }}
                                    className="p-1.5 rounded-xl bg-slate-100 dark:bg-zinc-800 hover:bg-slate-200 dark:hover:bg-zinc-700 text-slate-600 dark:text-zinc-300 transition cursor-pointer"
                                    title="Convert to Consumer Account"
                                  >
                                    <ArrowRightOnRectangleIcon className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>

                {/* Pagination */}
                <div className="p-4 border-t border-slate-200 dark:border-zinc-800 flex items-center justify-between text-xs text-slate-500 dark:text-zinc-400">
                  <span>
                    Showing {leads.length} of {pagination.total} leads (Page {pagination.page} of {pagination.totalPages || 1})
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      disabled={pagination.page <= 1}
                      onClick={() => fetchLeads(pagination.page - 1)}
                      className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-zinc-800 disabled:opacity-30 hover:bg-slate-100 dark:hover:bg-zinc-800 cursor-pointer"
                    >
                      <ChevronLeftIcon className="w-3.5 h-3.5" />
                    </button>
                    <button
                      disabled={pagination.page >= pagination.totalPages}
                      onClick={() => fetchLeads(pagination.page + 1)}
                      className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-zinc-800 disabled:opacity-30 hover:bg-slate-100 dark:hover:bg-zinc-800 cursor-pointer"
                    >
                      <ChevronRightIcon className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ========================================================================= */}
          {/* TAB 2: AI CAMPAIGN STUDIO                                                 */}
          {/* ========================================================================= */}
          {activeTab === "ai-studio" && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Studio Prompt Form */}
              <div className="lg:col-span-5 space-y-4">
                <div className="bg-white dark:bg-zinc-900/60 border border-slate-200 dark:border-zinc-800 rounded-2xl p-5 shadow-sm space-y-4">
                  <div className="flex items-center gap-2">
                    <SparklesIcon className="w-5 h-5 text-indigo-500" />
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                      AI Campaign Generator
                    </h3>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1.5">
                      Campaign Objective
                    </label>
                    <textarea
                      rows={3}
                      value={aiPrompt}
                      onChange={(e) => setAiPrompt(e.target.value)}
                      placeholder="e.g. Introduce SalesmanPro websites to local retail shops with a 15-second demo video..."
                      className="w-full p-3 rounded-xl bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 text-xs text-slate-900 dark:text-zinc-100 placeholder-slate-400 dark:placeholder-zinc-500 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1">
                        Channel
                      </label>
                      <select
                        value={aiChannel}
                        onChange={(e) => setAiChannel(e.target.value as OutreachChannel)}
                        className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 text-xs text-slate-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      >
                        <option value="WHATSAPP">WhatsApp</option>
                        <option value="SMS">SMS (Text)</option>
                        <option value="EMAIL">Email</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1">
                        Target Audience
                      </label>
                      <select
                        value={aiAudience}
                        onChange={(e) => setAiAudience(e.target.value)}
                        className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 text-xs text-slate-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                      >
                        <option value="cold leads">Cold / Discovery Leads</option>
                        <option value="warm leads">Warm / Interested Leads</option>
                        <option value="all customers">Existing Customers</option>
                        <option value="inactive leads">Inactive Contacts</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1">
                      Tone of Voice
                    </label>
                    <input
                      type="text"
                      value={aiTone}
                      onChange={(e) => setAiTone(e.target.value)}
                      className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 text-xs text-slate-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>

                  <button
                    disabled={isGeneratingAi}
                    onClick={() => handleGenerateAiCopy()}
                    className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-xs font-semibold shadow-md shadow-indigo-600/20 transition cursor-pointer flex items-center justify-center gap-2"
                  >
                    {isGeneratingAi ? (
                      <>
                        <ArrowPathIcon className="w-4 h-4 animate-spin" />
                        Generating Tailored Content...
                      </>
                    ) : (
                      <>
                        <SparklesIcon className="w-4 h-4" />
                        Generate Campaign Copy
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* Studio Output Preview */}
              <div className="lg:col-span-7">
                <div className="bg-white dark:bg-zinc-900/60 border border-slate-200 dark:border-zinc-800 rounded-2xl p-5 shadow-sm space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                      <span>Live Channel Preview</span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-500/10 text-indigo-400 border border-indigo-500/20">
                        {aiChannel}
                      </span>
                    </h3>

                    {smsAnalysis && aiChannel === "SMS" && (
                      <div className="text-[11px] text-slate-500 dark:text-zinc-400 flex items-center gap-2">
                        <span>Characters: {smsAnalysis.characterCount}</span>
                        <span>•</span>
                        <span>Segments: {smsAnalysis.segmentCount}</span>
                        <span>•</span>
                        <span className="text-emerald-500 font-semibold">~KES {smsAnalysis.estimatedCostKes.toFixed(2)}</span>
                      </div>
                    )}
                  </div>

                  {generatedCopy ? (
                    <div className="space-y-4">
                      {generatedCopy.subject && (
                        <div className="p-3 rounded-xl bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 text-xs">
                          <span className="text-slate-400 dark:text-zinc-500 font-semibold uppercase text-[10px] block mb-1">
                            Subject Line
                          </span>
                          <span className="text-slate-900 dark:text-white font-medium">
                            {generatedCopy.subject}
                          </span>
                        </div>
                      )}

                      <div className="p-4 rounded-xl bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 text-xs space-y-2 whitespace-pre-wrap font-sans text-slate-800 dark:text-zinc-200">
                        {generatedCopy.body}
                      </div>

                      {generatedCopy.channelRecommendations && (
                        <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-600 dark:text-amber-400 text-xs">
                          💡 <strong>Recommendation:</strong> {generatedCopy.channelRecommendations}
                        </div>
                      )}

                      <div className="flex items-center gap-3 pt-2">
                        <button
                          disabled={isCreatingCampaign}
                          onClick={async () => {
                            setIsCreatingCampaign(true);
                            try {
                              const res = await fetch("/api/admin/outreach/campaigns", {
                                method: "POST",
                                headers: { "Content-Type": "application/json" },
                                body: JSON.stringify({
                                  name: generatedCopy.subject || `${aiChannel} Campaign (${new Date().toLocaleDateString()})`,
                                  channel: aiChannel,
                                  contentSubject: generatedCopy.subject,
                                  contentBody: generatedCopy.body,
                                  audienceFilter: { stage: aiAudience.includes("cold") ? "cold" : "all" },
                                }),
                              });
                              if (res.ok) {
                                showToast("Campaign created in Draft status!", "success");
                                setActiveTab("campaigns");
                                fetchCampaigns();
                              }
                            } catch {
                              showToast("Error saving campaign", "error");
                            } finally {
                              setIsCreatingCampaign(false);
                            }
                          }}
                          className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold shadow transition cursor-pointer"
                        >
                          Save as Campaign
                        </button>

                        <button
                          onClick={() => {
                            setDirectSendModal({
                              open: true,
                              channel: aiChannel,
                              recipient: "",
                              recipientName: "",
                              subject: generatedCopy.subject || "",
                              body: generatedCopy.body || "",
                            });
                          }}
                          className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-zinc-800 hover:bg-slate-200 dark:hover:bg-zinc-700 text-slate-700 dark:text-zinc-200 text-xs font-medium transition cursor-pointer"
                        >
                          Send as Direct Message
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="p-12 text-center text-slate-400 dark:text-zinc-500 text-xs border border-dashed border-slate-200 dark:border-zinc-800 rounded-xl">
                      Enter an objective on the left and click "Generate Campaign Copy" to preview tailored content.
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* ========================================================================= */}
          {/* TAB 3: CAMPAIGNS                                                          */}
          {/* ========================================================================= */}
          {activeTab === "campaigns" && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Marketing & Outreach Campaigns
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-zinc-400">
                    Durable server-side queue execution with pause, resume, and cancellation.
                  </p>
                </div>
                <button
                  onClick={() => setActiveTab("ai-studio")}
                  className="px-3 py-1.5 rounded-xl bg-indigo-600 text-white text-xs font-semibold shadow hover:bg-indigo-500 transition cursor-pointer flex items-center gap-1.5"
                >
                  <PlusIcon className="w-4 h-4" />
                  <span>New Campaign</span>
                </button>
              </div>

              <div className="bg-white dark:bg-zinc-900/60 border border-slate-200 dark:border-zinc-800 rounded-2xl overflow-hidden shadow-sm">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 dark:bg-zinc-900 border-b border-slate-200 dark:border-zinc-800 text-slate-500 dark:text-zinc-400 font-semibold uppercase text-[11px]">
                      <tr>
                        <th className="py-3 px-4">Campaign Name</th>
                        <th className="py-3 px-4">Channel</th>
                        <th className="py-3 px-4">Status</th>
                        <th className="py-3 px-4">Delivery Progress</th>
                        <th className="py-3 px-4 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-zinc-800/60">
                      {isLoadingCampaigns ? (
                        <tr>
                          <td colSpan={5} className="py-8 text-center text-slate-400">
                            Loading campaigns...
                          </td>
                        </tr>
                      ) : campaigns.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="py-8 text-center text-slate-400 dark:text-zinc-500">
                            No campaigns created yet. Use AI Studio to draft one!
                          </td>
                        </tr>
                      ) : (
                        campaigns.map((camp) => (
                          <tr key={camp.id} className="hover:bg-slate-50/60 dark:hover:bg-zinc-800/30 transition">
                            <td className="py-3 px-4 font-semibold text-slate-900 dark:text-zinc-100">
                              {camp.name}
                              <div className="text-[11px] font-normal text-slate-400 dark:text-zinc-500 line-clamp-1">
                                {camp.contentBody}
                              </div>
                            </td>
                            <td className="py-3 px-4">
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-indigo-500/10 text-indigo-400 border border-indigo-500/20">
                                {camp.channel}
                              </span>
                            </td>
                            <td className="py-3 px-4">
                              <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase ${
                                camp.status === "COMPLETED"
                                  ? "bg-emerald-500/10 text-emerald-400"
                                  : camp.status === "PROCESSING"
                                  ? "bg-indigo-500/10 text-indigo-400 animate-pulse"
                                  : camp.status === "PAUSED"
                                  ? "bg-amber-500/10 text-amber-400"
                                  : "bg-slate-100 dark:bg-zinc-800 text-slate-400"
                              }`}>
                                {camp.status}
                              </span>
                            </td>
                            <td className="py-3 px-4">
                              <div className="flex items-center gap-2 text-xs">
                                <span>{camp.sentCount} / {camp.totalRecipients} sent</span>
                                {camp.failedCount > 0 && (
                                  <span className="text-rose-400">({camp.failedCount} failed)</span>
                                )}
                              </div>
                            </td>
                            <td className="py-3 px-4 text-right">
                              <div className="flex items-center justify-end gap-1.5">
                                {camp.status === "DRAFT" && (
                                  <button
                                    onClick={() => handleCampaignAction(camp.id, "approve")}
                                    className="px-2.5 py-1 rounded-lg bg-emerald-600/10 hover:bg-emerald-600/20 text-emerald-400 border border-emerald-500/20 font-medium transition cursor-pointer"
                                  >
                                    Approve
                                  </button>
                                )}
                                {(camp.status === "APPROVED" || camp.status === "PAUSED") && (
                                  <button
                                    onClick={() => handleCampaignAction(camp.id, camp.status === "PAUSED" ? "resume" : "execute")}
                                    className="px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-medium transition cursor-pointer flex items-center gap-1"
                                  >
                                    <PlayIcon className="w-3 h-3" />
                                    <span>{camp.status === "PAUSED" ? "Resume" : "Execute"}</span>
                                  </button>
                                )}
                                {camp.status === "PROCESSING" && (
                                  <button
                                    onClick={() => handleCampaignAction(camp.id, "pause")}
                                    className="px-2.5 py-1 rounded-lg bg-amber-600/20 hover:bg-amber-600/30 text-amber-400 border border-amber-500/30 font-medium transition cursor-pointer flex items-center gap-1"
                                  >
                                    <PauseIcon className="w-3 h-3" />
                                    <span>Pause</span>
                                  </button>
                                )}
                                {camp.status !== "COMPLETED" && camp.status !== "CANCELLED" && (
                                  <button
                                    onClick={() => handleCampaignAction(camp.id, "cancel")}
                                    className="p-1 rounded-lg text-rose-400 hover:bg-rose-500/10 transition cursor-pointer"
                                    title="Cancel Campaign"
                                  >
                                    <XMarkIcon className="w-4 h-4" />
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* ========================================================================= */}
          {/* TAB 4: UNIFIED INBOX                                                      */}
          {/* ========================================================================= */}
          {activeTab === "inbox" && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Unified Communication Inbox
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-zinc-400">
                    Real-time message history and verified provider delivery logs.
                  </p>
                </div>

                <div className="flex items-center gap-1 bg-white dark:bg-zinc-900 p-1 rounded-xl border border-slate-200 dark:border-zinc-800 text-xs">
                  {["ALL", "WHATSAPP", "SMS", "EMAIL"].map((ch) => (
                    <button
                      key={ch}
                      onClick={() => {
                        setInboxChannelFilter(ch);
                        fetchInbox(ch);
                      }}
                      className={`px-2.5 py-1 rounded-lg transition cursor-pointer ${
                        inboxChannelFilter === ch
                          ? "bg-indigo-600 text-white font-semibold"
                          : "text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white"
                      }`}
                    >
                      {ch}
                    </button>
                  ))}
                </div>
              </div>

              <div className="bg-white dark:bg-zinc-900/60 border border-slate-200 dark:border-zinc-800 rounded-2xl overflow-hidden shadow-sm divide-y divide-slate-100 dark:divide-zinc-800/60">
                {isLoadingInbox ? (
                  <div className="p-12 text-center text-slate-400">Loading inbox...</div>
                ) : inboxLogs.length === 0 ? (
                  <div className="p-12 text-center text-slate-400 dark:text-zinc-500 text-xs">
                    No communication logs found for this filter.
                  </div>
                ) : (
                  inboxLogs.map((log) => (
                    <div key={log.id} className="p-4 hover:bg-slate-50/60 dark:hover:bg-zinc-800/30 transition flex items-start justify-between gap-4">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                            log.channel === "SMS"
                              ? "bg-amber-500/10 text-amber-500 border border-amber-500/20"
                              : log.channel === "EMAIL"
                              ? "bg-sky-500/10 text-sky-500 border border-sky-500/20"
                              : "bg-emerald-500/10 text-emerald-500 border border-emerald-500/20"
                          }`}>
                            {log.channel}
                          </span>
                          <span className="text-xs font-semibold text-slate-900 dark:text-zinc-100">
                            {log.recipientName || log.recipient}
                          </span>
                          <span className="text-[10px] text-slate-400 dark:text-zinc-500">
                            via {log.provider} • {new Date(log.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </span>
                        </div>
                        {log.contentSubject && (
                          <div className="text-xs font-medium text-slate-800 dark:text-zinc-300">
                            {log.contentSubject}
                          </div>
                        )}
                        <div className="text-xs text-slate-600 dark:text-zinc-400 line-clamp-2">
                          {log.contentBody}
                        </div>
                      </div>

                      <div className="text-right whitespace-nowrap">
                        <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase ${
                          log.status === "DELIVERED" || log.status === "READ"
                            ? "bg-emerald-500/10 text-emerald-400"
                            : log.status === "FAILED"
                            ? "bg-rose-500/10 text-rose-400"
                            : "bg-indigo-500/10 text-indigo-400"
                        }`}>
                          {log.status}
                        </span>
                        {log.costEstimate > 0 && (
                          <div className="text-[10px] text-slate-400 dark:text-zinc-500 mt-1">
                            ~KES {log.costEstimate.toFixed(2)}
                          </div>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* ========================================================================= */}
          {/* TAB 5: ANALYTICS & COSTS                                                  */}
          {/* ========================================================================= */}
          {activeTab === "overview" && (
            <div className="space-y-6">
              {analytics ? (
                <>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                    <div className="p-4 rounded-2xl bg-white dark:bg-zinc-900/60 border border-slate-200 dark:border-zinc-800">
                      <div className="text-xs text-slate-400 dark:text-zinc-500 font-medium">Delivery Rate</div>
                      <div className="text-xl font-bold text-slate-900 dark:text-white mt-1">
                        {analytics.deliveryRate}%
                      </div>
                      <div className="text-[11px] text-emerald-500 mt-0.5">
                        {analytics.deliveredCount} of {analytics.sentCount} confirmed
                      </div>
                    </div>

                    <div className="p-4 rounded-2xl bg-white dark:bg-zinc-900/60 border border-slate-200 dark:border-zinc-800">
                      <div className="text-xs text-slate-400 dark:text-zinc-500 font-medium">Customer Replies</div>
                      <div className="text-xl font-bold text-slate-900 dark:text-white mt-1">
                        {analytics.replyRate}%
                      </div>
                      <div className="text-[11px] text-indigo-400 mt-0.5">
                        {analytics.repliedCount} responses received
                      </div>
                    </div>

                    <div className="p-4 rounded-2xl bg-white dark:bg-zinc-900/60 border border-slate-200 dark:border-zinc-800">
                      <div className="text-xs text-slate-400 dark:text-zinc-500 font-medium">Gateway Spend</div>
                      <div className="text-xl font-bold text-slate-900 dark:text-white mt-1">
                        KES {analytics.totalCostEstimate.toFixed(2)}
                      </div>
                      <div className="text-[11px] text-slate-400 mt-0.5">
                        SMS & WhatsApp fees
                      </div>
                    </div>

                    <div className="p-4 rounded-2xl bg-white dark:bg-zinc-900/60 border border-slate-200 dark:border-zinc-800">
                      <div className="text-xs text-slate-400 dark:text-zinc-500 font-medium">AI Credits Used</div>
                      <div className="text-xl font-bold text-slate-900 dark:text-white mt-1">
                        {analytics.aiCreditsConsumed.toFixed(1)}
                      </div>
                      <div className="text-[11px] text-indigo-400 mt-0.5">
                        Content & optimization
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div className="p-4 rounded-2xl bg-white dark:bg-zinc-900/60 border border-slate-200 dark:border-zinc-800 space-y-2">
                      <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-white">
                        <span className="text-emerald-500">📲</span> WhatsApp Business
                      </div>
                      <div className="text-xs text-slate-600 dark:text-zinc-400">
                        <div>Sent: {analytics.byChannel.whatsapp.sent}</div>
                        <div>Delivered: {analytics.byChannel.whatsapp.delivered}</div>
                        <div>Read: {analytics.byChannel.whatsapp.read}</div>
                        <div>Failed: {analytics.byChannel.whatsapp.failed}</div>
                      </div>
                    </div>

                    <div className="p-4 rounded-2xl bg-white dark:bg-zinc-900/60 border border-slate-200 dark:border-zinc-800 space-y-2">
                      <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-white">
                        <span className="text-amber-500">💬</span> TextSMS Gateway
                      </div>
                      <div className="text-xs text-slate-600 dark:text-zinc-400">
                        <div>Sent: {analytics.byChannel.sms.sent}</div>
                        <div>Delivered: {analytics.byChannel.sms.delivered}</div>
                        <div>Failed: {analytics.byChannel.sms.failed}</div>
                      </div>
                    </div>

                    <div className="p-4 rounded-2xl bg-white dark:bg-zinc-900/60 border border-slate-200 dark:border-zinc-800 space-y-2">
                      <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-white">
                        <span className="text-sky-500">✉️</span> Email Services
                      </div>
                      <div className="text-xs text-slate-600 dark:text-zinc-400">
                        <div>Sent: {analytics.byChannel.email.sent}</div>
                        <div>Delivered: {analytics.byChannel.email.delivered}</div>
                        <div>Failed: {analytics.byChannel.email.failed}</div>
                      </div>
                    </div>
                  </div>
                </>
              ) : (
                <div className="p-12 text-center text-slate-400">
                  <ArrowPathIcon className="w-5 h-5 animate-spin mx-auto mb-2" />
                  Loading analytics...
                </div>
              )}
            </div>
          )}

          {/* ========================================================================= */}
          {/* TAB 6: SETTINGS & PROVIDERS                                               */}
          {/* ========================================================================= */}
          {activeTab === "settings" && (
            <div className="space-y-6">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Communication Gateways & Settings
                </h3>
                <p className="text-xs text-slate-500 dark:text-zinc-400">
                  Inspect provider connection health, update encrypted credentials, and test live delivery.
                </p>
              </div>

              {/* Provider Health Overview Cards */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {/* Email Provider Card */}
                <div className="p-5 rounded-2xl bg-white dark:bg-zinc-900/60 border border-slate-200 dark:border-zinc-800 space-y-3 shadow-sm">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                      <span>✉️</span> Email Delivery
                    </span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                      Active
                    </span>
                  </div>
                  <div className="text-xs text-slate-600 dark:text-zinc-400 space-y-1">
                    <div>Provider: <strong className="text-slate-800 dark:text-zinc-200">{settingsData?.email?.provider || "SMTP / Resend"}</strong></div>
                    <div>From: <span className="text-slate-700 dark:text-zinc-300">{settingsData?.email?.fromEmail || "Configured"}</span></div>
                    <div className="text-[11px] text-emerald-500 font-medium">✓ Multi-tenant DKIM & SPF Supported</div>
                  </div>
                </div>

                {/* WhatsApp Provider Card */}
                <div className="p-5 rounded-2xl bg-white dark:bg-zinc-900/60 border border-slate-200 dark:border-zinc-800 space-y-3 shadow-sm">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                      <span>📲</span> WhatsApp Cloud API
                    </span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                      v21.0
                    </span>
                  </div>
                  <div className="text-xs text-slate-600 dark:text-zinc-400 space-y-1">
                    <div>Business Phone: <strong className="text-slate-800 dark:text-zinc-200">{settingsData?.whatsapp?.phoneNumber || "Verified Gateway"}</strong></div>
                    <div>Account: <span className="text-slate-700 dark:text-zinc-300">{settingsData?.whatsapp?.displayName || "Meta Connected"}</span></div>
                    <div className="text-[11px] text-emerald-500 font-medium">✓ 24-hr Window & HSM Templates Ready</div>
                  </div>
                </div>

                {/* SMS Provider Card */}
                <div className="p-5 rounded-2xl bg-white dark:bg-zinc-900/60 border border-slate-200 dark:border-zinc-800 space-y-3 shadow-sm">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                      <span>💬</span> TextSMS Gateway
                    </span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                      Kenya Ready
                    </span>
                  </div>
                  <div className="text-xs text-slate-600 dark:text-zinc-400 space-y-1">
                    <div>Sender ID: <strong className="text-slate-800 dark:text-zinc-200">{settingsData?.sms?.senderId || "TEXTSMS"}</strong></div>
                    <div>API Key: <span className="text-slate-700 dark:text-zinc-300">{settingsData?.sms?.hasApiKey ? "•••••••• (Encrypted)" : "Not Configured"}</span></div>
                    <div className="text-[11px] text-emerald-500 font-medium">✓ GSM 7-bit Concatenation Active</div>
                  </div>
                </div>
              </div>

              {/* Settings Forms Grid */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* SMS Configuration Form */}
                <div className="p-5 rounded-2xl bg-white dark:bg-zinc-900/60 border border-slate-200 dark:border-zinc-800 space-y-4 shadow-sm">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-zinc-400 flex items-center gap-2">
                    <ShieldCheckIcon className="w-4 h-4 text-indigo-500" />
                    Configure SMS Gateway (TextSMS)
                  </h4>

                  <form onSubmit={handleSaveSms} className="space-y-3 text-xs">
                    <div>
                      <label className="block text-slate-600 dark:text-zinc-400 mb-1">Sender ID / Shortcode</label>
                      <input
                        type="text"
                        required
                        placeholder="e.g. TEXTSMS or your registered Sender ID"
                        value={smsForm.senderId}
                        onChange={(e) => setSmsForm({ ...smsForm, senderId: e.target.value })}
                        className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-slate-600 dark:text-zinc-400 mb-1">Partner ID</label>
                      <input
                        type="text"
                        placeholder="TextSMS Partner ID"
                        value={smsForm.partnerId}
                        onChange={(e) => setSmsForm({ ...smsForm, partnerId: e.target.value })}
                        className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-slate-600 dark:text-zinc-400 mb-1">API Key (AES-256 Encrypted on Save)</label>
                      <input
                        type="password"
                        placeholder="••••••••••••••••"
                        value={smsForm.apiKey}
                        onChange={(e) => setSmsForm({ ...smsForm, apiKey: e.target.value })}
                        className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-white"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={isSavingSms}
                      className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white font-semibold shadow transition cursor-pointer"
                    >
                      {isSavingSms ? "Saving..." : "Save SMS Credentials"}
                    </button>
                  </form>
                </div>

                {/* Live Connection Test Ping */}
                <div className="p-5 rounded-2xl bg-white dark:bg-zinc-900/60 border border-slate-200 dark:border-zinc-800 space-y-4 shadow-sm">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-zinc-400 flex items-center gap-2">
                    <BoltIcon className="w-4 h-4 text-emerald-500" />
                    Live Gateway Connection Test
                  </h4>
                  <p className="text-xs text-slate-500 dark:text-zinc-400">
                    Send a controlled verification message to your own phone or email to test delivery receipts.
                  </p>

                  <form onSubmit={handleSendTestPing} className="space-y-3 text-xs">
                    <div>
                      <label className="block text-slate-600 dark:text-zinc-400 mb-1">Channel to Test</label>
                      <select
                        value={testPingForm.testChannel}
                        onChange={(e) => setTestPingForm({ ...testPingForm, testChannel: e.target.value as OutreachChannel })}
                        className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-white"
                      >
                        <option value="WHATSAPP">WhatsApp (Meta Cloud API)</option>
                        <option value="SMS">SMS (TextSMS Kenya)</option>
                        <option value="EMAIL">Email (Verified SMTP / Resend)</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-slate-600 dark:text-zinc-400 mb-1">
                        Test Destination {testPingForm.testChannel === "EMAIL" ? "(Email Address)" : "(Phone: +254...)"}
                      </label>
                      <input
                        type="text"
                        required
                        placeholder={testPingForm.testChannel === "EMAIL" ? "admin@yourstore.com" : "+254712345678"}
                        value={testPingForm.testRecipient}
                        onChange={(e) => setTestPingForm({ ...testPingForm, testRecipient: e.target.value })}
                        className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-white"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={isSendingTestPing}
                      className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-semibold shadow transition cursor-pointer flex items-center justify-center gap-2"
                    >
                      {isSendingTestPing ? (
                        <>
                          <ArrowPathIcon className="w-4 h-4 animate-spin" />
                          Testing Gateway...
                        </>
                      ) : (
                        <>
                          <PaperAirplaneIcon className="w-4 h-4" />
                          Dispatch Verification Ping
                        </>
                      )}
                    </button>
                  </form>
                </div>
              </div>
            </div>
          )}

        </main>

        {/* Modal: Add Lead */}
        {isAddLeadOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
            <div className="bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-3xl p-6 w-full max-w-md shadow-2xl space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">Add New Lead</h3>
                <button onClick={() => setIsAddLeadOpen(false)} className="text-slate-400 hover:text-white">
                  <XMarkIcon className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleCreateLead} className="space-y-3 text-xs">
                <div>
                  <label className="block text-slate-600 dark:text-zinc-400 mb-1">Full Name</label>
                  <input
                    type="text"
                    required
                    value={newLeadForm.name}
                    onChange={(e) => setNewLeadForm({ ...newLeadForm, name: e.target.value })}
                    className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 dark:text-zinc-400 mb-1">Phone Number (Kenyan or Int'l)</label>
                  <input
                    type="text"
                    required
                    placeholder="+2547XXXXXXXX"
                    value={newLeadForm.phone}
                    onChange={(e) => setNewLeadForm({ ...newLeadForm, phone: e.target.value })}
                    className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 dark:text-zinc-400 mb-1">Email (Optional)</label>
                  <input
                    type="email"
                    value={newLeadForm.email}
                    onChange={(e) => setNewLeadForm({ ...newLeadForm, email: e.target.value })}
                    className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 dark:text-zinc-400 mb-1">Preferred Channel</label>
                  <select
                    value={newLeadForm.preferredChannel}
                    onChange={(e) => setNewLeadForm({ ...newLeadForm, preferredChannel: e.target.value as OutreachChannel })}
                    className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-white"
                  >
                    <option value="WHATSAPP">WhatsApp</option>
                    <option value="SMS">SMS</option>
                    <option value="EMAIL">Email</option>
                  </select>
                </div>
                <div className="pt-2">
                  <button
                    type="submit"
                    disabled={isSubmittingLead}
                    className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold transition"
                  >
                    {isSubmittingLead ? "Creating..." : "Save Lead"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Modal: Direct Send Composer */}
        {directSendModal.open && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
            <div className="bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-3xl p-6 w-full max-w-lg shadow-2xl space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <span>Send Direct Message</span>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-500/10 text-indigo-400 border border-indigo-500/20">
                    {directSendModal.channel}
                  </span>
                </h3>
                <button
                  onClick={() => setDirectSendModal((prev) => ({ ...prev, open: false }))}
                  className="text-slate-400 hover:text-white"
                >
                  <XMarkIcon className="w-5 h-5" />
                </button>
              </div>

              <div className="space-y-3 text-xs">
                <div>
                  <label className="block text-slate-600 dark:text-zinc-400 mb-1">Channel</label>
                  <select
                    value={directSendModal.channel}
                    onChange={(e) =>
                      setDirectSendModal((prev) => ({
                        ...prev,
                        channel: e.target.value as OutreachChannel,
                      }))
                    }
                    className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-white"
                  >
                    <option value="WHATSAPP">WhatsApp (Meta Cloud API)</option>
                    <option value="SMS">SMS (TextSMS Gateway)</option>
                    <option value="EMAIL">Email</option>
                  </select>
                </div>

                <div>
                  <label className="block text-slate-600 dark:text-zinc-400 mb-1">
                    Recipient {directSendModal.channel === "EMAIL" ? "(Email Address)" : "(Phone Number)"}
                  </label>
                  <input
                    type="text"
                    value={directSendModal.recipient}
                    onChange={(e) => setDirectSendModal((prev) => ({ ...prev, recipient: e.target.value }))}
                    className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-white"
                  />
                </div>

                {directSendModal.channel === "EMAIL" && (
                  <div>
                    <label className="block text-slate-600 dark:text-zinc-400 mb-1">Email Subject</label>
                    <input
                      type="text"
                      value={directSendModal.subject}
                      onChange={(e) => setDirectSendModal((prev) => ({ ...prev, subject: e.target.value }))}
                      className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-white"
                    />
                  </div>
                )}

                <div>
                  <label className="block text-slate-600 dark:text-zinc-400 mb-1">Message Content</label>
                  <textarea
                    rows={4}
                    value={directSendModal.body}
                    onChange={(e) => setDirectSendModal((prev) => ({ ...prev, body: e.target.value }))}
                    className="w-full p-3 rounded-xl bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-white"
                  />
                </div>

                <div className="pt-2 flex items-center justify-end gap-2">
                  <button
                    onClick={() => setDirectSendModal((prev) => ({ ...prev, open: false }))}
                    className="px-4 py-2 rounded-xl border border-slate-200 dark:border-zinc-800 text-slate-600 dark:text-zinc-300 font-medium hover:bg-slate-100 dark:hover:bg-zinc-800"
                  >
                    Cancel
                  </button>
                  <button
                    disabled={isSendingDirect}
                    onClick={handleSendDirectMessage}
                    className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white font-semibold flex items-center gap-1.5 shadow"
                  >
                    {isSendingDirect ? <ArrowPathIcon className="w-4 h-4 animate-spin" /> : <PaperAirplaneIcon className="w-4 h-4" />}
                    <span>Dispatch Message</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Modal: Convert to Consumer Profile */}
        {convertingLead && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
            <div className="bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-3xl p-6 w-full max-w-md shadow-2xl space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">Convert Lead to Customer</h3>
                <button onClick={() => setConvertingLead(null)} className="text-slate-400 hover:text-white">
                  <XMarkIcon className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleConvertLead} className="space-y-3 text-xs">
                <div>
                  <label className="block text-slate-600 dark:text-zinc-400 mb-1">Customer Name</label>
                  <input
                    type="text"
                    required
                    value={convertForm.name}
                    onChange={(e) => setConvertForm({ ...convertForm, name: e.target.value })}
                    className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 dark:text-zinc-400 mb-1">Account Email (Required)</label>
                  <input
                    type="email"
                    required
                    value={convertForm.email}
                    onChange={(e) => setConvertForm({ ...convertForm, email: e.target.value })}
                    className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 dark:text-zinc-400 mb-1">Phone</label>
                  <input
                    type="text"
                    value={convertForm.phone}
                    onChange={(e) => setConvertForm({ ...convertForm, phone: e.target.value })}
                    className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-white"
                  />
                </div>
                <div className="pt-2">
                  <button
                    type="submit"
                    disabled={isSubmittingConvert}
                    className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold transition"
                  >
                    {isSubmittingConvert ? "Converting..." : "Confirm Onboarding"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

      </div>
    </div>
  );
}
