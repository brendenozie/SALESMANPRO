"use client";

import React, { useState, useEffect, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  CurrencyDollarIcon,
  ClockIcon,
  CheckCircleIcon,
  ExclamationTriangleIcon,
  ArrowPathIcon,
  PlusIcon,
  MagnifyingGlassIcon,
  ClipboardDocumentListIcon,
  PrinterIcon,
  XMarkIcon,
  DocumentArrowDownIcon,
  TrashIcon,
  SparklesIcon,
  BanknotesIcon,
  UserIcon,
  EnvelopeIcon,
  PhoneIcon,
  CalendarIcon,
  DocumentCheckIcon,
  ShareIcon,
  ChatBubbleLeftRightIcon,
  PencilSquareIcon,
  UserPlusIcon,
  BuildingStorefrontIcon,
  ShoppingBagIcon,
  TagIcon,
  EyeIcon,
  CheckBadgeIcon,
  ArrowTrendingUpIcon,
  AdjustmentsHorizontalIcon,
} from "@heroicons/react/24/outline";
import { DocumentType } from "@/lib/documents/types";
import DocumentPdfPreviewModal from "@/components/documents/DocumentPdfPreviewModal";
import {
  executeUnifiedPrint,
  NormalizedPrintPayload,
  renderA4CommercialDocumentHtml,
  resolvePrinterAssignment,
} from "@/lib/printing/unifiedPrintClient";

interface InvoicingClientProps {
  companyId: string;
  companySlug: string;
  currency: string;
  companyName: string;
}

export default function InvoicingClient({
  companyId,
  companySlug,
  currency,
  companyName,
}: InvoicingClientProps) {
  // Inherit global theme from documentElement
  const [isDarkMode, setIsDarkMode] = useState(false);

  useEffect(() => {
    const syncTheme = () => setIsDarkMode(document.documentElement.classList.contains("dark"));
    syncTheme();
    const observer = new MutationObserver(syncTheme);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    return () => observer.disconnect();
  }, []);

  // Data states
  const [invoices, setInvoices] = useState<any[]>([]);
  const [metrics, setMetrics] = useState({ totalBilled: 0, totalOutstanding: 0, totalPaid: 0 });
  const [loading, setLoading] = useState(true);
  const [filterStatus, setFilterStatus] = useState("All");
  const [search, setSearch] = useState("");

  // Modals & Slide-Over Inspector
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isViewDrawerOpen, setIsViewDrawerOpen] = useState(false);
  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false);
  const [selectedInvoice, setSelectedInvoice] = useState<any>(null);
  const [previewInvoice, setPreviewInvoice] = useState<any | null>(null);

  // Sharing states (WhatsApp / Email multi-channel & bulk dispatch)
  const [isShareModalOpen, setIsShareModalOpen] = useState(false);
  const [shareTargetMode, setShareTargetMode] = useState<"ALL" | "UNPAID" | "SINGLE">("ALL");
  const [targetInvoiceForShare, setTargetInvoiceForShare] = useState<any>(null);
  const [shareChannel, setShareChannel] = useState<"WHATSAPP" | "EMAIL" | "BOTH">("BOTH");
  const [customShareMessage, setCustomShareMessage] = useState("");
  const [isSharing, setIsSharing] = useState(false);
  const [shareFeedback, setShareFeedback] = useState<string | null>(null);

  // Contact autocomplete & registration states
  const [contactResults, setContactResults] = useState<any[]>([]);
  const [isSearchingContacts, setIsSearchingContacts] = useState(false);
  const [showContactDropdown, setShowContactDropdown] = useState(false);
  const [isRegisteringContact, setIsRegisteringContact] = useState(false);

  // Edit modal contact autocomplete states
  const [editContactResults, setEditContactResults] = useState<any[]>([]);
  const [isSearchingEditContacts, setIsSearchingEditContacts] = useState(false);
  const [showEditContactDropdown, setShowEditContactDropdown] = useState(false);

  // Quick Customer Registration Modal state
  const [isNewCustomerModalOpen, setIsNewCustomerModalOpen] = useState(false);
  const [newCustomerTarget, setNewCustomerTarget] = useState<"CREATE" | "EDIT">("CREATE");
  const [newCustomerForm, setNewCustomerForm] = useState({ name: "", email: "", phone: "" });
  const [isSubmittingNewCustomer, setIsSubmittingNewCustomer] = useState(false);

  // Product Catalog / Marketplace Selector Modal states
  const [isProductPickerOpen, setIsProductPickerOpen] = useState(false);
  const [productPickerTarget, setProductPickerTarget] = useState<"CREATE" | "EDIT">("CREATE");
  const [targetItemIndex, setTargetItemIndex] = useState<number | null>(null);
  const [productSearch, setProductSearch] = useState("");
  const [catalogTab, setCatalogTab] = useState<"ALL" | "PRODUCTS" | "LISTINGS">("ALL");
  const [productsList, setProductsList] = useState<any[]>([]);
  const [isLoadingProducts, setIsLoadingProducts] = useState(false);

  // AI Auto-Fill states
  const [isAiOpen, setIsAiOpen] = useState(false);
  const [aiPrompt, setAiPrompt] = useState("");
  const [isAiGenerating, setIsAiGenerating] = useState(false);
  const [aiFeedback, setAiFeedback] = useState<string | null>(null);

  // In-place Invoice Editing states
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [editingInvoiceId, setEditingInvoiceId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState({
    customerName: "",
    customerEmail: "",
    customerPhone: "",
    clientId: "",
    consumerId: "",
    dueDate: "",
    notes: "",
    terms: "",
    status: "PENDING",
    items: [
      { description: "", quantity: 1, unitPrice: 0, taxRate: 16, discount: 0, productId: "", marketplaceListingId: "" },
    ],
  });
  const [isSubmittingEdit, setIsSubmittingEdit] = useState(false);

  // New Invoice form
  const [form, setForm] = useState({
    customerName: "",
    customerEmail: "",
    customerPhone: "",
    clientId: "",
    consumerId: "",
    dueDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
    notes: "",
    terms: "Payment due within 30 days of invoice date.",
    items: [
      { description: "", quantity: 1, unitPrice: 0, taxRate: 16, discount: 0, productId: "", marketplaceListingId: "" },
    ],
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isHardwarePrinting, setIsHardwarePrinting] = useState(false);
  const [hardwarePrintSuccess, setHardwarePrintSuccess] = useState(false);

  // Direct Hardware Print for Invoices via Unified Print Client
  const handleDirectHardwarePrint = async (inv: any) => {
    if (!inv) return;
    setIsHardwarePrinting(true);
    setHardwarePrintSuccess(false);
    try {
      const assignment = await resolvePrinterAssignment(companyId, "CUSTOMER_INVOICE");
      const payload: NormalizedPrintPayload = {
        jobId: `inv_${inv.id}_${Date.now()}`,
        actionKey: "CUSTOMER_INVOICE",
        documentType: "CUSTOMER_INVOICE",
        documentId: inv.invoiceNumber || inv.id,
        companyId,
        createdAt: new Date().toISOString(),
        isReprint: false,
        reprintCount: 0,
        targetPrinterId: assignment?.printerId || undefined,
        document: {
          number: inv.invoiceNumber || `INV-${inv.id}`,
          date: new Date(inv.issueDate || Date.now()).toLocaleDateString(),
          customer: {
            name: inv.customerName,
            email: inv.customerEmail,
            phone: inv.customerPhone,
          },
          items: (inv.items || []).map((it: any) => ({
            name: it.description,
            quantity: Number(it.quantity) || 1,
            price: Number(it.unitPrice) || 0,
            total: Number(it.totalPrice) || (Number(it.quantity) || 1) * (Number(it.unitPrice) || 0),
          })),
          totals: {
            subtotal: Number(inv.subtotal || inv.amount) || 0,
            tax: Number(inv.taxAmount) || 0,
            total: Number(inv.amount) || 0,
            paid: Number(inv.amountPaid) || 0,
            balance: Number(inv.balanceDue ?? inv.amountDue) || 0,
            currency: currency || "KES",
          },
          footer: "Thank you for your business!",
        },
      };

      const htmlContent = renderA4CommercialDocumentHtml(payload, {
        companyName,
      });

      const res = await executeUnifiedPrint(payload, htmlContent);
      if (res.success) {
        setHardwarePrintSuccess(true);
        setTimeout(() => setHardwarePrintSuccess(false), 3000);
      }
    } catch (err) {
      console.error("[InvoicingClient] Hardware print failed:", err);
    } finally {
      setIsHardwarePrinting(false);
    }
  };

  // Payment form
  const [paymentForm, setPaymentForm] = useState({
    amountPaid: "",
    paymentMethod: "MPESA",
    reference: "",
  });
  const [isSubmittingPayment, setIsSubmittingPayment] = useState(false);

  // Fetch invoices from API
  const fetchInvoices = async () => {
    try {
      setLoading(true);
      const params = new URLSearchParams({ companyId });
      if (filterStatus !== "All") params.append("status", filterStatus);
      if (search) params.append("search", search);

      const res = await fetch(`/api/admin/invoices?${params.toString()}`);
      const json = await res.json();
      if (json.success) {
        const fetched = json.data.invoices || [];
        setInvoices(fetched);
        if (selectedInvoice) {
          const updated = fetched.find((i: any) => i.id === selectedInvoice.id);
          if (updated) setSelectedInvoice(updated);
        }
        if (json.data.metrics) {
          setMetrics(json.data.metrics);
        }
      }
    } catch (err) {
      console.error("Fetch invoices error:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchInvoices();
  }, [companyId, filterStatus]);

  // Unified Catalog Fetcher (Products + Marketplace Listings / Services)
  const extractImageUrl = (images: any): string | null => {
    if (!Array.isArray(images) || images.length === 0) return null;
    const first = images[0];
    if (typeof first === "string") return first;
    return first?.url || null;
  };

  const fetchProductsCatalog = async (searchQuery: string = "") => {
    try {
      setIsLoadingProducts(true);
      const q = searchQuery.trim();
      const prodParams = new URLSearchParams({ companyId, limit: "50" });
      const listingParams = new URLSearchParams({ companyId, limit: "50" });
      if (q) {
        prodParams.append("search", q);
        listingParams.append("search", q);
      }

      const [prodRes, listingRes] = await Promise.allSettled([
        fetch(`/api/admin/products?${prodParams.toString()}`),
        fetch(`/api/admin/my-market-place?${listingParams.toString()}`),
      ]);

      const unified: any[] = [];
      const productIndexById = new Map<string, number>();

      if (prodRes.status === "fulfilled" && prodRes.value.ok) {
        const json = await prodRes.value.json().catch(() => null);
        const products = json?.data?.products || [];
        for (const p of products) {
          const item = {
            id: `prod-${p.id}`,
            source: "PRODUCT" as const,
            productId: p.id,
            marketplaceListingId: p.marketplaceListing?.id || null,
            name: p.name || "Untitled Product",
            sku: p.sku || "",
            description: p.description || "",
            categoryName: p.category?.name || p.productCategory?.name || "",
            sellingPrice: Number(p.sellingPrice) || 0,
            discount: Number(p.discount) || 0,
            imageUrl: extractImageUrl(p.images),
          };
          productIndexById.set(p.id, unified.length);
          unified.push(item);
        }
      }

      if (listingRes.status === "fulfilled" && listingRes.value.ok) {
        const json = await listingRes.value.json().catch(() => null);
        const listings = json?.data?.results || json?.results || [];
        for (const l of listings) {
          if (l.productId && productIndexById.has(l.productId)) {
            const idx = productIndexById.get(l.productId)!;
            if (!unified[idx].marketplaceListingId) {
              unified[idx].marketplaceListingId = l.id;
            }
            continue;
          }
          unified.push({
            id: `listing-${l.id}`,
            source: "LISTING" as const,
            productId: l.productId || null,
            marketplaceListingId: l.id,
            name: l.name || "Untitled Service / Listing",
            sku: l.sku || "",
            description: l.description || "",
            categoryName:
              l.productCategory?.name ||
              l.subCategoryName ||
              (typeof l.category === "string" ? l.category : l.category?.displayName || l.category?.name) ||
              "",
            sellingPrice: Number(l.finalPrice ?? l.sellingPrice) || 0,
            discount: Number(l.discount) || 0,
            imageUrl: extractImageUrl(l.images),
          });
        }
      }

      setProductsList(unified);
    } catch (err) {
      console.error("Failed to load catalog:", err);
    } finally {
      setIsLoadingProducts(false);
    }
  };

  const filteredCatalogList = useMemo(() => {
    if (catalogTab === "PRODUCTS") return productsList.filter((i) => i.source === "PRODUCT");
    if (catalogTab === "LISTINGS") return productsList.filter((i) => i.source === "LISTING");
    return productsList;
  }, [productsList, catalogTab]);

  const handleOpenProductPicker = (target: "CREATE" | "EDIT", itemIndex: number | null = null) => {
    setProductPickerTarget(target);
    setTargetItemIndex(itemIndex);
    setIsProductPickerOpen(true);
    setProductSearch("");
    setCatalogTab("ALL");
    fetchProductsCatalog("");
  };

  const handleSelectProduct = (product: any) => {
    const defaultDiscount = Number(product.discount) || 0;
    const defaultPrice = Number(product.sellingPrice) || 0;
    const desc = product.sku ? `${product.name} [${product.sku}]` : product.name;
    const resolvedProductId = product.productId || (product.source === "PRODUCT" ? product.id : "") || "";
    const resolvedListingId = product.marketplaceListingId || product.marketplaceListing?.id || null;

    const updater = (prev: any) => {
      const items = [...prev.items];
      const newEntry = {
        description: desc,
        quantity: 1,
        unitPrice: defaultPrice,
        taxRate: 16,
        discount: defaultDiscount,
        productId: resolvedProductId,
        marketplaceListingId: resolvedListingId,
      };

      if (targetItemIndex !== null && items[targetItemIndex]) {
        items[targetItemIndex] = {
          ...items[targetItemIndex],
          description: desc,
          unitPrice: defaultPrice,
          discount: defaultDiscount,
          productId: resolvedProductId,
          marketplaceListingId: resolvedListingId,
        };
      } else if (items.length === 1 && !items[0].description.trim() && Number(items[0].unitPrice) === 0) {
        items[0] = newEntry;
      } else {
        items.push(newEntry);
      }
      return { ...prev, items };
    };

    if (productPickerTarget === "CREATE") {
      setForm(updater);
    } else {
      setEditForm(updater);
    }
    setIsProductPickerOpen(false);
  };

  // Quick Customer Registration handler
  const handleSaveNewCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCustomerForm.name.trim()) return;
    try {
      setIsSubmittingNewCustomer(true);
      const res = await fetch("/api/admin/contacts/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyId,
          name: newCustomerForm.name.trim(),
          email: newCustomerForm.email.trim() || undefined,
          phone: newCustomerForm.phone.trim() || undefined,
        }),
      });
      const json = await res.json();
      if (json.success && (json.data || json.contact)) {
        const contact = json.contact || json.data;
        if (newCustomerTarget === "CREATE") {
          setForm((prev) => ({
            ...prev,
            customerName: contact.name,
            customerEmail: contact.email || prev.customerEmail,
            customerPhone: contact.phone || prev.customerPhone,
            clientId: contact.clientId || contact.id || "",
            consumerId: "",
          }));
        } else {
          setEditForm((prev) => ({
            ...prev,
            customerName: contact.name,
            customerEmail: contact.email || prev.customerEmail,
            customerPhone: contact.phone || prev.customerPhone,
            clientId: contact.clientId || contact.id || "",
            consumerId: "",
          }));
        }
        setIsNewCustomerModalOpen(false);
        setNewCustomerForm({ name: "", email: "", phone: "" });
      } else {
        alert(json.error || "Failed to register customer");
      }
    } catch (err: any) {
      alert(err.message || "Failed to save customer");
    } finally {
      setIsSubmittingNewCustomer(false);
    }
  };

  // Line item handlers (Create)
  const handleAddItem = () => {
    setForm({
      ...form,
      items: [
        ...form.items,
        { description: "", quantity: 1, unitPrice: 0, taxRate: 16, discount: 0, productId: "", marketplaceListingId: "" },
      ],
    });
  };

  const handleRemoveItem = (index: number) => {
    if (form.items.length <= 1) return;
    const newItems = [...form.items];
    newItems.splice(index, 1);
    setForm({ ...form, items: newItems });
  };

  const handleItemChange = (index: number, field: string, value: any) => {
    const newItems = [...form.items];
    newItems[index] = { ...newItems[index], [field]: value };
    setForm({ ...form, items: newItems });
  };

  // Compute live totals (Create)
  const computedTotals = useMemo(() => {
    return form.items.reduce(
      (acc, it) => {
        const gross = (Number(it.quantity) || 1) * (Number(it.unitPrice) || 0);
        const discount = gross * ((Number(it.discount) || 0) / 100);
        const net = gross - discount;
        const tax = net * ((Number(it.taxRate) || 0) / 100);
        acc.gross += gross;
        acc.discount += discount;
        acc.subtotal += net;
        acc.tax += tax;
        acc.total += net + tax;
        return acc;
      },
      { gross: 0, discount: 0, subtotal: 0, tax: 0, total: 0 }
    );
  }, [form.items]);

  // Submit invoice creation
  const handleCreateInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.customerName.trim()) {
      alert("Customer name is required.");
      return;
    }
    if (form.items.some((it) => !it.description.trim() || Number(it.unitPrice) <= 0)) {
      alert("Please ensure all items have a description and valid price.");
      return;
    }

    try {
      setIsSubmitting(true);
      const res = await fetch("/api/admin/invoices", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          companyId,
          currency,
        }),
      });
      const json = await res.json();
      if (json.success) {
        setIsCreateModalOpen(false);
        setForm({
          customerName: "",
          customerEmail: "",
          customerPhone: "",
          clientId: "",
          consumerId: "",
          dueDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
          notes: "",
          terms: "Payment due within 30 days of invoice date.",
          items: [{ description: "", quantity: 1, unitPrice: 0, taxRate: 16, discount: 0, productId: "", marketplaceListingId: "" }],
        });
        fetchInvoices();
      } else {
        alert(json.error || "Failed to create invoice");
      }
    } catch (err: any) {
      alert(err.message || "Failed to create invoice");
    } finally {
      setIsSubmitting(false);
    }
  };

  // Compute live totals (Edit)
  const computedEditTotals = useMemo(() => {
    return editForm.items.reduce(
      (acc, it) => {
        const gross = (Number(it.quantity) || 1) * (Number(it.unitPrice) || 0);
        const discount = gross * ((Number(it.discount) || 0) / 100);
        const net = gross - discount;
        const tax = net * ((Number(it.taxRate) || 0) / 100);
        acc.gross += gross;
        acc.discount += discount;
        acc.subtotal += net;
        acc.tax += tax;
        acc.total += net + tax;
        return acc;
      },
      { gross: 0, discount: 0, subtotal: 0, tax: 0, total: 0 }
    );
  }, [editForm.items]);

  // Search existing clients & consumers
  const searchContacts = async (query: string) => {
    try {
      setIsSearchingContacts(true);
      const res = await fetch(
        `/api/admin/contacts/search?companyId=${encodeURIComponent(companyId)}&query=${encodeURIComponent(query)}`
      );
      const json = await res.json();
      if (json.success) {
        setContactResults(json.data || json.contacts || []);
      }
    } catch (e) {
      console.error("Error searching contacts:", e);
    } finally {
      setIsSearchingContacts(false);
    }
  };

  const searchEditContacts = async (query: string) => {
    try {
      setIsSearchingEditContacts(true);
      const res = await fetch(
        `/api/admin/contacts/search?companyId=${encodeURIComponent(companyId)}&query=${encodeURIComponent(query)}`
      );
      const json = await res.json();
      if (json.success) {
        setEditContactResults(json.data || json.contacts || []);
      }
    } catch (e) {
      console.error("Error searching edit contacts:", e);
    } finally {
      setIsSearchingEditContacts(false);
    }
  };

  // Register brand-new client in database on the fly
  const handleRegisterContact = async (name: string, email?: string, phone?: string) => {
    try {
      setIsRegisteringContact(true);
      const res = await fetch("/api/admin/contacts/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ companyId, name, email, phone }),
      });
      const json = await res.json();
      if (json.success && json.data) {
        return json.data;
      }
    } catch (e) {
      console.error("Error registering contact:", e);
    } finally {
      setIsRegisteringContact(false);
    }
    return null;
  };

  // AI Auto-Fill handler
  const handleAiAutoFill = async (target: "CREATE" | "EDIT") => {
    if (!aiPrompt.trim()) return;
    try {
      setIsAiGenerating(true);
      setAiFeedback(null);
      const res = await fetch("/api/documents/ai-populate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: aiPrompt,
          documentType: "INVOICE",
          currency,
          companyId,
        }),
      });
      const json = await res.json();
      if (json.success && json.data) {
        const data = json.data;
        const applyAiData = (prev: any) => ({
          ...prev,
          customerName: data.customerName || prev.customerName,
          customerEmail: data.customerEmail || prev.customerEmail,
          customerPhone: data.customerPhone || prev.customerPhone,
          dueDate: data.dueDate || prev.dueDate,
          terms: data.terms || prev.terms,
          notes: data.notes || prev.notes,
          items: data.items && data.items.length > 0 ? data.items : prev.items,
        });

        if (target === "CREATE") {
          setForm(applyAiData);
        } else {
          setEditForm(applyAiData);
        }
        setAiFeedback(`Populated via ${json.source || "AI Assistant"}! Review details below.`);
        setTimeout(() => {
          setIsAiOpen(false);
          setAiFeedback(null);
        }, 2200);
      } else {
        setAiFeedback(json.error || "Failed to generate document details");
      }
    } catch (e: any) {
      setAiFeedback(e.message || "Failed to call AI assistant");
    } finally {
      setIsAiGenerating(false);
    }
  };

  // Open Edit Invoice modal
  const handleOpenEditModal = (inv: any) => {
    setEditingInvoiceId(inv.id);
    setEditForm({
      customerName: inv.customerName || "",
      customerEmail: inv.customerEmail || "",
      customerPhone: inv.customerPhone || "",
      clientId: inv.clientId || "",
      consumerId: inv.consumerId || "",
      dueDate: inv.dueDate ? new Date(inv.dueDate).toISOString().slice(0, 10) : "",
      notes: inv.notes || "",
      terms: inv.terms || "",
      status: inv.status || "PENDING",
      items:
        inv.items && inv.items.length > 0
          ? inv.items.map((it: any) => ({
            description: it.description,
            quantity: it.quantity,
            unitPrice: it.unitPrice,
            taxRate: it.taxRate || 0,
            discount: it.discount || 0,
            productId: it.productId || "",
            marketplaceListingId: it.marketplaceListingId || "",
          }))
          : [{ description: "", quantity: 1, unitPrice: 0, taxRate: 16, discount: 0, productId: "", marketplaceListingId: "" }],
    });
    setIsEditModalOpen(true);
  };

  const handleEditAddItem = () => {
    setEditForm((prev) => ({
      ...prev,
      items: [
        ...prev.items,
        { description: "", quantity: 1, unitPrice: 0, taxRate: 16, discount: 0, productId: "", marketplaceListingId: "" },
      ],
    }));
  };

  const handleEditRemoveItem = (index: number) => {
    if (editForm.items.length <= 1) return;
    setEditForm((prev) => {
      const newItems = [...prev.items];
      newItems.splice(index, 1);
      return { ...prev, items: newItems };
    });
  };

  const handleEditItemChange = (index: number, field: string, value: any) => {
    setEditForm((prev) => {
      const newItems = [...prev.items];
      newItems[index] = { ...newItems[index], [field]: value };
      return { ...prev, items: newItems };
    });
  };

  // Submit in-place invoice edit
  const handleSaveEditInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingInvoiceId) return;
    if (!editForm.customerName.trim()) {
      alert("Customer name is required.");
      return;
    }
    if (editForm.items.some((it) => !it.description.trim() || Number(it.unitPrice) <= 0)) {
      alert("Please ensure all items have a description and valid price.");
      return;
    }

    try {
      setIsSubmittingEdit(true);
      const res = await fetch(`/api/admin/invoices/${editingInvoiceId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(editForm),
      });
      const json = await res.json();
      if (json.success) {
        setIsEditModalOpen(false);
        setEditingInvoiceId(null);
        fetchInvoices();
      } else {
        alert(json.error || "Failed to save invoice changes");
      }
    } catch (err: any) {
      alert(err.message || "Failed to save invoice changes");
    } finally {
      setIsSubmittingEdit(false);
    }
  };

  // Submit payment against invoice
  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedInvoice) return;

    try {
      setIsSubmittingPayment(true);
      const res = await fetch(`/api/admin/invoices/${selectedInvoice.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "RECORD_PAYMENT",
          amountPaid: paymentForm.amountPaid,
          paymentMethod: paymentForm.paymentMethod,
          reference: paymentForm.reference,
        }),
      });
      const json = await res.json();
      if (json.success) {
        setIsPaymentModalOpen(false);
        fetchInvoices();
      } else {
        alert(json.error || "Failed to record payment");
      }
    } catch (err: any) {
      alert(err.message || "Failed to record payment");
    } finally {
      setIsSubmittingPayment(false);
    }
  };

  const handleExecuteShare = async () => {
    try {
      setIsSharing(true);
      setShareFeedback(null);

      let targetsToShare: any[] = [];
      if (shareTargetMode === "SINGLE" && targetInvoiceForShare) {
        targetsToShare = [targetInvoiceForShare];
      } else if (shareTargetMode === "UNPAID") {
        targetsToShare = invoices.filter((i) => i.amountDue > 0);
      } else {
        targetsToShare = invoices;
      }

      if (targetsToShare.length === 0) {
        setShareFeedback("No invoices found to share.");
        return;
      }

      const recipients = targetsToShare.map((inv) => ({
        name: inv.customerName || "Valued Client",
        email: inv.customerEmail || undefined,
        phone: inv.customerPhone || undefined,
        sourceEntityId: inv.id,
      }));

      const res = await fetch("/api/documents/share", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyId,
          documentType: "INVOICE",
          channel: shareChannel,
          customMessage: customShareMessage.trim() || undefined,
          recipients,
        }),
      });

      const json = await res.json();
      if (json.success) {
        setShareFeedback(`SUCCESS: ${json.message}`);
        setTimeout(() => {
          setIsShareModalOpen(false);
          setShareFeedback(null);
        }, 2200);
      } else {
        setShareFeedback(`ERROR: ${json.error || "Failed to share documents"}`);
      }
    } catch (err: any) {
      setShareFeedback(`ERROR: Network error: ${err.message}`);
    } finally {
      setIsSharing(false);
    }
  };

  // Derived metrics
  const collectionRate = useMemo(() => {
    if (metrics.totalBilled <= 0) return 0;
    return Math.min(100, (metrics.totalPaid / metrics.totalBilled) * 100);
  }, [metrics]);

  const overdueCount = useMemo(
    () => invoices.filter((i) => i.status === "OVERDUE").length,
    [invoices]
  );

  const unpaidCount = useMemo(
    () => invoices.filter((i) => i.amountDue > 0).length,
    [invoices]
  );

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "PAID":
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/25">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
            Paid
          </span>
        );
      case "PARTIALLY_PAID":
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 border border-indigo-500/25">
            <span className="h-1.5 w-1.5 rounded-full bg-indigo-500" />
            Partial
          </span>
        );
      case "OVERDUE":
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider bg-rose-500/15 text-rose-600 dark:text-rose-400 border border-rose-500/25">
            <span className="h-1.5 w-1.5 rounded-full bg-rose-500 animate-ping" />
            Overdue
          </span>
        );
      case "DRAFT":
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider bg-slate-500/15 text-slate-600 dark:text-slate-400 border border-slate-500/25">
            <span className="h-1.5 w-1.5 rounded-full bg-slate-400" />
            Draft
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/25">
            <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
            Pending
          </span>
        );
    }
  };

  const getCustomerInitials = (name: string) => {
    if (!name) return "?";
    return name
      .split(" ")
      .slice(0, 2)
      .map((n) => n[0])
      .join("")
      .toUpperCase();
  };

  // Theme Styling Helpers
  const bgClass = isDarkMode ? "bg-[#060913] text-slate-100" : "bg-[#f8fafc] text-slate-900";
  const cardBg = isDarkMode
    ? "bg-slate-900/65 border-slate-800/80 hover:border-slate-700/90 shadow-2xl shadow-black/20 backdrop-blur-xl"
    : "bg-white/95 border-slate-200/80 hover:border-slate-300 shadow-sm hover:shadow-md backdrop-blur-xl";
  const borderClass = isDarkMode ? "border-slate-800/80" : "border-slate-200/80";
  const textMuted = isDarkMode ? "text-slate-400" : "text-slate-500";
  const textSubtle = isDarkMode ? "text-slate-300" : "text-slate-700";
  const textTitle = isDarkMode ? "text-white" : "text-slate-900";
  const inputBg = isDarkMode
    ? "bg-slate-950/80 border-slate-800 text-white focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 placeholder-slate-500"
    : "bg-white border-slate-200 text-slate-900 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15 placeholder-slate-400";
  const modalBg = isDarkMode ? "bg-slate-900 border-slate-800 text-white" : "bg-white border-slate-200 text-slate-900";

  return (
    <div className={`relative min-h-screen transition-colors duration-300 p-4 sm:p-6 lg:p-8 font-sans overflow-x-hidden ${bgClass}`}>
      {/* Subtle Ambient Top Glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-72 overflow-hidden opacity-40 dark:opacity-25"
      >
        <div className="mx-auto max-w-5xl h-full bg-gradient-to-r from-blue-500/20 via-indigo-500/20 to-emerald-500/15 blur-3xl rounded-full -translate-y-1/2" />
      </div>

      <div className="relative max-w-7xl mx-auto space-y-7">
        {/* TOP HEADER & ACTION COMMAND BAR */}
        <motion.div
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35 }}
          className={`flex flex-col lg:flex-row justify-between items-start lg:items-center gap-6 border-b pb-6 ${borderClass}`}
        >
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-blue-500/10 border border-blue-500/20">
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-blue-400 opacity-75" />
                <span className="relative inline-flex rounded-full h-2 w-2 bg-blue-500" />
              </span>
              <span className="text-[10px] font-extrabold tracking-widest text-blue-600 dark:text-blue-400 uppercase flex items-center gap-1">
                <SparklesIcon className="h-3 w-3" /> Revenue & Accounts Receivable
              </span>
            </div>

            <h1 className={`text-3xl sm:text-4xl font-black tracking-tight ${textTitle}`}>
              Invoicing &{" "}
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-blue-600 via-indigo-500 to-emerald-500 dark:from-blue-400 dark:via-indigo-400 dark:to-emerald-400">
                Collections
              </span>
            </h1>

            <p className={`text-xs sm:text-sm ${textMuted}`}>
              Manage commercial billing, automated WhatsApp/Email dispatch, and real-time settlements for{" "}
              <span className={`font-bold ${textSubtle}`}>{companyName}</span>.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 w-full lg:w-auto">
            <a
              href={`/admin/${companySlug}/document-settings`}
              className={`flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border text-xs font-bold transition-all ${isDarkMode
                  ? "bg-slate-900/90 border-slate-800 text-slate-300 hover:text-white hover:bg-slate-800"
                  : "bg-white border-slate-200 text-slate-700 hover:text-slate-900 hover:bg-slate-50 shadow-sm"
                }`}
              title="Customize Invoice & Document Templates"
            >
              <AdjustmentsHorizontalIcon className="h-4 w-4 text-indigo-500" />
              <span>Templates</span>
            </a>

            <button
              onClick={() => {
                setShareTargetMode("UNPAID");
                setTargetInvoiceForShare(null);
                setShareFeedback(null);
                setIsShareModalOpen(true);
              }}
              disabled={invoices.length === 0}
              className={`flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border text-xs font-bold transition-all ${isDarkMode
                  ? "bg-emerald-950/40 border-emerald-800/60 text-emerald-300 hover:bg-emerald-900/50"
                  : "bg-emerald-50/90 border-emerald-200 text-emerald-700 hover:bg-emerald-100 shadow-sm"
                } disabled:opacity-40`}
              title="Bulk Share Invoices with multiple clients via WhatsApp or Email"
            >
              <ShareIcon className="h-4 w-4 text-emerald-500" />
              <span>Bulk Dispatch</span>
              {unpaidCount > 0 && (
                <span className="ml-0.5 px-1.5 py-0.2 rounded-full text-[10px] bg-emerald-500/20 text-emerald-600 dark:text-emerald-300 font-black">
                  {unpaidCount}
                </span>
              )}
            </button>

            <button
              onClick={fetchInvoices}
              className={`p-2.5 rounded-xl border transition-all ${isDarkMode
                  ? "bg-slate-900/90 border-slate-800 text-slate-300 hover:text-white hover:bg-slate-800"
                  : "bg-white border-slate-200 text-slate-600 hover:text-slate-900 hover:bg-slate-50 shadow-sm"
                }`}
              title="Refresh Ledger"
            >
              <ArrowPathIcon className={`h-4 w-4 ${loading ? "animate-spin text-blue-500" : ""}`} />
            </button>

            <button
              onClick={() => setIsCreateModalOpen(true)}
              className="flex-1 sm:flex-initial flex items-center justify-center gap-2 px-5 py-2.5 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white text-xs font-bold rounded-xl shadow-lg shadow-blue-600/25 transition-all transform active:scale-[0.98]"
            >
              <PlusIcon className="h-4 w-4 stroke-[2.5px]" />
              <span>New Invoice</span>
            </button>
          </div>
        </motion.div>

        {/* EXECUTIVE KPI SUMMARY CARDS */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-5">
          {/* Card 1: Total Invoiced */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, delay: 0.05 }}
            className={`relative overflow-hidden rounded-2xl p-5 sm:p-6 border transition-all group ${cardBg}`}
          >
            <div className="flex justify-between items-start mb-4">
              <div>
                <span className={`text-[11px] font-extrabold uppercase tracking-wider ${textMuted}`}>
                  Total Invoiced Volume
                </span>
                <div className={`text-2xl sm:text-3xl font-black tracking-tight tabular-nums mt-1.5 ${textTitle}`}>
                  <span className="text-sm font-bold opacity-60 mr-1">{currency}</span>
                  {metrics.totalBilled.toLocaleString()}
                </div>
              </div>
              <div className="p-3 rounded-2xl bg-blue-500/10 border border-blue-500/20 text-blue-500 group-hover:scale-110 transition-transform">
                <ClipboardDocumentListIcon className="h-5 w-5" />
              </div>
            </div>
            <div className={`flex items-center justify-between text-[11px] pt-3 border-t ${borderClass} ${textMuted}`}>
              <span className="flex items-center gap-1 font-medium">
                <ArrowTrendingUpIcon className="h-3.5 w-3.5 text-blue-500" />
                Cumulative billed ledger
              </span>
              <span className={`font-bold ${textSubtle}`}>{invoices.length} Invoices</span>
            </div>
          </motion.div>

          {/* Card 2: Total Collected + Live Progress Bar */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, delay: 0.1 }}
            className={`relative overflow-hidden rounded-2xl p-5 sm:p-6 border transition-all group ${cardBg}`}
          >
            <div className="flex justify-between items-start mb-3">
              <div>
                <span className={`text-[11px] font-extrabold uppercase tracking-wider ${textMuted}`}>
                  Settled & Collected
                </span>
                <div className="text-2xl sm:text-3xl font-black tracking-tight tabular-nums text-emerald-500 mt-1.5">
                  <span className="text-sm font-bold opacity-70 mr-1">{currency}</span>
                  {metrics.totalPaid.toLocaleString()}
                </div>
              </div>
              <div className="p-3 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-500 group-hover:scale-110 transition-transform">
                <CheckBadgeIcon className="h-5 w-5" />
              </div>
            </div>

            {/* Progress bar */}
            <div className="space-y-1.5 pt-1">
              <div className="flex justify-between items-center text-[11px]">
                <span className={textMuted}>Collection Efficiency</span>
                <span className="font-black text-emerald-500 tabular-nums">{collectionRate.toFixed(1)}%</span>
              </div>
              <div className={`h-1.5 w-full rounded-full overflow-hidden ${isDarkMode ? "bg-slate-800" : "bg-slate-100"}`}>
                <div
                  className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-400 transition-all duration-700"
                  style={{ width: `${collectionRate}%` }}
                />
              </div>
            </div>
          </motion.div>

          {/* Card 3: Outstanding Receivables */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, delay: 0.15 }}
            className={`relative overflow-hidden rounded-2xl p-5 sm:p-6 border transition-all group ${cardBg}`}
          >
            <div className="flex justify-between items-start mb-4">
              <div>
                <span className={`text-[11px] font-extrabold uppercase tracking-wider ${textMuted}`}>
                  Outstanding Receivables
                </span>
                <div className="text-2xl sm:text-3xl font-black tracking-tight tabular-nums text-amber-500 mt-1.5">
                  <span className="text-sm font-bold opacity-70 mr-1">{currency}</span>
                  {metrics.totalOutstanding.toLocaleString()}
                </div>
              </div>
              <div className="p-3 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-amber-500 group-hover:scale-110 transition-transform">
                <ClockIcon className="h-5 w-5" />
              </div>
            </div>

            <div className={`flex items-center justify-between text-[11px] pt-3 border-t ${borderClass}`}>
              <span className={`font-medium ${textMuted}`}>
                {unpaidCount} open balance{unpaidCount === 1 ? "" : "s"}
              </span>
              {overdueCount > 0 ? (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-500/15 text-rose-500 font-bold text-[10px]">
                  <ExclamationTriangleIcon className="h-3 w-3" />
                  {overdueCount} Overdue
                </span>
              ) : (
                <span className="text-emerald-500 font-bold text-[10px]">All current</span>
              )}
            </div>
          </motion.div>
        </div>

        {/* FILTER & SEARCH TOOLBAR */}
        <div
          className={`flex flex-col md:flex-row justify-between items-stretch md:items-center gap-3 p-2.5 rounded-2xl border transition-all ${isDarkMode ? "bg-slate-900/70 border-slate-800/80" : "bg-white border-slate-200/90 shadow-sm"
            }`}
        >
          {/* Search Input */}
          <div className="relative flex-1 max-w-md">
            <MagnifyingGlassIcon className={`h-4 w-4 absolute left-3.5 top-1/2 -translate-y-1/2 ${textMuted}`} />
            <input
              type="text"
              placeholder="Search invoice #, client name, phone, or email..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && fetchInvoices()}
              className={`w-full pl-10 pr-8 py-2 text-xs rounded-xl font-medium focus:outline-none transition-all ${inputBg}`}
            />
            {search && (
              <button
                onClick={() => {
                  setSearch("");
                  setTimeout(fetchInvoices, 50);
                }}
                className={`absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded-md hover:opacity-75 ${textMuted}`}
              >
                <XMarkIcon className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {/* Status Pill Tabs */}
          <div className="flex items-center gap-1 overflow-x-auto no-scrollbar py-0.5">
            {[
              { key: "All", label: "All Invoices" },
              { key: "PENDING", label: "Pending" },
              { key: "PARTIALLY_PAID", label: "Partial" },
              { key: "PAID", label: "Paid" },
              { key: "OVERDUE", label: "Overdue" },
            ].map((tab) => {
              const isActive = filterStatus === tab.key;
              return (
                <button
                  key={tab.key}
                  onClick={() => setFilterStatus(tab.key)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap ${isActive
                      ? "bg-blue-600 text-white shadow-md shadow-blue-600/25"
                      : isDarkMode
                        ? "text-slate-400 hover:text-white hover:bg-slate-800/80"
                        : "text-slate-600 hover:text-slate-900 hover:bg-slate-100"
                    }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* COMMERCIAL LEDGER TABLE */}
        <div className={`rounded-2xl border overflow-hidden transition-all ${cardBg}`}>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead
                className={`uppercase text-[10px] tracking-wider font-extrabold border-b transition-colors ${isDarkMode
                    ? "bg-slate-950/60 text-slate-400 border-slate-800/80"
                    : "bg-slate-50/90 text-slate-500 border-slate-200/80"
                  }`}
              >
                <tr>
                  <th className="py-3.5 px-5">Invoice</th>
                  <th className="py-3.5 px-5">Customer</th>
                  <th className="py-3.5 px-5">Timeline</th>
                  <th className="py-3.5 px-5">Status</th>
                  <th className="py-3.5 px-5 text-right">Total</th>
                  <th className="py-3.5 px-5 text-right">Balance Due</th>
                  <th className="py-3.5 px-5 text-right">Quick Actions</th>
                </tr>
              </thead>

              <tbody className={`divide-y ${borderClass}`}>
                {loading ? (
                  Array.from({ length: 5 }).map((_, i) => (
                    <tr key={i} className="animate-pulse">
                      <td className="py-4 px-5">
                        <div className="h-4 w-24 rounded-md bg-slate-200 dark:bg-slate-800" />
                      </td>
                      <td className="py-4 px-5">
                        <div className="flex items-center gap-3">
                          <div className="h-8 w-8 rounded-full bg-slate-200 dark:bg-slate-800" />
                          <div className="space-y-1.5">
                            <div className="h-3.5 w-32 rounded bg-slate-200 dark:bg-slate-800" />
                            <div className="h-2.5 w-24 rounded bg-slate-200 dark:bg-slate-800" />
                          </div>
                        </div>
                      </td>
                      <td className="py-4 px-5">
                        <div className="h-3.5 w-28 rounded bg-slate-200 dark:bg-slate-800" />
                      </td>
                      <td className="py-4 px-5">
                        <div className="h-5 w-16 rounded-full bg-slate-200 dark:bg-slate-800" />
                      </td>
                      <td className="py-4 px-5">
                        <div className="h-4 w-20 ml-auto rounded bg-slate-200 dark:bg-slate-800" />
                      </td>
                      <td className="py-4 px-5">
                        <div className="h-4 w-20 ml-auto rounded bg-slate-200 dark:bg-slate-800" />
                      </td>
                      <td className="py-4 px-5">
                        <div className="h-7 w-32 ml-auto rounded-lg bg-slate-200 dark:bg-slate-800" />
                      </td>
                    </tr>
                  ))
                ) : invoices.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-20 px-6 text-center">
                      <div className="max-w-sm mx-auto space-y-3">
                        <div className="h-14 w-14 rounded-2xl bg-blue-500/10 border border-blue-500/20 text-blue-500 flex items-center justify-center mx-auto">
                          <ClipboardDocumentListIcon className="h-7 w-7" />
                        </div>
                        <h3 className={`font-extrabold text-base ${textTitle}`}>No Invoices Found</h3>
                        <p className={`text-xs leading-relaxed ${textMuted}`}>
                          {search || filterStatus !== "All"
                            ? "No invoices match your active filters. Try clearing your search or switching status tabs."
                            : "Start billing customers in seconds—use AI Auto-Fill or pull items directly from your product catalog."}
                        </p>
                        <div className="pt-2">
                          <button
                            onClick={() => setIsCreateModalOpen(true)}
                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs shadow-md shadow-blue-600/20 transition-all"
                          >
                            <PlusIcon className="h-4 w-4" /> Create First Invoice
                          </button>
                        </div>
                      </div>
                    </td>
                  </tr>
                ) : (
                  invoices.map((inv) => {
                    const isSelected = selectedInvoice?.id === inv.id && isViewDrawerOpen;
                    const isOverdue = inv.status === "OVERDUE";

                    return (
                      <tr
                        key={inv.id}
                        onClick={() => {
                          setSelectedInvoice(inv);
                          setIsViewDrawerOpen(true);
                        }}
                        className={`group cursor-pointer transition-all ${isSelected
                            ? isDarkMode
                              ? "bg-blue-950/30"
                              : "bg-blue-50/70"
                            : isDarkMode
                              ? "hover:bg-slate-800/45"
                              : "hover:bg-slate-50/90"
                          }`}
                      >
                        {/* Invoice Number */}
                        <td className="py-4 px-5 whitespace-nowrap">
                          <div className="flex items-center gap-2">
                            <span
                              className={`h-2 w-2 rounded-full transition-transform group-hover:scale-125 ${inv.status === "PAID"
                                  ? "bg-emerald-500"
                                  : isOverdue
                                    ? "bg-rose-500"
                                    : "bg-blue-500"
                                }`}
                            />
                            <span className={`font-extrabold text-xs tracking-tight ${textTitle}`}>
                              {inv.invoiceNumber}
                            </span>
                          </div>
                          <span className={`text-[10px] pl-4 block ${textMuted}`}>
                            {inv.items?.length || 0} item{(inv.items?.length || 0) === 1 ? "" : "s"}
                          </span>
                        </td>

                        {/* Customer Avatar & Info */}
                        <td className="py-4 px-5">
                          <div className="flex items-center gap-3">
                            <div
                              className={`h-8 w-8 rounded-xl flex items-center justify-center text-[11px] font-black flex-shrink-0 border ${isDarkMode
                                  ? "bg-slate-800 border-slate-700 text-blue-400"
                                  : "bg-blue-50 border-blue-100 text-blue-600"
                                }`}
                            >
                              {getCustomerInitials(inv.customerName)}
                            </div>
                            <div className="min-w-0">
                              <div className={`font-bold text-xs truncate max-w-[190px] ${textTitle}`}>
                                {inv.customerName}
                              </div>
                              <div className={`text-[10px] truncate max-w-[190px] ${textMuted}`}>
                                {inv.customerEmail || inv.customerPhone || "No contact info"}
                              </div>
                            </div>
                          </div>
                        </td>

                        {/* Issue & Due Dates */}
                        <td className="py-4 px-5 whitespace-nowrap">
                          <div className={`text-xs font-semibold ${textSubtle}`}>
                            Due {new Date(inv.dueDate).toLocaleDateString()}
                          </div>
                          <div className={`text-[10px] ${textMuted}`}>
                            Issued {new Date(inv.issueDate).toLocaleDateString()}
                          </div>
                        </td>

                        {/* Status */}
                        <td className="py-4 px-5 whitespace-nowrap">{getStatusBadge(inv.status)}</td>

                        {/* Total Amount */}
                        <td className={`py-4 px-5 text-right font-extrabold text-xs tabular-nums whitespace-nowrap ${textTitle}`}>
                          {currency} {inv.amount.toLocaleString()}
                        </td>

                        {/* Balance Due */}
                        <td
                          className={`py-4 px-5 text-right font-black text-xs tabular-nums whitespace-nowrap ${inv.amountDue > 0 ? "text-amber-500" : "text-emerald-500"
                            }`}
                        >
                          {inv.amountDue > 0 ? `${currency} ${inv.amountDue.toLocaleString()}` : "Settled"}
                        </td>

                        {/* Actions */}
                        <td className="py-4 px-5" onClick={(e) => e.stopPropagation()}>
                          <div className="flex items-center justify-end gap-1.5">
                            {inv.amountDue > 0 && (
                              <button
                                onClick={() => {
                                  setSelectedInvoice(inv);
                                  setPaymentForm({
                                    amountPaid: inv.amountDue.toString(),
                                    paymentMethod: "MPESA",
                                    reference: "",
                                  });
                                  setIsPaymentModalOpen(true);
                                }}
                                className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[11px] shadow-sm transition-all flex items-center gap-1"
                                title="Record Customer Payment"
                              >
                                <BanknotesIcon className="h-3.5 w-3.5" />
                                <span className="hidden xl:inline">Settle</span>
                              </button>
                            )}

                            <button
                              onClick={() => {
                                setSelectedInvoice(inv);
                                setIsViewDrawerOpen(true);
                              }}
                              className={`p-1.5 rounded-lg transition-all border ${isDarkMode
                                  ? "bg-slate-800/80 hover:bg-slate-700 text-slate-300 border-slate-700"
                                  : "bg-white hover:bg-slate-100 text-slate-600 border-slate-200"
                                }`}
                              title="Inspect Invoice Details"
                            >
                              <EyeIcon className="h-4 w-4" />
                            </button>

                            <button
                              onClick={() => handleOpenEditModal(inv)}
                              className={`p-1.5 rounded-lg transition-all border ${isDarkMode
                                  ? "bg-slate-800/80 hover:bg-amber-900/40 text-amber-400 border-slate-700"
                                  : "bg-white hover:bg-amber-50 text-amber-600 border-slate-200"
                                }`}
                              title="Edit Invoice"
                            >
                              <PencilSquareIcon className="h-4 w-4" />
                            </button>

                            <button
                              onClick={() => setPreviewInvoice(inv)}
                              className={`p-1.5 rounded-lg transition-all border ${isDarkMode
                                  ? "bg-slate-800/80 hover:bg-blue-900/40 text-blue-400 border-slate-700"
                                  : "bg-white hover:bg-blue-50 text-blue-600 border-slate-200"
                                }`}
                              title="Live PDF Studio"
                            >
                              <PrinterIcon className="h-4 w-4" />
                            </button>

                            <button
                              onClick={() => {
                                setSelectedInvoice(inv);
                                setTargetInvoiceForShare(inv);
                                setShareTargetMode("SINGLE");
                                setShareFeedback(null);
                                setIsShareModalOpen(true);
                              }}
                              className={`p-1.5 rounded-lg transition-all border ${isDarkMode
                                  ? "bg-slate-800/80 hover:bg-emerald-900/40 text-emerald-400 border-slate-700"
                                  : "bg-white hover:bg-emerald-50 text-emerald-600 border-slate-200"
                                }`}
                              title="Share via WhatsApp or Email"
                            >
                              <ShareIcon className="h-4 w-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* SLIDE-OVER INVOICE INSPECTOR DRAWER (REPLACES CRAMPED VIEW MODAL)         */}
      {/* ========================================================================= */}
      <AnimatePresence>
        {isViewDrawerOpen && selectedInvoice && (
          <div className="fixed inset-0 z-50 flex justify-end">
            {/* Backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsViewDrawerOpen(false)}
              className="fixed inset-0 bg-black/60 backdrop-blur-xs"
            />

            {/* Drawer Panel */}
            <motion.div
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ type: "spring", damping: 28, stiffness: 280 }}
              className={`relative z-10 w-full max-w-xl h-full flex flex-col border-l shadow-2xl overflow-hidden ${modalBg} ${borderClass}`}
            >
              {/* Top Drawer Header */}
              <div className={`p-5 sm:p-6 border-b flex items-center justify-between gap-4 ${borderClass}`}>
                <div>
                  <div className="flex items-center gap-2.5">
                    <span className={`text-lg font-black tracking-tight ${textTitle}`}>
                      {selectedInvoice.invoiceNumber}
                    </span>
                    {getStatusBadge(selectedInvoice.status)}
                  </div>
                  <p className={`text-xs mt-1 ${textMuted}`}>
                    Issued {new Date(selectedInvoice.issueDate).toLocaleDateString()} • Due{" "}
                    <span className="font-semibold text-rose-500">
                      {new Date(selectedInvoice.dueDate).toLocaleDateString()}
                    </span>
                  </p>
                </div>

                <button
                  onClick={() => setIsViewDrawerOpen(false)}
                  className={`p-2 rounded-xl transition-colors ${isDarkMode ? "hover:bg-slate-800 text-slate-400" : "hover:bg-slate-100 text-slate-500"
                    }`}
                >
                  <XMarkIcon className="h-5 w-5" />
                </button>
              </div>

              {/* Scrollable Statement Body */}
              <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-6">
                {/* Quick Action Strip */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <button
                    type="button"
                    onClick={() => handleDirectHardwarePrint(selectedInvoice)}
                    disabled={isHardwarePrinting}
                    className="flex flex-col items-center justify-center gap-1.5 p-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-[11px] font-bold shadow-sm transition-all"
                  >
                    {isHardwarePrinting ? (
                      <ArrowPathIcon className="h-4 w-4 animate-spin" />
                    ) : hardwarePrintSuccess ? (
                      <CheckCircleIcon className="h-4 w-4 text-emerald-300" />
                    ) : (
                      <PrinterIcon className="h-4 w-4" />
                    )}
                    <span>{hardwarePrintSuccess ? "Printed!" : "Direct Print"}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setPreviewInvoice(selectedInvoice)}
                    className={`flex flex-col items-center justify-center gap-1.5 p-3 rounded-xl border text-[11px] font-bold transition-all ${isDarkMode
                        ? "bg-slate-800/80 border-slate-700 hover:bg-slate-800 text-blue-400"
                        : "bg-blue-50/70 border-blue-200 hover:bg-blue-100 text-blue-700"
                      }`}
                  >
                    <DocumentCheckIcon className="h-4 w-4" />
                    <span>PDF Studio</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setTargetInvoiceForShare(selectedInvoice);
                      setShareTargetMode("SINGLE");
                      setShareFeedback(null);
                      setIsShareModalOpen(true);
                    }}
                    className={`flex flex-col items-center justify-center gap-1.5 p-3 rounded-xl border text-[11px] font-bold transition-all ${isDarkMode
                        ? "bg-slate-800/80 border-slate-700 hover:bg-slate-800 text-emerald-400"
                        : "bg-emerald-50/70 border-emerald-200 hover:bg-emerald-100 text-emerald-700"
                      }`}
                  >
                    <ShareIcon className="h-4 w-4" />
                    <span>WhatsApp/Mail</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      handleOpenEditModal(selectedInvoice);
                      setIsViewDrawerOpen(false);
                    }}
                    className={`flex flex-col items-center justify-center gap-1.5 p-3 rounded-xl border text-[11px] font-bold transition-all ${isDarkMode
                        ? "bg-slate-800/80 border-slate-700 hover:bg-slate-800 text-amber-400"
                        : "bg-amber-50/70 border-amber-200 hover:bg-amber-100 text-amber-700"
                      }`}
                  >
                    <PencilSquareIcon className="h-4 w-4" />
                    <span>Edit Invoice</span>
                  </button>
                </div>

                {/* Billed To Card */}
                <div
                  className={`p-4 rounded-2xl border space-y-2 ${isDarkMode ? "bg-slate-950/60 border-slate-800" : "bg-slate-50 border-slate-200/80"
                    }`}
                >
                  <span className={`text-[10px] font-extrabold uppercase tracking-wider ${textMuted}`}>
                    Billed To
                  </span>
                  <div className="flex items-center gap-3">
                    <div className="h-10 w-10 rounded-xl bg-blue-500/10 border border-blue-500/20 text-blue-500 flex items-center justify-center font-black text-xs">
                      {getCustomerInitials(selectedInvoice.customerName)}
                    </div>
                    <div>
                      <div className={`font-bold text-sm ${textTitle}`}>{selectedInvoice.customerName}</div>
                      <div className={`text-xs flex flex-wrap gap-3 mt-0.5 ${textMuted}`}>
                        {selectedInvoice.customerEmail && (
                          <span className="inline-flex items-center gap-1">
                            <EnvelopeIcon className="h-3.5 w-3.5" /> {selectedInvoice.customerEmail}
                          </span>
                        )}
                        {selectedInvoice.customerPhone && (
                          <span className="inline-flex items-center gap-1">
                            <PhoneIcon className="h-3.5 w-3.5" /> {selectedInvoice.customerPhone}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Line Items Breakdown */}
                <div className="space-y-2.5">
                  <div className="flex justify-between items-center">
                    <span className={`text-[11px] font-extrabold uppercase tracking-wider ${textMuted}`}>
                      Line Items ({selectedInvoice.items?.length || 0})
                    </span>
                    <a
                      href={`/api/documents/invoice/${selectedInvoice.id}/pdf?download=true`}
                      className="text-xs font-bold text-blue-500 hover:underline flex items-center gap-1"
                    >
                      <DocumentArrowDownIcon className="h-3.5 w-3.5" /> Download PDF
                    </a>
                  </div>

                  <div className={`rounded-2xl border overflow-hidden ${borderClass}`}>
                    <table className="w-full text-left text-xs">
                      <thead
                        className={`text-[10px] uppercase font-bold border-b ${isDarkMode ? "bg-slate-950/80 text-slate-400 border-slate-800" : "bg-slate-100 text-slate-600 border-slate-200"
                          }`}
                      >
                        <tr>
                          <th className="py-2.5 px-3.5">Description</th>
                          <th className="py-2.5 px-3 text-center">Qty</th>
                          <th className="py-2.5 px-3.5 text-right">Amount</th>
                        </tr>
                      </thead>
                      <tbody className={`divide-y ${borderClass}`}>
                        {selectedInvoice.items?.map((it: any, i: number) => (
                          <tr key={i}>
                            <td className="py-3 px-3.5">
                              <div className={`font-semibold ${textTitle}`}>{it.description}</div>
                              <div className={`text-[10px] ${textMuted}`}>
                                {currency} {Number(it.unitPrice).toLocaleString()} each
                              </div>
                            </td>
                            <td className={`py-3 px-3 text-center font-bold tabular-nums ${textSubtle}`}>
                              {it.quantity}
                            </td>
                            <td className={`py-3 px-3.5 text-right font-extrabold tabular-nums ${textTitle}`}>
                              {currency} {Number(it.totalPrice).toLocaleString()}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Totals Ledger */}
                <div
                  className={`p-4 rounded-2xl border space-y-2 text-xs ${isDarkMode ? "bg-slate-950/60 border-slate-800" : "bg-slate-50 border-slate-200/80"
                    }`}
                >
                  <div className={`flex justify-between ${textMuted}`}>
                    <span>Subtotal</span>
                    <span className="font-semibold tabular-nums">
                      {currency} {(selectedInvoice.subtotal || selectedInvoice.amount).toLocaleString()}
                    </span>
                  </div>
                  <div className={`flex justify-between font-bold ${textTitle}`}>
                    <span>Total Billed</span>
                    <span className="tabular-nums">
                      {currency} {selectedInvoice.amount.toLocaleString()}
                    </span>
                  </div>
                  <div className="flex justify-between text-emerald-500 font-bold">
                    <span>Amount Paid</span>
                    <span className="tabular-nums">
                      - {currency} {(selectedInvoice.amountPaid || 0).toLocaleString()}
                    </span>
                  </div>
                  <div className={`flex justify-between font-black text-base pt-2.5 border-t ${borderClass}`}>
                    <span className={textTitle}>Balance Due</span>
                    <span className={`tabular-nums ${selectedInvoice.amountDue > 0 ? "text-amber-500" : "text-emerald-500"}`}>
                      {currency} {selectedInvoice.amountDue.toLocaleString()}
                    </span>
                  </div>
                </div>

                {selectedInvoice.terms && (
                  <div className={`text-[11px] p-3.5 rounded-xl border ${borderClass} ${textMuted}`}>
                    <span className="font-bold uppercase tracking-wider text-[10px] block mb-1">Terms & Notes</span>
                    {selectedInvoice.terms}
                  </div>
                )}
              </div>

              {/* Sticky Bottom Drawer Footer */}
              <div className={`p-4 sm:p-5 border-t flex items-center justify-between gap-3 ${borderClass}`}>
                <a
                  href={`/admin/${companySlug}/document-settings`}
                  className={`text-xs font-semibold hover:underline ${textMuted}`}
                >
                  Customize Template
                </a>

                <div className="flex items-center gap-2.5">
                  {selectedInvoice.amountDue > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setPaymentForm({
                          amountPaid: selectedInvoice.amountDue.toString(),
                          paymentMethod: "MPESA",
                          reference: "",
                        });
                        setIsPaymentModalOpen(true);
                      }}
                      className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shadow-lg shadow-emerald-600/20 flex items-center gap-1.5 transition-all"
                    >
                      <BanknotesIcon className="h-4 w-4" />
                      <span>Record Payment</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setIsViewDrawerOpen(false)}
                    className={`px-4 py-2.5 rounded-xl text-xs font-bold ${isDarkMode ? "bg-slate-800 text-slate-300 hover:bg-slate-700" : "bg-slate-200 text-slate-700 hover:bg-slate-300"
                      }`}
                  >
                    Done
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ========================================================================= */}
      {/* MODAL 1: CREATE INVOICE                                                   */}
      {/* ========================================================================= */}
      {isCreateModalOpen && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-md z-50 flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
          <div className={`rounded-3xl max-w-4xl w-full p-5 sm:p-8 space-y-6 shadow-2xl border transition-all my-auto ${modalBg}`}>
            {/* Modal Header */}
            <div className={`flex justify-between items-center border-b pb-4 ${borderClass}`}>
              <div>
                <span className="text-[10px] font-black uppercase text-blue-500 tracking-wider">New Commercial Document</span>
                <h3 className={`text-xl font-black ${textTitle}`}>Create Business Invoice</h3>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsAiOpen(!isAiOpen)}
                  className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white font-bold text-xs shadow-md shadow-indigo-600/20 transition-all"
                >
                  <SparklesIcon className="h-4 w-4 text-amber-300" />
                  <span>AI Auto-Fill</span>
                </button>
                <button
                  onClick={() => setIsCreateModalOpen(false)}
                  className={`p-2 rounded-xl hover:opacity-70 ${textMuted}`}
                >
                  <XMarkIcon className="h-5 w-5" />
                </button>
              </div>
            </div>

            {/* AI Auto-Fill Assistant Drawer */}
            {isAiOpen && (
              <div
                className={`p-4 rounded-2xl border space-y-3 ${isDarkMode ? "bg-purple-950/25 border-purple-800/50" : "bg-purple-50/80 border-purple-200"
                  }`}
              >
                <div className="flex justify-between items-center">
                  <span className="font-bold text-xs text-purple-600 dark:text-purple-400 flex items-center gap-1.5">
                    <SparklesIcon className="h-4 w-4" /> AI Document Assistant
                  </span>
                  <span className="text-[10px] text-slate-400">Describe items, client & due date in plain English</span>
                </div>
                <textarea
                  rows={2}
                  value={aiPrompt}
                  onChange={(e) => setAiPrompt(e.target.value)}
                  placeholder="e.g. Invoice for 3 Solar Panels 400W at 25,000 each and Inverter 5kVA at 120,000, 16% VAT, client is John Mwangi 0712345678, due in 14 days"
                  className={`w-full p-3 rounded-xl border text-xs font-medium resize-none ${inputBg}`}
                />
                <div className="flex flex-wrap justify-between items-center gap-2">
                  <div className="flex flex-wrap gap-1.5 text-[10px]">
                    <button
                      type="button"
                      onClick={() =>
                        setAiPrompt(
                          "Invoice for 10 Office Chairs @ 4,500 and 2 Executive Desks @ 25,000 to Apex Consult, phone 0722112233, 16% VAT, due in 30 days"
                        )
                      }
                      className={`px-2.5 py-1 rounded-lg border ${borderClass} hover:opacity-80 transition-opacity`}
                    >
                      Office furniture sample
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setAiPrompt(
                          "Annual Cloud Hosting & Domain Renewal 15000, SSL Certificate 5000 to Global Logistics Ltd, email billing@globallogistics.com"
                        )
                      }
                      className={`px-2.5 py-1 rounded-lg border ${borderClass} hover:opacity-80 transition-opacity`}
                    >
                      IT retainer sample
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleAiAutoFill("CREATE")}
                    disabled={isAiGenerating || !aiPrompt.trim()}
                    className="px-4 py-1.5 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-bold text-xs shadow-md transition-all flex items-center gap-1.5 disabled:opacity-50"
                  >
                    {isAiGenerating ? (
                      <>
                        <span className="h-3 w-3 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                        <span>Synthesizing...</span>
                      </>
                    ) : (
                      <>
                        <SparklesIcon className="h-3.5 w-3.5" />
                        <span>Populate Invoice</span>
                      </>
                    )}
                  </button>
                </div>
                {aiFeedback && (
                  <div className="text-[11px] font-semibold text-purple-600 dark:text-purple-400">{aiFeedback}</div>
                )}
              </div>
            )}

            <form onSubmit={handleCreateInvoice} className="space-y-5 text-xs">
              {/* Section 1: Customer Details */}
              <div className="space-y-3">
                <div className="flex justify-between items-center">
                  <h4 className="font-extrabold uppercase text-[11px] text-blue-500 tracking-wider">
                    1. Customer Information
                  </h4>
                  <button
                    type="button"
                    onClick={() => {
                      setNewCustomerTarget("CREATE");
                      setNewCustomerForm({
                        name: form.customerName || "",
                        email: form.customerEmail || "",
                        phone: form.customerPhone || "",
                      });
                      setIsNewCustomerModalOpen(true);
                    }}
                    className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600/10 hover:bg-emerald-600/20 text-emerald-600 dark:text-emerald-400 font-bold text-[11px] border border-emerald-500/20 transition-all"
                  >
                    <UserPlusIcon className="h-3.5 w-3.5" />
                    <span>+ New Customer</span>
                  </button>
                </div>

                <div
                  className={`grid grid-cols-1 sm:grid-cols-4 gap-3 p-4 rounded-2xl border ${isDarkMode ? "bg-slate-950/50 border-slate-800" : "bg-slate-50 border-slate-200/80"
                    }`}
                >
                  {/* Customer Name with Live Combobox */}
                  <div className="relative">
                    <label className={`block font-bold mb-1.5 ${textSubtle}`}>Customer / Company *</label>
                    <input
                      type="text"
                      required
                      placeholder="Search or type name..."
                      value={form.customerName}
                      onChange={(e) => {
                        const val = e.target.value;
                        setForm({ ...form, customerName: val });
                        searchContacts(val);
                        setShowContactDropdown(true);
                      }}
                      onFocus={() => {
                        searchContacts(form.customerName);
                        setShowContactDropdown(true);
                      }}
                      className={`w-full p-2.5 rounded-xl border font-medium ${inputBg}`}
                    />

                    {showContactDropdown && (form.customerName.trim().length > 0 || contactResults.length > 0) && (
                      <div
                        className={`absolute left-0 right-0 top-full mt-1 z-30 max-h-48 overflow-y-auto rounded-xl border shadow-xl ${isDarkMode ? "bg-slate-900 border-slate-700" : "bg-white border-slate-200"
                          }`}
                      >
                        <div className="p-1.5 text-[10px] font-bold text-slate-400 border-b border-slate-100 dark:border-slate-800 flex justify-between items-center">
                          <span>System Contacts</span>
                          <button
                            type="button"
                            onClick={() => setShowContactDropdown(false)}
                            className="hover:underline text-slate-500"
                          >
                            Close
                          </button>
                        </div>
                        {contactResults.map((c) => (
                          <div
                            key={`${c.type}-${c.id}`}
                            onClick={() => {
                              setForm({
                                ...form,
                                customerName: c.name,
                                customerEmail: c.email || form.customerEmail,
                                customerPhone: c.phone || form.customerPhone,
                                clientId: c.type === "CLIENT" ? c.id : "",
                                consumerId: c.type === "CONSUMER" ? c.id : "",
                              });
                              setShowContactDropdown(false);
                            }}
                            className="p-2 hover:bg-blue-50 dark:hover:bg-slate-800 cursor-pointer transition-colors border-b border-slate-50 dark:border-slate-800/60 last:border-0"
                          >
                            <div className="flex items-center justify-between">
                              <span className="font-bold text-xs">{c.name}</span>
                              <span
                                className={`text-[9px] px-1.5 py-0.5 rounded font-black ${c.type === "CLIENT"
                                    ? "bg-emerald-500/10 text-emerald-500"
                                    : "bg-purple-500/10 text-purple-500"
                                  }`}
                              >
                                {c.type}
                              </span>
                            </div>
                            <div className="text-[10px] text-slate-400 flex gap-2 mt-0.5">
                              {c.email && <span>{c.email}</span>}
                              {c.phone && <span>{c.phone}</span>}
                            </div>
                          </div>
                        ))}

                        {form.customerName.trim() &&
                          !contactResults.some(
                            (c) => c.name.toLowerCase() === form.customerName.trim().toLowerCase()
                          ) && (
                            <div className="p-2 bg-slate-50 dark:bg-slate-800/80 border-t border-slate-200 dark:border-slate-700">
                              <button
                                type="button"
                                disabled={isRegisteringContact}
                                onClick={async () => {
                                  const created = await handleRegisterContact(
                                    form.customerName,
                                    form.customerEmail,
                                    form.customerPhone
                                  );
                                  if (created) {
                                    setForm({
                                      ...form,
                                      customerName: created.name,
                                      customerEmail: created.email || form.customerEmail,
                                      customerPhone: created.phone || form.customerPhone,
                                      clientId: created.id,
                                    });
                                    setShowContactDropdown(false);
                                  }
                                }}
                                className="w-full py-1.5 px-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[11px] flex items-center justify-center gap-1.5 transition-all"
                              >
                                <UserPlusIcon className="h-3.5 w-3.5" />
                                <span>Save "{form.customerName}" to Clients</span>
                              </button>
                            </div>
                          )}
                      </div>
                    )}
                  </div>

                  <div>
                    <label className={`block font-bold mb-1.5 ${textSubtle}`}>Customer Email</label>
                    <input
                      type="email"
                      placeholder="accounts@acme.com"
                      value={form.customerEmail}
                      onChange={(e) => setForm({ ...form, customerEmail: e.target.value })}
                      className={`w-full p-2.5 rounded-xl border font-medium ${inputBg}`}
                    />
                  </div>

                  <div>
                    <label className={`block font-bold mb-1.5 ${textSubtle}`}>Customer Phone</label>
                    <input
                      type="tel"
                      placeholder="e.g. 0712345678"
                      value={form.customerPhone}
                      onChange={(e) => setForm({ ...form, customerPhone: e.target.value })}
                      className={`w-full p-2.5 rounded-xl border font-medium ${inputBg}`}
                    />
                  </div>

                  <div>
                    <label className={`block font-bold mb-1.5 ${textSubtle}`}>Due Date *</label>
                    <input
                      type="date"
                      required
                      value={form.dueDate}
                      onChange={(e) => setForm({ ...form, dueDate: e.target.value })}
                      className={`w-full p-2.5 rounded-xl border font-medium ${inputBg}`}
                    />
                  </div>
                </div>
              </div>

              {/* Section 2: Line Items */}
              <div className="space-y-3">
                <div className="flex flex-wrap justify-between items-center gap-2">
                  <h4 className="font-extrabold uppercase text-[11px] text-blue-500 tracking-wider">
                    2. Invoice Line Items ({form.items.length})
                  </h4>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleOpenProductPicker("CREATE")}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-600/10 hover:bg-blue-600/20 text-blue-600 dark:text-blue-400 font-bold text-[11px] border border-blue-500/20 transition-all"
                    >
                      <BuildingStorefrontIcon className="h-4 w-4" />
                      <span>Browse Catalog</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleAddItem}
                      className="flex items-center gap-1 px-3 py-1.5 rounded-xl bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-bold text-[11px] transition-all"
                    >
                      <PlusIcon className="h-3.5 w-3.5 stroke-[2.5px]" />
                      <span>Add Row</span>
                    </button>
                  </div>
                </div>

                <div className="space-y-2.5">
                  {form.items.map((it, idx) => {
                    const gross = (Number(it.quantity) || 1) * (Number(it.unitPrice) || 0);
                    const disc = gross * ((Number(it.discount) || 0) / 100);
                    const net = gross - disc;
                    const tax = net * ((Number(it.taxRate) || 0) / 100);
                    const lineTotal = net + tax;

                    return (
                      <div
                        key={idx}
                        className={`p-3 rounded-2xl border transition-all ${isDarkMode ? "bg-slate-950/40 border-slate-800" : "bg-slate-50 border-slate-200/80"
                          }`}
                      >
                        <div className="grid grid-cols-12 gap-2.5 items-center">
                          <div className="col-span-12 sm:col-span-4">
                            <div className="flex justify-between items-center mb-1">
                              <label className={`block text-[10px] font-bold uppercase ${textMuted}`}>Description</label>
                              <button
                                type="button"
                                onClick={() => handleOpenProductPicker("CREATE", idx)}
                                className="text-[10px] font-bold text-blue-500 hover:text-blue-400 flex items-center gap-1 hover:underline"
                              >
                                <BuildingStorefrontIcon className="h-3 w-3" />
                                <span>Catalog</span>
                              </button>
                            </div>
                            <input
                              type="text"
                              required
                              placeholder="Product or service name"
                              value={it.description}
                              onChange={(e) => handleItemChange(idx, "description", e.target.value)}
                              className={`w-full text-xs rounded-xl px-3 py-2 border font-medium ${inputBg}`}
                            />
                          </div>

                          <div className="col-span-4 sm:col-span-2">
                            <label className={`block text-[10px] font-bold uppercase mb-1 ${textMuted}`}>Qty</label>
                            <input
                              type="number"
                              min="1"
                              step="any"
                              required
                              value={it.quantity}
                              onChange={(e) => handleItemChange(idx, "quantity", Number(e.target.value))}
                              className={`w-full text-xs rounded-xl px-2 py-2 border text-center font-bold tabular-nums ${inputBg}`}
                            />
                          </div>

                          <div className="col-span-4 sm:col-span-2">
                            <label className={`block text-[10px] font-bold uppercase mb-1 ${textMuted}`}>
                              Price ({currency})
                            </label>
                            <input
                              type="number"
                              min="0"
                              step="any"
                              required
                              value={it.unitPrice}
                              onChange={(e) => handleItemChange(idx, "unitPrice", Number(e.target.value))}
                              className={`w-full text-xs rounded-xl px-3 py-2 border font-bold tabular-nums ${inputBg}`}
                            />
                          </div>

                          <div className="col-span-4 sm:col-span-1">
                            <label className={`block text-[10px] font-bold uppercase mb-1 ${textMuted}`}>Tax%</label>
                            <input
                              type="number"
                              min="0"
                              max="100"
                              step="any"
                              value={it.taxRate}
                              onChange={(e) => handleItemChange(idx, "taxRate", Number(e.target.value))}
                              className={`w-full text-xs rounded-xl px-1 py-2 border text-center font-medium tabular-nums ${inputBg}`}
                            />
                          </div>

                          <div className="col-span-4 sm:col-span-1">
                            <label className="block text-[10px] font-bold uppercase mb-1 text-emerald-600 dark:text-emerald-400">
                              Disc%
                            </label>
                            <input
                              type="number"
                              min="0"
                              max="100"
                              step="any"
                              placeholder="0"
                              value={it.discount}
                              onChange={(e) => handleItemChange(idx, "discount", Number(e.target.value))}
                              className={`w-full text-xs rounded-xl px-1 py-2 border text-center font-bold tabular-nums text-emerald-600 dark:text-emerald-400 ${inputBg}`}
                            />
                          </div>

                          <div className="col-span-8 sm:col-span-2 flex items-center justify-end gap-2 pt-3 sm:pt-0">
                            <div className="text-right">
                              <span className={`text-xs font-black tabular-nums block ${textTitle}`}>
                                {currency}{" "}
                                {lineTotal.toLocaleString(undefined, {
                                  minimumFractionDigits: 1,
                                  maximumFractionDigits: 1,
                                })}
                              </span>
                              {disc > 0 && (
                                <span className="text-[9px] text-emerald-600 dark:text-emerald-400 font-bold block">
                                  -{currency} {disc.toLocaleString(undefined, { maximumFractionDigits: 1 })}
                                </span>
                              )}
                            </div>
                            {form.items.length > 1 && (
                              <button
                                type="button"
                                onClick={() => handleRemoveItem(idx)}
                                className="p-1.5 text-rose-500 hover:text-rose-400 hover:bg-rose-500/10 rounded-lg transition-colors flex-shrink-0"
                                title="Remove Line Item"
                              >
                                <TrashIcon className="h-4 w-4" />
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Totals Summary */}
              <div className="flex justify-end pt-1">
                <div
                  className={`w-full sm:w-80 space-y-2 p-4 rounded-2xl border ${isDarkMode ? "bg-slate-950/70 border-slate-800" : "bg-slate-100/80 border-slate-200"
                    }`}
                >
                  <div className={`flex justify-between text-xs ${textMuted}`}>
                    <span>Gross Subtotal</span>
                    <span className="font-semibold tabular-nums">
                      {currency}{" "}
                      {computedTotals.gross.toLocaleString(undefined, {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      })}
                    </span>
                  </div>
                  {computedTotals.discount > 0 && (
                    <div className="flex justify-between text-xs text-emerald-600 dark:text-emerald-400 font-bold">
                      <span className="flex items-center gap-1">
                        <TagIcon className="h-3.5 w-3.5" /> Discounts
                      </span>
                      <span className="tabular-nums">
                        - {currency}{" "}
                        {computedTotals.discount.toLocaleString(undefined, {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}
                      </span>
                    </div>
                  )}
                  <div className={`flex justify-between text-xs ${textMuted}`}>
                    <span>Net Taxable</span>
                    <span className="font-semibold tabular-nums">
                      {currency}{" "}
                      {computedTotals.subtotal.toLocaleString(undefined, {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      })}
                    </span>
                  </div>
                  <div className={`flex justify-between text-xs ${textMuted}`}>
                    <span>Estimated Tax</span>
                    <span className="font-semibold tabular-nums">
                      {currency}{" "}
                      {computedTotals.tax.toLocaleString(undefined, {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      })}
                    </span>
                  </div>
                  <div className={`flex justify-between font-black text-sm pt-2 border-t ${borderClass} ${textTitle}`}>
                    <span>Total Amount Due</span>
                    <span className="text-blue-500 tabular-nums">
                      {currency}{" "}
                      {computedTotals.total.toLocaleString(undefined, {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      })}
                    </span>
                  </div>
                </div>
              </div>

              {/* Section 3: Terms & Notes */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className={`block font-bold mb-1 ${textSubtle}`}>Terms & Conditions</label>
                  <input
                    type="text"
                    value={form.terms}
                    onChange={(e) => setForm({ ...form, terms: e.target.value })}
                    className={`w-full p-2.5 rounded-xl border font-medium ${inputBg}`}
                  />
                </div>
                <div>
                  <label className={`block font-bold mb-1 ${textSubtle}`}>Payment Instructions / Notes</label>
                  <input
                    type="text"
                    placeholder="e.g. M-Pesa Paybill or Bank EFT details"
                    value={form.notes}
                    onChange={(e) => setForm({ ...form, notes: e.target.value })}
                    className={`w-full p-2.5 rounded-xl border font-medium ${inputBg}`}
                  />
                </div>
              </div>

              {/* Form Action Buttons */}
              <div className={`flex justify-end gap-3 pt-4 border-t ${borderClass}`}>
                <button
                  type="button"
                  onClick={() => setIsCreateModalOpen(false)}
                  className={`px-5 py-2.5 rounded-xl font-bold transition-all ${isDarkMode ? "bg-slate-800 text-slate-300 hover:bg-slate-700" : "bg-slate-200 text-slate-700 hover:bg-slate-300"
                    }`}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-6 py-2.5 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white rounded-xl font-bold shadow-lg shadow-blue-600/25 transition-all disabled:opacity-50"
                >
                  {isSubmitting ? "Generating Invoice..." : "Generate Invoice"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 2: RECORD PAYMENT                                                   */}
      {/* ========================================================================= */}
      {isPaymentModalOpen && selectedInvoice && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-md z-50 flex items-center justify-center p-4">
          <div className={`rounded-3xl max-w-md w-full p-6 space-y-5 shadow-2xl border transition-all ${modalBg}`}>
            <div className={`flex justify-between items-center border-b pb-3.5 ${borderClass}`}>
              <div>
                <span className="text-[10px] font-black uppercase text-emerald-500 tracking-wider">
                  Receivables Settlement
                </span>
                <h3 className={`text-lg font-black ${textTitle}`}>Record Customer Payment</h3>
              </div>
              <button onClick={() => setIsPaymentModalOpen(false)} className={`hover:opacity-70 ${textMuted}`}>
                <XMarkIcon className="h-5 w-5" />
              </button>
            </div>

            <div
              className={`text-xs space-y-2 p-4 rounded-2xl border ${isDarkMode ? "bg-slate-950/60 border-slate-800" : "bg-slate-50 border-slate-200"
                }`}
            >
              <div className="flex justify-between">
                <span className={textMuted}>Invoice #</span>
                <span className={`font-bold ${textTitle}`}>{selectedInvoice.invoiceNumber}</span>
              </div>
              <div className="flex justify-between">
                <span className={textMuted}>Customer</span>
                <span className={`font-bold ${textTitle}`}>{selectedInvoice.customerName}</span>
              </div>
              <div className="flex justify-between">
                <span className={textMuted}>Total Billed</span>
                <span className={`font-bold tabular-nums ${textTitle}`}>
                  {currency} {selectedInvoice.amount.toLocaleString()}
                </span>
              </div>
              <div className="flex justify-between pt-1.5 border-t border-slate-200 dark:border-slate-800">
                <span className={textMuted}>Balance Due</span>
                <span className="font-black text-amber-500 tabular-nums">
                  {currency} {selectedInvoice.amountDue.toLocaleString()}
                </span>
              </div>
            </div>

            <form onSubmit={handleRecordPayment} className="space-y-4 text-xs">
              <div>
                <label className={`block font-bold mb-1.5 ${textSubtle}`}>Amount Received ({currency})</label>
                <input
                  type="number"
                  step="0.01"
                  required
                  value={paymentForm.amountPaid}
                  onChange={(e) => setPaymentForm({ ...paymentForm, amountPaid: e.target.value })}
                  className={`w-full p-2.5 rounded-xl border font-black tabular-nums ${inputBg}`}
                />
              </div>

              <div>
                <label className={`block font-bold mb-1.5 ${textSubtle}`}>Payment Channel</label>
                <select
                  value={paymentForm.paymentMethod}
                  onChange={(e) => setPaymentForm({ ...paymentForm, paymentMethod: e.target.value })}
                  className={`w-full p-2.5 rounded-xl border font-medium ${inputBg}`}
                >
                  <option value="MPESA">M-Pesa Mobile Money</option>
                  <option value="CASH">Cash Payment</option>
                  <option value="BANK">Bank Wire / EFT</option>
                  <option value="CARD">Credit / Debit Card</option>
                </select>
              </div>

              <div>
                <label className={`block font-bold mb-1.5 ${textSubtle}`}>Transaction Reference / Code</label>
                <input
                  type="text"
                  placeholder="e.g. M-Pesa Ref Code or Bank Receipt #"
                  value={paymentForm.reference}
                  onChange={(e) => setPaymentForm({ ...paymentForm, reference: e.target.value })}
                  className={`w-full p-2.5 rounded-xl border font-medium ${inputBg}`}
                />
              </div>

              <div className={`flex justify-end gap-2.5 pt-4 border-t ${borderClass}`}>
                <button
                  type="button"
                  onClick={() => setIsPaymentModalOpen(false)}
                  className={`px-4 py-2.5 rounded-xl font-bold transition-all ${isDarkMode ? "bg-slate-800 text-slate-300 hover:bg-slate-700" : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                    }`}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingPayment}
                  className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-bold shadow-lg shadow-emerald-600/20 transition-all disabled:opacity-50"
                >
                  {isSubmittingPayment ? "Processing..." : "Confirm Settlement"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 4: SHARE INVOICE(S) VIA WHATSAPP / EMAIL                            */}
      {/* ========================================================================= */}
      {isShareModalOpen && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-md z-50 flex items-center justify-center p-4 overflow-y-auto">
          <div className={`rounded-3xl max-w-lg w-full p-6 space-y-5 shadow-2xl border transition-all my-8 ${modalBg}`}>
            <div className={`flex justify-between items-start border-b pb-4 ${borderClass}`}>
              <div>
                <span className="text-[10px] font-black uppercase tracking-wider text-emerald-500">
                  Multi-Channel Dispatch
                </span>
                <h3 className={`text-lg font-black ${textTitle}`}>
                  {shareTargetMode === "SINGLE" && targetInvoiceForShare
                    ? `Share ${targetInvoiceForShare.invoiceNumber}`
                    : `Bulk Dispatch Invoices`}
                </h3>
                <p className={`text-xs mt-0.5 ${textMuted}`}>
                  Send official PDF statements directly via WhatsApp and/or Email.
                </p>
              </div>
              <button
                onClick={() => setIsShareModalOpen(false)}
                className={`p-1.5 rounded-lg hover:opacity-70 transition-opacity ${textMuted}`}
              >
                <XMarkIcon className="h-5 w-5" />
              </button>
            </div>

            {shareTargetMode !== "SINGLE" && (
              <div className="space-y-1.5">
                <label className={`block text-xs font-bold ${textSubtle}`}>Target Audience</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setShareTargetMode("UNPAID")}
                    className={`py-2.5 px-3 rounded-xl text-xs font-bold border transition-all ${shareTargetMode === "UNPAID"
                        ? "bg-amber-500/15 border-amber-500 text-amber-500"
                        : `${borderClass} ${textMuted} hover:border-slate-400`
                      }`}
                  >
                    Unpaid Only ({unpaidCount})
                  </button>
                  <button
                    type="button"
                    onClick={() => setShareTargetMode("ALL")}
                    className={`py-2.5 px-3 rounded-xl text-xs font-bold border transition-all ${shareTargetMode === "ALL"
                        ? "bg-blue-500/15 border-blue-500 text-blue-500"
                        : `${borderClass} ${textMuted} hover:border-slate-400`
                      }`}
                  >
                    All Displayed ({invoices.length})
                  </button>
                </div>
              </div>
            )}

            <div className="space-y-1.5">
              <label className={`block text-xs font-bold ${textSubtle}`}>Delivery Channel</label>
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => setShareChannel("WHATSAPP")}
                  className={`py-2.5 px-2.5 rounded-xl text-xs font-bold border flex items-center justify-center gap-1.5 transition-all ${shareChannel === "WHATSAPP"
                      ? "bg-emerald-500/15 border-emerald-500 text-emerald-500"
                      : `${borderClass} ${textMuted} hover:border-slate-400`
                    }`}
                >
                  <ChatBubbleLeftRightIcon className="h-4 w-4" /> WhatsApp
                </button>
                <button
                  type="button"
                  onClick={() => setShareChannel("EMAIL")}
                  className={`py-2.5 px-2.5 rounded-xl text-xs font-bold border flex items-center justify-center gap-1.5 transition-all ${shareChannel === "EMAIL"
                      ? "bg-blue-500/15 border-blue-500 text-blue-500"
                      : `${borderClass} ${textMuted} hover:border-slate-400`
                    }`}
                >
                  <EnvelopeIcon className="h-4 w-4" /> Email
                </button>
                <button
                  type="button"
                  onClick={() => setShareChannel("BOTH")}
                  className={`py-2.5 px-2.5 rounded-xl text-xs font-bold border flex items-center justify-center gap-1.5 transition-all ${shareChannel === "BOTH"
                      ? "bg-purple-500/15 border-purple-500 text-purple-500"
                      : `${borderClass} ${textMuted} hover:border-slate-400`
                    }`}
                >
                  <ShareIcon className="h-4 w-4" /> Both
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className={`block text-xs font-bold ${textSubtle}`}>Custom Cover Note (Optional)</label>
              <textarea
                rows={2}
                value={customShareMessage}
                onChange={(e) => setCustomShareMessage(e.target.value)}
                placeholder="e.g. Please find attached your latest invoice. Thank you for your continued business!"
                className={`w-full p-3 rounded-xl border text-xs font-medium resize-none ${inputBg}`}
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex justify-between items-center text-xs">
                <span className={`font-bold ${textSubtle}`}>
                  Recipients (
                  {shareTargetMode === "SINGLE" && targetInvoiceForShare
                    ? 1
                    : shareTargetMode === "UNPAID"
                      ? unpaidCount
                      : invoices.length}
                  )
                </span>
                <span className={`text-[10px] ${textMuted}`}>Personalized PDFs attached</span>
              </div>
              <div
                className={`max-h-36 overflow-y-auto divide-y rounded-2xl border p-2.5 text-xs ${isDarkMode
                    ? "bg-slate-950/60 border-slate-800 divide-slate-800"
                    : "bg-slate-50 border-slate-200 divide-slate-200"
                  }`}
              >
                {(shareTargetMode === "SINGLE" && targetInvoiceForShare
                  ? [targetInvoiceForShare]
                  : shareTargetMode === "UNPAID"
                    ? invoices.filter((i) => i.amountDue > 0)
                    : invoices
                ).map((inv: any, idx: number) => (
                  <div key={idx} className="py-1.5 flex items-center justify-between gap-2">
                    <div className="truncate">
                      <div className={`font-bold truncate ${textTitle}`}>{inv.customerName}</div>
                      <div className={`text-[10px] ${textMuted}`}>
                        {inv.invoiceNumber} • {currency} {inv.amountDue.toLocaleString()} due
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 flex-shrink-0">
                      <span
                        className={`text-[9px] px-1.5 py-0.5 rounded font-bold ${inv.customerEmail ? "bg-blue-500/10 text-blue-500" : "bg-slate-500/10 text-slate-400"
                          }`}
                      >
                        Email {inv.customerEmail ? "✓" : "✗"}
                      </span>
                      <span
                        className={`text-[9px] px-1.5 py-0.5 rounded font-bold ${inv.customerPhone ? "bg-emerald-500/10 text-emerald-500" : "bg-slate-500/10 text-slate-400"
                          }`}
                      >
                        WA {inv.customerPhone ? "✓" : "✗"}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {shareFeedback && (
              <div
                className={`p-3 rounded-xl text-xs font-semibold ${shareFeedback.startsWith("SUCCESS")
                    ? "bg-emerald-500/10 text-emerald-500 border border-emerald-500/20"
                    : "bg-rose-500/10 text-rose-500 border border-rose-500/20"
                  }`}
              >
                {shareFeedback.replace(/^(SUCCESS|ERROR):\s*/, "")}
              </div>
            )}

            <div className={`flex justify-end gap-2.5 pt-3 border-t ${borderClass}`}>
              <button
                type="button"
                onClick={() => setIsShareModalOpen(false)}
                disabled={isSharing}
                className={`px-4 py-2.5 rounded-xl text-xs font-bold transition-all ${isDarkMode ? "bg-slate-800 text-slate-300 hover:bg-slate-700" : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                  }`}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleExecuteShare}
                disabled={isSharing}
                className="px-5 py-2.5 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white shadow-lg shadow-emerald-600/20 transition-all flex items-center gap-1.5 disabled:opacity-50"
              >
                {isSharing ? (
                  <>
                    <span className="h-3.5 w-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    <span>Dispatching...</span>
                  </>
                ) : (
                  <>
                    <ShareIcon className="h-4 w-4" />
                    <span>
                      {shareTargetMode === "SINGLE"
                        ? `Send via ${shareChannel}`
                        : `Dispatch (${shareTargetMode === "UNPAID" ? unpaidCount : invoices.length})`}
                    </span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 5. EDIT INVOICE MODAL                                                     */}
      {/* ========================================================================= */}
      {isEditModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/70 backdrop-blur-md overflow-y-auto">
          <div
            className={`w-full max-w-4xl max-h-[92vh] flex flex-col rounded-3xl border shadow-2xl overflow-hidden my-auto transition-all ${modalBg}`}
          >
            <div className={`p-5 sm:p-6 border-b flex items-center justify-between gap-4 ${borderClass}`}>
              <div className="flex items-center gap-3">
                <div className="h-10 w-10 rounded-2xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-500">
                  <PencilSquareIcon className="h-5 w-5" />
                </div>
                <div>
                  <h3 className={`text-lg font-black ${textTitle}`}>Edit Invoice Details</h3>
                  <p className={`text-xs ${textMuted}`}>
                    Update customer records, line items, discounts, and billing status.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsAiOpen(!isAiOpen)}
                  className="px-3.5 py-2 rounded-xl text-xs font-bold bg-gradient-to-r from-purple-600 to-indigo-600 text-white hover:opacity-95 shadow-md shadow-indigo-600/20 flex items-center gap-1.5 transition-all"
                >
                  <SparklesIcon className="h-3.5 w-3.5 text-amber-300" />
                  <span>AI Refine</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsEditModalOpen(false)}
                  className={`p-2 rounded-xl text-slate-400 hover:text-slate-200 transition-colors ${isDarkMode ? "hover:bg-slate-800" : "hover:bg-slate-100"
                    }`}
                >
                  <XMarkIcon className="h-5 w-5" />
                </button>
              </div>
            </div>

            {isAiOpen && (
              <div className="p-4 bg-gradient-to-br from-indigo-900/30 via-purple-900/20 to-slate-900/40 border-b border-indigo-500/30 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-indigo-400 flex items-center gap-1.5">
                    <SparklesIcon className="h-4 w-4" /> AI Document Assistant (Edit Mode)
                  </span>
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={aiPrompt}
                    onChange={(e) => setAiPrompt(e.target.value)}
                    placeholder="e.g., Update customer to Acme Corp, change rate to 15000, add 5% discount"
                    className={`flex-1 text-xs rounded-xl px-3 py-2 border ${inputBg} focus:outline-none`}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !isAiGenerating) {
                        e.preventDefault();
                        handleAiAutoFill("EDIT");
                      }
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => handleAiAutoFill("EDIT")}
                    disabled={isAiGenerating}
                    className="px-4 py-2 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-500 text-white disabled:opacity-50 flex items-center gap-1.5 transition-all"
                  >
                    {isAiGenerating ? "Refining..." : "Apply"}
                  </button>
                </div>
                {aiFeedback && <div className="text-[11px] font-semibold text-indigo-300">{aiFeedback}</div>}
              </div>
            )}

            <form onSubmit={handleSaveEditInvoice} className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-6">
              <div>
                <div className="flex justify-between items-center mb-3">
                  <h4 className={`text-xs font-extrabold uppercase tracking-wider ${textMuted}`}>
                    1. Customer & Status
                  </h4>
                  <button
                    type="button"
                    onClick={() => {
                      setNewCustomerTarget("EDIT");
                      setNewCustomerForm({
                        name: editForm.customerName || "",
                        email: editForm.customerEmail || "",
                        phone: editForm.customerPhone || "",
                      });
                      setIsNewCustomerModalOpen(true);
                    }}
                    className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600/10 hover:bg-emerald-600/20 text-emerald-600 dark:text-emerald-400 font-bold text-[11px] border border-emerald-500/20 transition-all"
                  >
                    <UserPlusIcon className="h-3.5 w-3.5" />
                    <span>+ New Customer</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  <div className="sm:col-span-2 relative">
                    <label className={`block text-xs font-bold mb-1.5 ${textSubtle}`}>Customer / Client Name *</label>
                    <input
                      type="text"
                      required
                      value={editForm.customerName}
                      onChange={(e) => {
                        const val = e.target.value;
                        setEditForm({ ...editForm, customerName: val });
                        searchEditContacts(val);
                        setShowEditContactDropdown(true);
                      }}
                      onFocus={() => {
                        searchEditContacts(editForm.customerName);
                        setShowEditContactDropdown(true);
                      }}
                      className={`w-full text-xs rounded-xl px-3.5 py-2.5 border ${inputBg}`}
                      placeholder="Search existing or type customer name..."
                    />

                    {showEditContactDropdown && (editForm.customerName.trim().length > 0 || editContactResults.length > 0) && (
                      <div
                        className={`absolute left-0 right-0 top-full mt-1 z-30 max-h-48 overflow-y-auto rounded-xl border shadow-xl ${isDarkMode ? "bg-slate-900 border-slate-700" : "bg-white border-slate-200"
                          }`}
                      >
                        <div className="p-1.5 text-[10px] font-bold text-slate-400 border-b border-slate-100 dark:border-slate-800 flex justify-between items-center">
                          <span>Directory Contacts</span>
                          <button
                            type="button"
                            onClick={() => setShowEditContactDropdown(false)}
                            className="hover:underline text-slate-500"
                          >
                            Close
                          </button>
                        </div>
                        {editContactResults.map((c) => (
                          <div
                            key={`${c.type}-${c.id}`}
                            onClick={() => {
                              setEditForm({
                                ...editForm,
                                customerName: c.name,
                                customerEmail: c.email || editForm.customerEmail,
                                customerPhone: c.phone || editForm.customerPhone,
                                clientId: c.type === "CLIENT" ? c.id : "",
                                consumerId: c.type === "CONSUMER" ? c.id : "",
                              });
                              setShowEditContactDropdown(false);
                            }}
                            className="p-2 hover:bg-blue-50 dark:hover:bg-slate-800 cursor-pointer transition-colors border-b border-slate-50 dark:border-slate-800/60 last:border-0"
                          >
                            <div className="flex items-center justify-between">
                              <span className="font-bold text-xs">{c.name}</span>
                              <span
                                className={`text-[9px] px-1.5 py-0.5 rounded font-black ${c.type === "CLIENT"
                                    ? "bg-emerald-500/10 text-emerald-500"
                                    : "bg-purple-500/10 text-purple-500"
                                  }`}
                              >
                                {c.type}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div>
                    <label className={`block text-xs font-bold mb-1.5 ${textSubtle}`}>Email Address</label>
                    <input
                      type="email"
                      value={editForm.customerEmail}
                      onChange={(e) => setEditForm({ ...editForm, customerEmail: e.target.value })}
                      className={`w-full text-xs rounded-xl px-3.5 py-2.5 border ${inputBg}`}
                    />
                  </div>

                  <div>
                    <label className={`block text-xs font-bold mb-1.5 ${textSubtle}`}>Phone Number</label>
                    <input
                      type="tel"
                      value={editForm.customerPhone}
                      onChange={(e) => setEditForm({ ...editForm, customerPhone: e.target.value })}
                      className={`w-full text-xs rounded-xl px-3.5 py-2.5 border ${inputBg}`}
                    />
                  </div>

                  <div>
                    <label className={`block text-xs font-bold mb-1.5 ${textSubtle}`}>Due Date</label>
                    <input
                      type="date"
                      value={editForm.dueDate}
                      onChange={(e) => setEditForm({ ...editForm, dueDate: e.target.value })}
                      className={`w-full text-xs rounded-xl px-3.5 py-2.5 border ${inputBg}`}
                    />
                  </div>

                  <div>
                    <label className={`block text-xs font-bold mb-1.5 ${textSubtle}`}>Status</label>
                    <select
                      value={editForm.status}
                      onChange={(e) => setEditForm({ ...editForm, status: e.target.value })}
                      className={`w-full text-xs rounded-xl px-3.5 py-2.5 border ${inputBg}`}
                    >
                      <option value="PENDING">PENDING</option>
                      <option value="PARTIALLY_PAID">PARTIALLY PAID</option>
                      <option value="PAID">PAID</option>
                      <option value="OVERDUE">OVERDUE</option>
                      <option value="CANCELLED">CANCELLED</option>
                    </select>
                  </div>
                </div>
              </div>

              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <h4 className={`text-xs font-extrabold uppercase tracking-wider ${textMuted}`}>
                    2. Line Items ({editForm.items.length})
                  </h4>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleOpenProductPicker("EDIT")}
                      className="px-2.5 py-1 rounded-lg text-xs font-bold bg-blue-600/10 text-blue-500 hover:bg-blue-600/20 border border-blue-500/20 flex items-center gap-1.5 transition-all"
                    >
                      <BuildingStorefrontIcon className="h-3.5 w-3.5" />
                      <span>Browse Catalog</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleEditAddItem}
                      className="px-2.5 py-1 rounded-lg text-xs font-bold bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-300 dark:hover:bg-slate-700 flex items-center gap-1 transition-all"
                    >
                      <PlusIcon className="h-3.5 w-3.5" />
                      <span>Add Row</span>
                    </button>
                  </div>
                </div>

                <div className="space-y-2.5">
                  {editForm.items.map((item, idx) => {
                    const gross = (Number(item.quantity) || 1) * (Number(item.unitPrice) || 0);
                    const disc = gross * ((Number(item.discount) || 0) / 100);
                    const lineNet = gross - disc;
                    const lineTax = lineNet * ((Number(item.taxRate) || 0) / 100);
                    const lineTotal = lineNet + lineTax;

                    return (
                      <div
                        key={idx}
                        className={`p-3 rounded-2xl border transition-all ${isDarkMode ? "bg-slate-800/40 border-slate-700/60" : "bg-slate-50 border-slate-200"
                          }`}
                      >
                        <div className="grid grid-cols-12 gap-2.5 items-center">
                          <div className="col-span-12 sm:col-span-4">
                            <div className="flex justify-between items-center mb-1">
                              <label className={`block text-[10px] font-bold ${textMuted}`}>Description</label>
                              <button
                                type="button"
                                onClick={() => handleOpenProductPicker("EDIT", idx)}
                                className="text-[10px] font-bold text-blue-500 hover:text-blue-400 flex items-center gap-1 hover:underline"
                              >
                                <BuildingStorefrontIcon className="h-3 w-3" />
                                <span>Catalog</span>
                              </button>
                            </div>
                            <input
                              type="text"
                              required
                              value={item.description}
                              onChange={(e) => handleEditItemChange(idx, "description", e.target.value)}
                              className={`w-full text-xs rounded-xl px-3 py-2 border ${inputBg}`}
                            />
                          </div>

                          <div className="col-span-4 sm:col-span-2">
                            <label className={`block text-[10px] font-bold mb-1 ${textMuted}`}>Qty</label>
                            <input
                              type="number"
                              min="1"
                              step="any"
                              required
                              value={item.quantity}
                              onChange={(e) => handleEditItemChange(idx, "quantity", Number(e.target.value))}
                              className={`w-full text-xs rounded-xl px-3 py-2 border text-center font-bold tabular-nums ${inputBg}`}
                            />
                          </div>

                          <div className="col-span-4 sm:col-span-2">
                            <label className={`block text-[10px] font-bold mb-1 ${textMuted}`}>Price ({currency})</label>
                            <input
                              type="number"
                              min="0"
                              step="any"
                              required
                              value={item.unitPrice}
                              onChange={(e) => handleEditItemChange(idx, "unitPrice", Number(e.target.value))}
                              className={`w-full text-xs rounded-xl px-3 py-2 border font-bold tabular-nums ${inputBg}`}
                            />
                          </div>

                          <div className="col-span-4 sm:col-span-1">
                            <label className={`block text-[10px] font-bold mb-1 ${textMuted}`}>Tax%</label>
                            <input
                              type="number"
                              min="0"
                              max="100"
                              step="any"
                              value={item.taxRate}
                              onChange={(e) => handleEditItemChange(idx, "taxRate", Number(e.target.value))}
                              className={`w-full text-xs rounded-xl px-2 py-2 border text-center tabular-nums ${inputBg}`}
                            />
                          </div>

                          <div className="col-span-4 sm:col-span-1">
                            <label className="block text-[10px] font-bold mb-1 text-emerald-600 dark:text-emerald-400">
                              Disc%
                            </label>
                            <input
                              type="number"
                              min="0"
                              max="100"
                              step="any"
                              value={item.discount}
                              onChange={(e) => handleEditItemChange(idx, "discount", Number(e.target.value))}
                              className={`w-full text-xs rounded-xl px-2 py-2 border font-bold text-emerald-600 dark:text-emerald-400 text-center tabular-nums ${inputBg}`}
                            />
                          </div>

                          <div className="col-span-8 sm:col-span-2 flex items-center justify-end gap-2 pt-3 sm:pt-0">
                            <div className="text-right">
                              <span className={`text-xs font-black tabular-nums block ${textTitle}`}>
                                {currency}{" "}
                                {lineTotal.toLocaleString(undefined, {
                                  minimumFractionDigits: 1,
                                  maximumFractionDigits: 1,
                                })}
                              </span>
                            </div>
                            {editForm.items.length > 1 && (
                              <button
                                type="button"
                                onClick={() => handleEditRemoveItem(idx)}
                                className="p-1.5 rounded-lg text-rose-400 hover:text-rose-300 hover:bg-rose-500/10 transition-colors flex-shrink-0"
                              >
                                <TrashIcon className="h-4 w-4" />
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className={`block text-xs font-bold mb-1.5 ${textSubtle}`}>Terms & Conditions</label>
                  <textarea
                    rows={2}
                    value={editForm.terms}
                    onChange={(e) => setEditForm({ ...editForm, terms: e.target.value })}
                    className={`w-full text-xs rounded-xl p-3 border ${inputBg}`}
                  />
                </div>
                <div>
                  <label className={`block text-xs font-bold mb-1.5 ${textSubtle}`}>Internal Notes</label>
                  <textarea
                    rows={2}
                    value={editForm.notes}
                    onChange={(e) => setEditForm({ ...editForm, notes: e.target.value })}
                    className={`w-full text-xs rounded-xl p-3 border ${inputBg}`}
                  />
                </div>
              </div>

              <div
                className={`p-4 rounded-2xl border flex flex-col sm:flex-row items-end sm:items-center justify-between gap-4 ${isDarkMode ? "bg-slate-800/30 border-slate-700/60" : "bg-slate-50 border-slate-200"
                  }`}
              >
                <div className={`text-xs ${textMuted}`}>Real-time recalculation enabled</div>
                <div className="flex flex-wrap items-center gap-4 sm:gap-6 text-right">
                  <div>
                    <div className={`text-[10px] font-bold ${textMuted}`}>Net Subtotal</div>
                    <div className={`text-xs font-bold tabular-nums ${textSubtle}`}>
                      {currency}{" "}
                      {computedEditTotals.subtotal.toLocaleString(undefined, {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      })}
                    </div>
                  </div>
                  <div>
                    <div className={`text-[10px] font-bold ${textMuted}`}>Tax</div>
                    <div className={`text-xs font-bold tabular-nums ${textSubtle}`}>
                      {currency}{" "}
                      {computedEditTotals.tax.toLocaleString(undefined, {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      })}
                    </div>
                  </div>
                  <div className="pl-4 border-l border-slate-700/40">
                    <div className="text-[10px] font-extrabold text-blue-500 uppercase tracking-wider">Total</div>
                    <div className={`text-lg font-black tabular-nums ${textTitle}`}>
                      {currency}{" "}
                      {computedEditTotals.total.toLocaleString(undefined, {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      })}
                    </div>
                  </div>
                </div>
              </div>

              <div className={`flex justify-end gap-3 pt-4 border-t ${borderClass}`}>
                <button
                  type="button"
                  onClick={() => setIsEditModalOpen(false)}
                  disabled={isSubmittingEdit}
                  className={`px-4 py-2.5 rounded-xl text-xs font-bold transition-all ${isDarkMode ? "bg-slate-800 text-slate-300 hover:bg-slate-700" : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                    }`}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingEdit}
                  className="px-6 py-2.5 rounded-xl text-xs font-bold bg-amber-500 hover:bg-amber-400 text-slate-950 shadow-md shadow-amber-500/20 transition-all flex items-center gap-2 disabled:opacity-50"
                >
                  <CheckCircleIcon className="h-4 w-4" />
                  <span>{isSubmittingEdit ? "Saving..." : "Save Changes"}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 6. PRODUCT CATALOG & MARKETPLACE SELECTOR MODAL                           */}
      {/* ========================================================================= */}
      {isProductPickerOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/75 backdrop-blur-md overflow-y-auto">
          <div
            className={`w-full max-w-3xl max-h-[88vh] flex flex-col rounded-3xl border shadow-2xl overflow-hidden my-auto transition-all ${modalBg}`}
          >
            <div className={`p-5 border-b flex items-center justify-between gap-4 ${borderClass}`}>
              <div className="flex items-center gap-3">
                <div className="h-10 w-10 rounded-2xl bg-blue-500/10 border border-blue-500/20 flex items-center justify-center text-blue-500">
                  <BuildingStorefrontIcon className="h-5 w-5" />
                </div>
                <div>
                  <h3 className={`text-lg font-black ${textTitle}`}>Catalog & Inventory</h3>
                  <p className={`text-xs ${textMuted}`}>Click any product to auto-fill price and discount.</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsProductPickerOpen(false)}
                className={`p-2 rounded-xl text-slate-400 hover:text-slate-200 transition-colors ${isDarkMode ? "hover:bg-slate-800" : "hover:bg-slate-100"
                  }`}
              >
                <XMarkIcon className="h-5 w-5" />
              </button>
            </div>

            <div className={`p-4 border-b space-y-3 ${borderClass} ${isDarkMode ? "bg-slate-900/50" : "bg-slate-50/70"}`}>
              <div className="relative">
                <MagnifyingGlassIcon className="h-4 w-4 absolute left-3.5 top-3 text-slate-400" />
                <input
                  type="text"
                  value={productSearch}
                  onChange={(e) => {
                    setProductSearch(e.target.value);
                    fetchProductsCatalog(e.target.value);
                  }}
                  placeholder="Search products, services, listings, or SKU..."
                  className={`w-full pl-10 pr-4 py-2.5 rounded-xl border text-xs font-medium ${inputBg} focus:outline-none`}
                />
              </div>
              <div className="flex items-center gap-2">
                {[
                  { key: "ALL", label: `All (${productsList.length})` },
                  { key: "PRODUCTS", label: `Products (${productsList.filter((i) => i.source === "PRODUCT").length})` },
                  { key: "LISTINGS", label: `Services & Listings (${productsList.filter((i) => i.source === "LISTING").length})` },
                ].map((tab) => (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setCatalogTab(tab.key as any)}
                    className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                      catalogTab === tab.key
                        ? "bg-blue-600 text-white"
                        : isDarkMode
                          ? "bg-slate-800 text-slate-300 hover:bg-slate-700"
                          : "bg-slate-200/70 text-slate-600 hover:bg-slate-200"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 sm:p-5">
              {isLoadingProducts ? (
                <div className="py-16 text-center">
                  <ArrowPathIcon className="h-8 w-8 animate-spin mx-auto mb-2 text-blue-500" />
                  <p className={`text-xs font-semibold ${textMuted}`}>Loading catalog...</p>
                </div>
              ) : filteredCatalogList.length === 0 ? (
                <div className="py-16 text-center">
                  <ShoppingBagIcon className="h-10 w-10 mx-auto mb-2 text-slate-400 opacity-40" />
                  <p className="font-bold text-sm">No Items Found</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {filteredCatalogList.map((prod) => {
                    const price = Number(prod.sellingPrice) || 0;
                    const disc = Number(prod.discount) || 0;
                    const imageUrl = prod.imageUrl || null;

                    return (
                      <div
                        key={prod.id}
                        onClick={() => handleSelectProduct(prod)}
                        className={`cursor-pointer p-3.5 rounded-2xl border transition-all flex flex-col justify-between hover:border-blue-500/60 ${isDarkMode
                            ? "bg-slate-900/60 border-slate-800 hover:bg-slate-800/70"
                            : "bg-white border-slate-200 hover:bg-blue-50/30"
                          }`}
                      >
                        <div className="flex items-start gap-3">
                          <div className="h-12 w-12 rounded-xl bg-slate-100 dark:bg-slate-800 flex-shrink-0 overflow-hidden flex items-center justify-center border border-slate-200 dark:border-slate-700">
                            {imageUrl ? (
                              <img src={imageUrl} alt={prod.name} className="h-full w-full object-cover" />
                            ) : (
                              <ShoppingBagIcon className="h-6 w-6 text-slate-400" />
                            )}
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <h5 className={`font-bold text-xs truncate ${textTitle}`}>{prod.name}</h5>
                              <span
                                className={`text-[9px] px-1.5 py-0.5 rounded font-bold uppercase ${
                                  prod.source === "LISTING"
                                    ? "bg-emerald-500/15 text-emerald-500"
                                    : "bg-blue-500/15 text-blue-500"
                                }`}
                              >
                                {prod.source === "LISTING" ? "Service / Listing" : "Product"}
                              </span>
                            </div>
                            {prod.categoryName && (
                              <span className="text-[10px] text-blue-500 font-semibold block mt-0.5 truncate">
                                {prod.categoryName}
                              </span>
                            )}
                            {prod.sku && (
                              <span className="text-[9px] px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400 font-mono">
                                {prod.sku}
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-2 mt-3 pt-2.5 border-t border-slate-100 dark:border-slate-800/80">
                          <div className="flex items-baseline gap-1.5">
                            <span className={`font-extrabold text-sm tabular-nums ${textTitle}`}>
                              {currency} {price.toLocaleString()}
                            </span>
                            {disc > 0 && (
                              <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-500 font-bold">
                                {disc}% OFF
                              </span>
                            )}
                          </div>
                          <span className="px-2.5 py-1 rounded-lg bg-blue-600 text-white font-bold text-[11px]">
                            Select
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 7. QUICK REGISTER NEW CUSTOMER MODAL                                      */}
      {/* ========================================================================= */}
      {isNewCustomerModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/75 backdrop-blur-md">
          <div className={`w-full max-w-md rounded-3xl border shadow-2xl p-6 space-y-4 ${modalBg}`}>
            <div className={`flex justify-between items-start border-b pb-3 ${borderClass}`}>
              <div>
                <span className="text-[10px] font-black uppercase tracking-wider text-emerald-500">Directory</span>
                <h3 className={`text-base font-black ${textTitle}`}>Add New Customer</h3>
              </div>
              <button
                type="button"
                onClick={() => setIsNewCustomerModalOpen(false)}
                className={`p-1.5 rounded-lg hover:opacity-70 ${textMuted}`}
              >
                <XMarkIcon className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveNewCustomer} className="space-y-3.5 text-xs">
              <div>
                <label className={`block font-bold mb-1 ${textSubtle}`}>Customer / Company Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. John Doe or Acme Ltd"
                  value={newCustomerForm.name}
                  onChange={(e) => setNewCustomerForm({ ...newCustomerForm, name: e.target.value })}
                  className={`w-full p-2.5 rounded-xl border font-medium ${inputBg}`}
                />
              </div>

              <div>
                <label className={`block font-bold mb-1 ${textSubtle}`}>Email Address</label>
                <input
                  type="email"
                  placeholder="accounts@acme.com"
                  value={newCustomerForm.email}
                  onChange={(e) => setNewCustomerForm({ ...newCustomerForm, email: e.target.value })}
                  className={`w-full p-2.5 rounded-xl border font-medium ${inputBg}`}
                />
              </div>

              <div>
                <label className={`block font-bold mb-1 ${textSubtle}`}>Phone Number</label>
                <input
                  type="tel"
                  placeholder="+254 712 345678"
                  value={newCustomerForm.phone}
                  onChange={(e) => setNewCustomerForm({ ...newCustomerForm, phone: e.target.value })}
                  className={`w-full p-2.5 rounded-xl border font-medium ${inputBg}`}
                />
              </div>

              <div className={`flex justify-end gap-2.5 pt-3 border-t ${borderClass}`}>
                <button
                  type="button"
                  onClick={() => setIsNewCustomerModalOpen(false)}
                  className={`px-4 py-2 rounded-xl font-bold transition-all ${isDarkMode ? "bg-slate-800 text-slate-300 hover:bg-slate-700" : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                    }`}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingNewCustomer}
                  className="px-5 py-2 rounded-xl font-bold bg-emerald-600 hover:bg-emerald-500 text-white shadow-md transition-all flex items-center gap-1.5 disabled:opacity-50"
                >
                  <UserPlusIcon className="h-4 w-4" />
                  <span>{isSubmittingNewCustomer ? "Saving..." : "Save & Select"}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* REAL INTERACTIVE PDF PREVIEW STUDIO MODAL */}
      {previewInvoice && (
        <DocumentPdfPreviewModal
          isOpen={!!previewInvoice}
          onClose={() => setPreviewInvoice(null)}
          documentType="INVOICE"
          documentId={previewInvoice.id}
          documentNumber={previewInvoice.invoiceNumber}
          companySlug={companySlug}
          companyId={companyId}
          initialDocumentData={previewInvoice}
        />
      )}
    </div>
  );
}