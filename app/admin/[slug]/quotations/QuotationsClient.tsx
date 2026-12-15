"use client";

import React, { useState, useEffect, useMemo, useCallback } from "react";
import { useSearchParams } from "next/navigation";
import {
  ClipboardDocumentCheckIcon,
  PlusIcon,
  ArrowPathIcon,
  MagnifyingGlassIcon,
  PrinterIcon,
  ArrowDownTrayIcon,
  XMarkIcon,
  TrashIcon,
  ArrowRightCircleIcon,
  CheckCircleIcon,
  SparklesIcon,
  ShareIcon,
  ChatBubbleLeftRightIcon,
  EnvelopeIcon,
  PencilSquareIcon,
  UserPlusIcon,
  UserIcon,
  BuildingStorefrontIcon,
  ShoppingBagIcon,
} from "@heroicons/react/24/outline";
import DocumentPdfPreviewModal from "@/components/documents/DocumentPdfPreviewModal";

interface Props {
  companyId: string;
  companySlug: string;
  currency: string;
  companyName: string;
}

interface LineItemForm {
  description: string;
  quantity: number;
  unitPrice: number;
  taxRate: number;
  discount: number;
  productId: string;
  marketplaceListingId: string | null;
}

interface ToastState {
  id: number;
  type: "success" | "error";
  message: string;
}

const createEmptyItem = (): LineItemForm => ({
  description: "",
  quantity: 1,
  unitPrice: 0,
  taxRate: 16,
  discount: 0,
  productId: "",
  marketplaceListingId: null,
});

const getDefaultExpiryDate = () =>
  new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

const DEFAULT_TERMS =
  "Quotation valid for 30 calendar days. 50% mobilization deposit upon acceptance.";

export default function QuotationsClient({
  companyId,
  companySlug,
  currency,
  companyName,
}: Props) {
  const searchParams = useSearchParams();
  const [quotations, setQuotations] = useState<any[]>([]);
  const [metrics, setMetrics] = useState({ totalQuoted: 0, totalAccepted: 0 });
  const [loading, setLoading] = useState(true);
  const [filterStatus, setFilterStatus] = useState("All");
  const [search, setSearch] = useState("");
  const [toast, setToast] = useState<ToastState | null>(null);

  // Modals
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isViewModalOpen, setIsViewModalOpen] = useState(false);
  const [selectedQuotation, setSelectedQuotation] = useState<any>(null);
  const [previewQuotation, setPreviewQuotation] = useState<any | null>(null);
  const [pendingConvertQuote, setPendingConvertQuote] = useState<any | null>(null);

  // Sharing states
  const [isShareModalOpen, setIsShareModalOpen] = useState(false);
  const [shareTargetMode, setShareTargetMode] = useState<"ALL" | "PENDING" | "SINGLE">("ALL");
  const [targetQuotationForShare, setTargetQuotationForShare] = useState<any>(null);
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

  // In-place Quotation Editing states
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [editingQuotationId, setEditingQuotationId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState<{
    customerName: string;
    customerEmail: string;
    customerPhone: string;
    clientId: string;
    consumerId: string;
    expiryDate: string;
    notes: string;
    terms: string;
    status: string;
    items: LineItemForm[];
  }>({
    customerName: "",
    customerEmail: "",
    customerPhone: "",
    clientId: "",
    consumerId: "",
    expiryDate: "",
    notes: "",
    terms: "",
    status: "PENDING",
    items: [createEmptyItem()],
  });
  const [isSubmittingEdit, setIsSubmittingEdit] = useState(false);

  // New Quote form
  const [form, setForm] = useState<{
    customerName: string;
    customerEmail: string;
    customerPhone: string;
    clientId: string;
    consumerId: string;
    expiryDate: string;
    notes: string;
    terms: string;
    items: LineItemForm[];
  }>({
    customerName: "",
    customerEmail: "",
    customerPhone: "",
    clientId: "",
    consumerId: "",
    expiryDate: getDefaultExpiryDate(),
    notes: "",
    terms: DEFAULT_TERMS,
    items: [createEmptyItem()],
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isConverting, setIsConverting] = useState(false);

  const notify = useCallback((type: "success" | "error", message: string) => {
    setToast({ id: Date.now(), type, message });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    if (searchParams?.get("new") === "1") {
      const clientName = searchParams.get("clientName") || "";
      const clientEmail = searchParams.get("clientEmail") || "";
      const itemName = searchParams.get("vehicleName") || "";
      setForm((prev) => ({
        ...prev,
        customerName: clientName || prev.customerName,
        customerEmail: clientEmail || prev.customerEmail,
        items: itemName
          ? [{ ...prev.items[0], description: itemName }]
          : prev.items,
      }));
      setIsCreateModalOpen(true);
    }
  }, [searchParams]);

  const fetchQuotations = useCallback(async () => {
    try {
      setLoading(true);
      const params = new URLSearchParams({ companyId });
      if (filterStatus !== "All") params.append("status", filterStatus);
      if (search.trim()) params.append("search", search.trim());

      const res = await fetch(`/api/admin/quotations?${params.toString()}`);
      const json = await res.json();
      if (json.success) {
        setQuotations(json.data.quotations || []);
        if (json.data.metrics) {
          setMetrics(json.data.metrics);
        }
      }
    } catch (err) {
      console.error("Fetch quotations error:", err);
      notify("error", "Failed to load quotations.");
    } finally {
      setLoading(false);
    }
  }, [companyId, filterStatus, search, notify]);

  useEffect(() => {
    fetchQuotations();
  }, [companyId, filterStatus]); // eslint-disable-line react-hooks/exhaustive-deps

  const calculateTotals = (items: LineItemForm[]) =>
    items.reduce(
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

  const computedTotals = useMemo(() => calculateTotals(form.items), [form.items]);
  const computedEditTotals = useMemo(() => calculateTotals(editForm.items), [editForm.items]);

  const pendingQuotesCount = useMemo(
    () => quotations.filter((q) => q.status === "DRAFT" || q.status === "SENT" || q.status === "PENDING").length,
    [quotations]
  );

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

  const applyProductToItems = (items: LineItemForm[], product: any): LineItemForm[] => {
    const defaultDiscount = Number(product.discount) || 0;
    const defaultPrice = Number(product.sellingPrice) || 0;
    const desc = product.sku ? `${product.name} [${product.sku}]` : product.name;
    const nextItem: LineItemForm = {
      description: desc,
      quantity: 1,
      unitPrice: defaultPrice,
      taxRate: 16,
      discount: defaultDiscount,
      productId: product.productId || (product.source === "PRODUCT" ? product.id : "") || "",
      marketplaceListingId: product.marketplaceListingId || product.marketplaceListing?.id || null,
    };

    const updated = [...items];
    if (targetItemIndex !== null && updated[targetItemIndex]) {
      updated[targetItemIndex] = { ...updated[targetItemIndex], ...nextItem };
    } else if (
      updated.length === 1 &&
      !updated[0].description.trim() &&
      Number(updated[0].unitPrice) === 0
    ) {
      updated[0] = nextItem;
    } else {
      updated.push(nextItem);
    }
    return updated;
  };

  const handleSelectProduct = (product: any) => {
    if (productPickerTarget === "CREATE") {
      setForm((prev) => ({ ...prev, items: applyProductToItems(prev.items, product) }));
    } else {
      setEditForm((prev) => ({ ...prev, items: applyProductToItems(prev.items, product) }));
    }
    setIsProductPickerOpen(false);
  };

  const applyContactToTarget = (contact: any, target: "CREATE" | "EDIT") => {
    const patch = {
      customerName: contact.name,
      customerEmail: contact.email || "",
      customerPhone: contact.phone || "",
      clientId: contact.clientId || contact.id || "",
      consumerId: contact.consumerId || "",
    };
    if (target === "CREATE") {
      setForm((prev) => ({
        ...prev,
        ...patch,
        customerEmail: contact.email || prev.customerEmail,
        customerPhone: contact.phone || prev.customerPhone,
      }));
    } else {
      setEditForm((prev) => ({
        ...prev,
        ...patch,
        customerEmail: contact.email || prev.customerEmail,
        customerPhone: contact.phone || prev.customerPhone,
      }));
    }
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
          type: "CLIENT",
        }),
      });
      const json = await res.json();
      if (json.success && (json.data || json.contact)) {
        const contact = json.contact || json.data;
        applyContactToTarget(contact, newCustomerTarget);
        setIsNewCustomerModalOpen(false);
        setNewCustomerForm({ name: "", email: "", phone: "" });
        notify("success", `Added and selected ${contact.name}.`);
      } else {
        notify("error", json.error || "Failed to register customer.");
      }
    } catch (err: any) {
      notify("error", err.message || "Failed to save customer.");
    } finally {
      setIsSubmittingNewCustomer(false);
    }
  };

  const handleAddItem = () => {
    setForm((prev) => ({ ...prev, items: [...prev.items, createEmptyItem()] }));
  };

  const handleRemoveItem = (index: number) => {
    if (form.items.length <= 1) return;
    setForm((prev) => ({
      ...prev,
      items: prev.items.filter((_, idx) => idx !== index),
    }));
  };

  const handleItemChange = (index: number, field: string, value: any) => {
    setForm((prev) => {
      const next = [...prev.items];
      next[index] = { ...next[index], [field]: value };
      return { ...prev, items: next };
    });
  };

  const searchContacts = async (query: string) => {
    if (!query || query.trim().length < 1) {
      setContactResults([]);
      setShowContactDropdown(false);
      return;
    }
    try {
      setIsSearchingContacts(true);
      const res = await fetch(
        `/api/admin/contacts/search?companyId=${encodeURIComponent(companyId)}&query=${encodeURIComponent(query)}`
      );
      const json = await res.json();
      if (json.success) {
        setContactResults(json.data || json.contacts || []);
        setShowContactDropdown(true);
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
        setShowEditContactDropdown(true);
      }
    } catch (e) {
      console.error("Error searching edit contacts:", e);
    } finally {
      setIsSearchingEditContacts(false);
    }
  };

  const handleRegisterContact = async (
    name: string,
    email: string,
    phone: string,
    target: "CREATE" | "EDIT" = "CREATE"
  ) => {
    if (!name.trim()) {
      notify("error", "Contact name is required to save.");
      return;
    }
    try {
      setIsRegisteringContact(true);
      const res = await fetch("/api/admin/contacts/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyId,
          name: name.trim(),
          email: email.trim() || undefined,
          phone: phone.trim() || undefined,
          type: "CLIENT",
        }),
      });
      const json = await res.json();
      if (json.success && (json.data || json.contact)) {
        const contact = json.contact || json.data;
        applyContactToTarget(contact, target);
        setShowContactDropdown(false);
        setShowEditContactDropdown(false);
        notify("success", `Saved "${contact.name}" to client directory.`);
      } else {
        notify("error", json.error || "Failed to register client.");
      }
    } catch (e: any) {
      notify("error", e.message || "Failed to register contact.");
    } finally {
      setIsRegisteringContact(false);
    }
  };

  const handleOpenEditModal = (quote: any) => {
    setEditingQuotationId(quote.id);
    setEditForm({
      customerName: quote.customerName || "",
      customerEmail: quote.customerEmail || "",
      customerPhone: quote.customerPhone || "",
      clientId: quote.clientId || "",
      consumerId: quote.consumerId || "",
      expiryDate: quote.expiryDate ? new Date(quote.expiryDate).toISOString().slice(0, 10) : "",
      notes: quote.notes || "",
      terms: quote.terms || "",
      status: quote.status || "PENDING",
      items:
        quote.items && quote.items.length > 0
          ? quote.items.map((it: any) => ({
              description: it.description,
              quantity: it.quantity,
              unitPrice: it.unitPrice,
              taxRate: it.taxRate || 0,
              discount: it.discount || 0,
              productId: it.productId || "",
              marketplaceListingId: it.marketplaceListingId || null,
            }))
          : [createEmptyItem()],
    });
    setIsEditModalOpen(true);
  };

  const handleEditAddItem = () => {
    setEditForm((prev) => ({ ...prev, items: [...prev.items, createEmptyItem()] }));
  };

  const handleEditRemoveItem = (index: number) => {
    if (editForm.items.length <= 1) return;
    setEditForm((prev) => ({
      ...prev,
      items: prev.items.filter((_, idx) => idx !== index),
    }));
  };

  const handleEditItemChange = (index: number, field: string, value: any) => {
    setEditForm((prev) => {
      const next = [...prev.items];
      next[index] = { ...next[index], [field]: value };
      return { ...prev, items: next };
    });
  };

  const handleSaveEditQuotation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingQuotationId) return;
    if (!editForm.customerName.trim()) {
      notify("error", "Customer name is required.");
      return;
    }
    if (editForm.items.some((it) => !it.description.trim() || Number(it.unitPrice) <= 0)) {
      notify("error", "Please ensure all items have a description and valid price.");
      return;
    }

    try {
      setIsSubmittingEdit(true);
      const res = await fetch(`/api/admin/quotations/${editingQuotationId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(editForm),
      });
      const json = await res.json();
      if (json.success) {
        setIsEditModalOpen(false);
        setEditingQuotationId(null);
        notify("success", "Quotation updated.");
        fetchQuotations();
      } else {
        notify("error", json.error || "Failed to save quotation changes.");
      }
    } catch (err: any) {
      notify("error", err.message || "Failed to save quotation changes.");
    } finally {
      setIsSubmittingEdit(false);
    }
  };

  const handleCreateQuotation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.customerName.trim()) {
      notify("error", "Customer name is required.");
      return;
    }
    if (form.items.some((it) => !it.description.trim() || Number(it.unitPrice) <= 0)) {
      notify("error", "Please ensure all items have a description and valid price.");
      return;
    }

    try {
      setIsSubmitting(true);
      const res = await fetch("/api/admin/quotations", {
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
          expiryDate: getDefaultExpiryDate(),
          notes: "",
          terms: DEFAULT_TERMS,
          items: [createEmptyItem()],
        });
        notify("success", "Quotation created.");
        fetchQuotations();
      } else {
        notify("error", json.error || "Failed to create quotation.");
      }
    } catch (err: any) {
      notify("error", err.message || "Failed to create quotation.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleAiAutoFill = async (target: "CREATE" | "EDIT" = "CREATE") => {
    if (!aiPrompt.trim()) return;
    try {
      setIsAiGenerating(true);
      setAiFeedback(null);
      const res = await fetch("/api/documents/ai-populate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: aiPrompt,
          documentType: "QUOTATION",
          currency,
          companyId,
        }),
      });
      const json = await res.json();
      if (json.success && json.data) {
        const data = json.data;
        const patchFn = (prev: any) => ({
          ...prev,
          customerName: data.customerName || prev.customerName,
          customerEmail: data.customerEmail || prev.customerEmail,
          customerPhone: data.customerPhone || prev.customerPhone,
          expiryDate: data.dueDate || prev.expiryDate,
          terms: data.terms || prev.terms,
          notes: data.notes || prev.notes,
          items: data.items && data.items.length > 0 ? data.items : prev.items,
        });
        if (target === "CREATE") {
          setForm(patchFn);
        } else {
          setEditForm(patchFn);
        }
        setAiFeedback(`Populated via ${json.source || "AI Assistant"}. Review and adjust any details.`);
        setTimeout(() => {
          setIsAiOpen(false);
          setAiFeedback(null);
        }, 2000);
      } else {
        setAiFeedback(json.error || "Failed to generate quotation details.");
      }
    } catch (e: any) {
      setAiFeedback(e.message || "Failed to call AI assistant.");
    } finally {
      setIsAiGenerating(false);
    }
  };

  const confirmConvertToInvoice = async () => {
    if (!pendingConvertQuote) return;
    const quote = pendingConvertQuote;
    try {
      setIsConverting(true);
      const res = await fetch(`/api/admin/quotations/${quote.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "CONVERT_TO_INVOICE" }),
      });
      const json = await res.json();
      if (json.success) {
        setPendingConvertQuote(null);
        setIsViewModalOpen(false);
        notify("success", `Generated Invoice #${json.data.invoice.invoiceNumber}.`);
        fetchQuotations();
      } else {
        notify("error", json.error || "Failed to convert quotation.");
      }
    } catch (err: any) {
      notify("error", err.message || "Conversion failed.");
    } finally {
      setIsConverting(false);
    }
  };

  const handleExecuteShare = async () => {
    try {
      setIsSharing(true);
      setShareFeedback(null);

      let targetsToShare: any[] = [];
      if (shareTargetMode === "SINGLE" && targetQuotationForShare) {
        targetsToShare = [targetQuotationForShare];
      } else if (shareTargetMode === "PENDING") {
        targetsToShare = quotations.filter(
          (q) => q.status === "DRAFT" || q.status === "SENT" || q.status === "PENDING"
        );
      } else {
        targetsToShare = quotations;
      }

      if (targetsToShare.length === 0) {
        setShareFeedback("No quotations found to share.");
        return;
      }

      const recipients = targetsToShare.map((q) => ({
        name: q.customerName || "Valued Client",
        email: q.customerEmail || undefined,
        phone: q.customerPhone || undefined,
        sourceEntityId: q.id,
      }));

      const res = await fetch("/api/documents/share", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyId,
          documentType: "QUOTATION",
          channel: shareChannel,
          customMessage: customShareMessage.trim() || undefined,
          recipients,
        }),
      });

      const json = await res.json();
      if (json.success) {
        setShareFeedback(json.message || "Quotations dispatched.");
        setTimeout(() => {
          setIsShareModalOpen(false);
          setShareFeedback(null);
        }, 2000);
      } else {
        setShareFeedback(`Error: ${json.error || "Failed to share documents"}`);
      }
    } catch (err: any) {
      setShareFeedback(`Network error: ${err.message}`);
    } finally {
      setIsSharing(false);
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "ACCEPTED":
        return (
          <span className="px-2.5 py-1 rounded-full text-[10px] font-extrabold uppercase tracking-wider bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-500/25">
            Accepted
          </span>
        );
      case "CONVERTED":
        return (
          <span className="px-2.5 py-1 rounded-full text-[10px] font-extrabold uppercase tracking-wider bg-indigo-50 dark:bg-indigo-500/10 text-indigo-700 dark:text-indigo-400 border border-indigo-200 dark:border-indigo-500/25">
            Converted
          </span>
        );
      case "SENT":
        return (
          <span className="px-2.5 py-1 rounded-full text-[10px] font-extrabold uppercase tracking-wider bg-sky-50 dark:bg-sky-500/10 text-sky-700 dark:text-sky-400 border border-sky-200 dark:border-sky-500/25">
            Sent
          </span>
        );
      case "EXPIRED":
        return (
          <span className="px-2.5 py-1 rounded-full text-[10px] font-extrabold uppercase tracking-wider bg-rose-50 dark:bg-rose-500/10 text-rose-700 dark:text-rose-400 border border-rose-200 dark:border-rose-500/25">
            Expired
          </span>
        );
      default:
        return (
          <span className="px-2.5 py-1 rounded-full text-[10px] font-extrabold uppercase tracking-wider bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 border border-zinc-200 dark:border-zinc-700">
            {status || "Draft"}
          </span>
        );
    }
  };

  return (
    <div className="min-h-screen bg-zinc-50 dark:bg-zinc-950 p-4 sm:p-6 lg:p-8 text-zinc-900 dark:text-zinc-100 transition-colors">
      {/* Toast Feedback */}
      {toast && (
        <div
          className={`fixed bottom-5 right-5 z-[60] px-4 py-3 rounded-2xl border text-xs font-bold flex items-center gap-2.5 ${
            toast.type === "success"
              ? "bg-emerald-50 dark:bg-emerald-950/90 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30"
              : "bg-rose-50 dark:bg-rose-950/90 text-rose-800 dark:text-rose-300 border-rose-200 dark:border-rose-500/30"
          }`}
        >
          <span>{toast.message}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="opacity-70 hover:opacity-100 cursor-pointer"
            aria-label="Dismiss notification"
          >
            <XMarkIcon className="w-4 h-4" />
          </button>
        </div>
      )}

      <div className="max-w-7xl mx-auto space-y-6 sm:space-y-8">
        {/* TOP HEADER */}
        <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 border-b border-zinc-200 dark:border-zinc-800 pb-6">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="h-2 w-2 rounded-full bg-indigo-600 dark:bg-indigo-400" />
              <span className="text-[11px] font-extrabold uppercase tracking-widest text-indigo-600 dark:text-indigo-400">
                Commercial Pipeline
              </span>
            </div>
            <h1 className="text-2xl sm:text-4xl font-extrabold text-zinc-900 dark:text-white tracking-tight">
              Quotations &amp; Estimates
            </h1>
            <p className="text-xs sm:text-sm text-zinc-500 dark:text-zinc-400 mt-1">
              Issue formal estimates, track validity dates, and convert accepted quotes into invoices for{" "}
              <strong className="font-semibold text-zinc-800 dark:text-zinc-200">{companyName}</strong>.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 w-full lg:w-auto">
            <button
              type="button"
              onClick={fetchQuotations}
              className="p-2.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition cursor-pointer"
              title="Refresh Quotations"
              aria-label="Refresh Quotations"
            >
              <ArrowPathIcon className={`w-4 h-4 ${loading ? "animate-spin text-indigo-600 dark:text-indigo-400" : ""}`} />
            </button>

            <button
              type="button"
              onClick={() => {
                setShareTargetMode("ALL");
                setTargetQuotationForShare(null);
                setShareFeedback(null);
                setIsShareModalOpen(true);
              }}
              disabled={quotations.length === 0}
              className="flex-1 sm:flex-initial flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-800 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-xs font-bold transition disabled:opacity-40 cursor-pointer"
              title="Share quotations via WhatsApp or Email"
            >
              <ShareIcon className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              <span>Share Quotes</span>
            </button>

            <button
              type="button"
              onClick={() => setIsCreateModalOpen(true)}
              className="flex-1 sm:flex-initial flex items-center justify-center gap-2 px-5 py-2.5 bg-indigo-600 hover:bg-indigo-500 dark:bg-indigo-500 dark:hover:bg-indigo-400 text-white dark:text-zinc-950 text-xs font-extrabold uppercase tracking-wider rounded-xl transition cursor-pointer"
            >
              <PlusIcon className="w-4 h-4 stroke-[2.5]" />
              <span>New Quote</span>
            </button>
          </div>
        </div>

        {/* METRICS CARDS */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <div className="bg-white dark:bg-zinc-900/80 rounded-2xl p-5 border border-zinc-200 dark:border-zinc-800">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              Total Pipeline Value
            </span>
            <div className="text-2xl sm:text-3xl font-extrabold font-mono tabular-nums text-zinc-900 dark:text-white mt-1.5">
              {currency} {Number(metrics.totalQuoted || 0).toLocaleString()}
            </div>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
              Cumulative estimates created
            </p>
          </div>

          <div className="bg-white dark:bg-zinc-900/80 rounded-2xl p-5 border border-zinc-200 dark:border-zinc-800">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              Accepted Quoted Volume
            </span>
            <div className="text-2xl sm:text-3xl font-extrabold font-mono tabular-nums text-emerald-600 dark:text-emerald-400 mt-1.5">
              {currency} {Number(metrics.totalAccepted || 0).toLocaleString()}
            </div>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
              Approved by clients
            </p>
          </div>

          <div className="bg-white dark:bg-zinc-900/80 rounded-2xl p-5 border border-zinc-200 dark:border-zinc-800 sm:col-span-2 lg:col-span-1">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              Active Proposals
            </span>
            <div className="text-2xl sm:text-3xl font-extrabold font-mono tabular-nums text-indigo-600 dark:text-indigo-400 mt-1.5">
              {quotations.length}
            </div>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
              {pendingQuotesCount} awaiting response
            </p>
          </div>
        </div>

        {/* FILTER & SEARCH BAR */}
        <div className="flex flex-col md:flex-row justify-between items-stretch md:items-center gap-3">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0">
            {["All", "DRAFT", "SENT", "ACCEPTED", "CONVERTED", "EXPIRED"].map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setFilterStatus(st)}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition cursor-pointer ${
                  filterStatus === st
                    ? "bg-indigo-600 dark:bg-indigo-500 text-white dark:text-zinc-950"
                    : "bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-400 border border-zinc-200 dark:border-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                }`}
              >
                {st}
              </button>
            ))}
          </div>

          <div className="w-full md:w-72 relative">
            <MagnifyingGlassIcon className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search quote # or client..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && fetchQuotations()}
              className="w-full pl-9 pr-4 py-2 rounded-xl text-xs font-semibold border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-white focus:outline-none focus:border-indigo-500"
            />
          </div>
        </div>

        {/* QUOTATIONS TABLE */}
        <div className="bg-white dark:bg-zinc-900/70 rounded-3xl border border-zinc-200 dark:border-zinc-800 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-zinc-50 dark:bg-zinc-950/80 text-zinc-500 dark:text-zinc-400 font-extrabold uppercase tracking-wider text-[11px] border-b border-zinc-200 dark:border-zinc-800">
                <tr>
                  <th className="py-3.5 px-4">Quote #</th>
                  <th className="py-3.5 px-4">Client</th>
                  <th className="py-3.5 px-4">Issue Date</th>
                  <th className="py-3.5 px-4">Valid Until</th>
                  <th className="py-3.5 px-4 text-right">Total Amount</th>
                  <th className="py-3.5 px-4 text-center">Status</th>
                  <th className="py-3.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800/80">
                {quotations.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-14 text-center text-zinc-500 dark:text-zinc-400 font-semibold">
                      {loading ? "Loading quotations..." : "No quotations found. Click New Quote to begin."}
                    </td>
                  </tr>
                ) : (
                  quotations.map((q) => (
                    <tr
                      key={q.id}
                      className="hover:bg-zinc-50/80 dark:hover:bg-zinc-950/50 transition"
                    >
                      <td className="py-3.5 px-4 font-mono font-extrabold text-indigo-600 dark:text-indigo-400">
                        {q.quotationNumber}
                      </td>
                      <td className="py-3.5 px-4 font-bold text-zinc-900 dark:text-white">
                        {q.customerName}
                      </td>
                      <td className="py-3.5 px-4 font-mono text-zinc-500 dark:text-zinc-400">
                        {new Date(q.issueDate).toLocaleDateString()}
                      </td>
                      <td className="py-3.5 px-4 font-mono text-zinc-500 dark:text-zinc-400">
                        {new Date(q.expiryDate).toLocaleDateString()}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono font-extrabold tabular-nums text-zinc-900 dark:text-white">
                        {currency} {Number(q.totalAmount || 0).toLocaleString()}
                      </td>
                      <td className="py-3.5 px-4 text-center">{getStatusBadge(q.status)}</td>
                      <td className="py-3.5 px-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedQuotation(q);
                              setIsViewModalOpen(true);
                            }}
                            className="px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 hover:bg-zinc-100 dark:bg-zinc-950 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-200 font-bold transition cursor-pointer"
                            title="View details"
                          >
                            View
                          </button>
                          <button
                            type="button"
                            onClick={() => handleOpenEditModal(q)}
                            className="p-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 hover:bg-amber-50 dark:bg-zinc-950 dark:hover:bg-amber-500/10 text-amber-600 dark:text-amber-400 transition cursor-pointer"
                            title="Edit quotation"
                          >
                            <PencilSquareIcon className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setPreviewQuotation(q)}
                            className="p-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 hover:bg-indigo-50 dark:bg-zinc-950 dark:hover:bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 transition cursor-pointer"
                            title="PDF Preview & Print"
                          >
                            <PrinterIcon className="w-4 h-4" />
                          </button>
                          <a
                            href={`/api/documents/quotation/${q.id}/pdf?download=true`}
                            className="p-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 hover:bg-zinc-100 dark:bg-zinc-950 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-300 transition"
                            title="Download PDF"
                          >
                            <ArrowDownTrayIcon className="w-4 h-4" />
                          </a>
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedQuotation(q);
                              setTargetQuotationForShare(q);
                              setShareTargetMode("SINGLE");
                              setShareFeedback(null);
                              setIsShareModalOpen(true);
                            }}
                            className="p-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 hover:bg-emerald-50 dark:bg-zinc-950 dark:hover:bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 transition cursor-pointer"
                            title="Share via WhatsApp or Email"
                          >
                            <ShareIcon className="w-4 h-4" />
                          </button>
                          {q.status !== "CONVERTED" && (
                            <button
                              type="button"
                              onClick={() => setPendingConvertQuote(q)}
                              disabled={isConverting}
                              className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white dark:text-zinc-950 font-extrabold text-[11px] flex items-center gap-1 transition cursor-pointer"
                              title="Convert to invoice"
                            >
                              <ArrowRightCircleIcon className="w-3.5 h-3.5" />
                              <span>Convert</span>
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

        {/* CONFIRM CONVERT TO INVOICE DIALOG */}
        {pendingConvertQuote && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-950/65 dark:bg-black/80 backdrop-blur-xs"
            onClick={(e) => {
              if (e.target === e.currentTarget && !isConverting) setPendingConvertQuote(null);
            }}
          >
            <div className="w-full max-w-md rounded-3xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 p-6 space-y-4">
              <div className="space-y-1">
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                  Convert Quotation
                </span>
                <h3 className="text-lg font-extrabold text-zinc-900 dark:text-white">
                  Create Invoice from {pendingConvertQuote.quotationNumber}?
                </h3>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
                  This will generate a formal invoice for{" "}
                  <strong className="text-zinc-800 dark:text-zinc-200">
                    {pendingConvertQuote.customerName}
                  </strong>{" "}
                  ({currency} {Number(pendingConvertQuote.totalAmount || 0).toLocaleString()}) with the same line items.
                </p>
              </div>
              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  disabled={isConverting}
                  onClick={() => setPendingConvertQuote(null)}
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-zinc-100 dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-800 transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={isConverting}
                  onClick={confirmConvertToInvoice}
                  className="px-5 py-2 rounded-xl text-xs font-extrabold bg-emerald-600 hover:bg-emerald-500 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white dark:text-zinc-950 transition disabled:opacity-50 cursor-pointer"
                >
                  {isConverting ? "Converting..." : "Confirm & Convert"}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* MODAL: CREATE QUOTATION */}
        {isCreateModalOpen && (
          <div
            className="fixed inset-0 bg-zinc-950/70 dark:bg-black/80 backdrop-blur-xs z-50 flex items-end sm:items-center justify-center sm:p-4 overflow-y-auto"
            onClick={(e) => {
              if (e.target === e.currentTarget) setIsCreateModalOpen(false);
            }}
          >
            <div className="bg-white dark:bg-zinc-950 rounded-t-3xl sm:rounded-3xl max-w-3xl w-full p-5 sm:p-8 space-y-6 border-t sm:border border-zinc-200 dark:border-zinc-800 my-auto max-h-[94dvh] overflow-y-auto">
              <div className="flex justify-between items-center border-b border-zinc-200 dark:border-zinc-800 pb-4">
                <div>
                  <span className="text-[11px] font-extrabold uppercase text-indigo-600 dark:text-indigo-400 tracking-wider">
                    Proposal Generation
                  </span>
                  <h3 className="text-xl font-extrabold text-zinc-900 dark:text-white">
                    Create Commercial Quotation
                  </h3>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setIsAiOpen(!isAiOpen)}
                    className="px-3 py-1.5 rounded-xl text-xs font-extrabold bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-500/30 hover:bg-indigo-100 dark:hover:bg-indigo-500/25 flex items-center gap-1.5 transition cursor-pointer"
                  >
                    <SparklesIcon className="h-3.5 w-3.5" />
                    <span>AI Auto-Fill</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsCreateModalOpen(false)}
                    className="p-1.5 rounded-xl text-zinc-400 hover:text-zinc-800 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800 transition cursor-pointer"
                    aria-label="Close create quotation modal"
                  >
                    <XMarkIcon className="w-5 h-5" />
                  </button>
                </div>
              </div>

              {/* AI Auto-Fill Drawer */}
              {isAiOpen && (
                <div className="p-4 bg-zinc-50 dark:bg-zinc-900 rounded-2xl border border-indigo-200 dark:border-indigo-500/30 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-extrabold text-indigo-600 dark:text-indigo-400 flex items-center gap-1.5">
                      <SparklesIcon className="h-4 w-4" />
                      <span>AI Proposal Assistant</span>
                    </span>
                    <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                      Describe items, quantities &amp; client
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {[
                      "Commercial office network cabling & Wi-Fi setup",
                      "Solar backup power with 5kVA inverter and lithium battery",
                      "Annual IT maintenance contract with monthly SLA support",
                    ].map((sample, i) => (
                      <button
                        key={i}
                        type="button"
                        onClick={() => setAiPrompt(sample)}
                        className="text-[11px] px-2.5 py-1 rounded-lg bg-white dark:bg-zinc-950 hover:bg-indigo-50 dark:hover:bg-indigo-500/10 text-zinc-700 dark:text-zinc-300 border border-zinc-200 dark:border-zinc-800 transition text-left truncate max-w-xs cursor-pointer"
                      >
                        {sample}
                      </button>
                    ))}
                  </div>

                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={aiPrompt}
                      onChange={(e) => setAiPrompt(e.target.value)}
                      placeholder="e.g., 10 executive desks at 25000 and 10 ergonomic chairs at 12000"
                      className="flex-1 text-xs rounded-xl px-3.5 py-2.5 border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 text-zinc-900 dark:text-white focus:outline-none focus:border-indigo-500"
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && !isAiGenerating) {
                          e.preventDefault();
                          handleAiAutoFill("CREATE");
                        }
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => handleAiAutoFill("CREATE")}
                      disabled={isAiGenerating}
                      className="px-4 py-2.5 rounded-xl text-xs font-extrabold bg-indigo-600 hover:bg-indigo-500 dark:bg-indigo-500 dark:hover:bg-indigo-400 text-white dark:text-zinc-950 disabled:opacity-50 flex items-center justify-center gap-1.5 transition cursor-pointer"
                    >
                      {isAiGenerating ? (
                        <>
                          <ArrowPathIcon className="h-3.5 w-3.5 animate-spin" />
                          <span>Generating...</span>
                        </>
                      ) : (
                        <>
                          <SparklesIcon className="h-3.5 w-3.5" />
                          <span>Generate</span>
                        </>
                      )}
                    </button>
                  </div>
                  {aiFeedback && (
                    <div className="text-xs font-semibold text-indigo-600 dark:text-indigo-400">
                      {aiFeedback}
                    </div>
                  )}
                </div>
              )}

              <form onSubmit={handleCreateQuotation} className="space-y-6 text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {/* Customer Combobox */}
                  <div className="relative">
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <label className="block font-bold text-zinc-700 dark:text-zinc-300">
                        Customer / Entity Name *
                      </label>
                      <div className="flex items-center gap-2">
                        {form.customerName.trim() && !form.clientId && (
                          <button
                            type="button"
                            onClick={() =>
                              handleRegisterContact(
                                form.customerName,
                                form.customerEmail,
                                form.customerPhone,
                                "CREATE"
                              )
                            }
                            disabled={isRegisteringContact}
                            className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1 cursor-pointer"
                          >
                            <UserPlusIcon className="h-3.5 w-3.5" />
                            <span>{isRegisteringContact ? "Saving..." : "Save Client"}</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setNewCustomerTarget("CREATE");
                            setNewCustomerForm({ name: "", email: "", phone: "" });
                            setIsNewCustomerModalOpen(true);
                          }}
                          className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 hover:underline flex items-center gap-1 cursor-pointer"
                        >
                          <UserPlusIcon className="h-3.5 w-3.5" />
                          <span>+ New</span>
                        </button>
                      </div>
                    </div>

                    <div className="relative">
                      <input
                        type="text"
                        required
                        placeholder="Search existing client or type new..."
                        value={form.customerName}
                        onChange={(e) => {
                          const val = e.target.value;
                          setForm({ ...form, customerName: val, clientId: "" });
                          searchContacts(val);
                        }}
                        onFocus={() => {
                          if (contactResults.length > 0) setShowContactDropdown(true);
                        }}
                        className="w-full p-2.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-zinc-900 dark:text-white focus:outline-none focus:border-indigo-500"
                      />
                      {isSearchingContacts && (
                        <ArrowPathIcon className="h-4 w-4 text-indigo-500 animate-spin absolute right-3 top-3" />
                      )}
                    </div>

                    {showContactDropdown && contactResults.length > 0 && (
                      <div className="absolute left-0 right-0 top-full mt-1.5 z-40 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl overflow-hidden max-h-56 overflow-y-auto">
                        <div className="px-3 py-1.5 text-[10px] font-extrabold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 bg-zinc-50 dark:bg-zinc-950 border-b border-zinc-200 dark:border-zinc-800 flex justify-between">
                          <span>Directory Matches</span>
                          <button
                            type="button"
                            onClick={() => setShowContactDropdown(false)}
                            className="hover:text-zinc-900 dark:hover:text-white cursor-pointer"
                          >
                            Close
                          </button>
                        </div>
                        {contactResults.map((c) => (
                          <button
                            key={c.id}
                            type="button"
                            onClick={() => {
                              applyContactToTarget(c, "CREATE");
                              setShowContactDropdown(false);
                            }}
                            className="w-full text-left px-3 py-2.5 hover:bg-zinc-50 dark:hover:bg-zinc-800/70 border-b border-zinc-100 dark:border-zinc-800/70 transition flex items-center justify-between gap-2 cursor-pointer"
                          >
                            <div className="truncate">
                              <div className="font-bold text-zinc-900 dark:text-white flex items-center gap-1.5">
                                <UserIcon className="h-3.5 w-3.5 text-zinc-400" />
                                <span>{c.name}</span>
                              </div>
                              <div className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                                {c.email || "No email"} • {c.phone || "No phone"}
                              </div>
                            </div>
                            <span className="text-[10px] px-2 py-0.5 rounded-full font-extrabold uppercase bg-indigo-50 dark:bg-indigo-500/10 text-indigo-700 dark:text-indigo-400 border border-indigo-200/80 dark:border-indigo-500/25 shrink-0">
                              {c.type}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <div>
                    <label className="block font-bold mb-1.5 text-zinc-700 dark:text-zinc-300">
                      Validity Expiry Date *
                    </label>
                    <input
                      type="date"
                      required
                      value={form.expiryDate}
                      onChange={(e) => setForm({ ...form, expiryDate: e.target.value })}
                      className="w-full p-2.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-zinc-900 dark:text-white focus:outline-none focus:border-indigo-500"
                    />
                  </div>

                  <div>
                    <label className="block font-bold mb-1.5 text-zinc-700 dark:text-zinc-300">
                      Contact Email
                    </label>
                    <input
                      type="email"
                      placeholder="client@example.com"
                      value={form.customerEmail}
                      onChange={(e) => setForm({ ...form, customerEmail: e.target.value })}
                      className="w-full p-2.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-zinc-900 dark:text-white focus:outline-none focus:border-indigo-500"
                    />
                  </div>

                  <div>
                    <label className="block font-bold mb-1.5 text-zinc-700 dark:text-zinc-300">
                      Contact Phone
                    </label>
                    <input
                      type="text"
                      placeholder="+254 700 000 000"
                      value={form.customerPhone}
                      onChange={(e) => setForm({ ...form, customerPhone: e.target.value })}
                      className="w-full p-2.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-zinc-900 dark:text-white focus:outline-none focus:border-indigo-500"
                    />
                  </div>
                </div>

                {/* Line Items */}
                <div className="space-y-3">
                  <div className="flex flex-wrap justify-between items-center gap-2">
                    <h4 className="font-extrabold uppercase text-[11px] text-indigo-600 dark:text-indigo-400 tracking-wider">
                      Line Items &amp; Deliverables
                    </h4>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleOpenProductPicker("CREATE")}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-zinc-800 dark:text-zinc-200 border border-zinc-200 dark:border-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-800 font-bold text-xs transition cursor-pointer"
                      >
                        <BuildingStorefrontIcon className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                        <span>Catalog</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleAddItem}
                        className="flex items-center gap-1 px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 dark:bg-indigo-500 dark:hover:bg-indigo-400 text-white dark:text-zinc-950 font-extrabold text-xs transition cursor-pointer"
                      >
                        <PlusIcon className="w-3.5 h-3.5 stroke-[2.5]" />
                        <span>Add Item</span>
                      </button>
                    </div>
                  </div>

                  <div className="space-y-2.5">
                    {form.items.map((it, idx) => {
                      const gross = (Number(it.quantity) || 1) * (Number(it.unitPrice) || 0);
                      const disc = gross * ((Number(it.discount) || 0) / 100);
                      const lineNet = gross - disc;
                      const lineTax = lineNet * ((Number(it.taxRate) || 0) / 100);
                      const lineTotal = lineNet + lineTax;

                      return (
                        <div
                          key={idx}
                          className="p-3.5 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/70"
                        >
                          <div className="grid grid-cols-12 gap-2.5 items-center">
                            <div className="col-span-12 sm:col-span-5">
                              <div className="flex items-center justify-between mb-1">
                                <label className="block text-[10px] font-bold uppercase text-zinc-500 dark:text-zinc-400">
                                  Description
                                </label>
                                <button
                                  type="button"
                                  onClick={() => handleOpenProductPicker("CREATE", idx)}
                                  className="text-[10px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1 cursor-pointer"
                                >
                                  <ShoppingBagIcon className="h-3 w-3" />
                                  <span>Pick</span>
                                </button>
                              </div>
                              <input
                                type="text"
                                required
                                placeholder="Deliverable description"
                                value={it.description}
                                onChange={(e) => handleItemChange(idx, "description", e.target.value)}
                                className="w-full text-xs p-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 text-zinc-900 dark:text-white"
                              />
                            </div>

                            <div className="col-span-4 sm:col-span-2">
                              <label className="block text-[10px] font-bold uppercase text-zinc-500 dark:text-zinc-400 mb-1">
                                Qty
                              </label>
                              <input
                                type="number"
                                min="1"
                                step="any"
                                required
                                value={it.quantity}
                                onChange={(e) => handleItemChange(idx, "quantity", Number(e.target.value))}
                                className="w-full text-xs p-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 text-zinc-900 dark:text-white text-center font-mono font-bold"
                              />
                            </div>

                            <div className="col-span-4 sm:col-span-2">
                              <label className="block text-[10px] font-bold uppercase text-zinc-500 dark:text-zinc-400 mb-1">
                                Rate ({currency})
                              </label>
                              <input
                                type="number"
                                min="0"
                                step="any"
                                required
                                value={it.unitPrice}
                                onChange={(e) => handleItemChange(idx, "unitPrice", Number(e.target.value))}
                                className="w-full text-xs p-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 text-zinc-900 dark:text-white font-mono font-bold"
                              />
                            </div>

                            <div className="col-span-2 sm:col-span-1">
                              <label className="block text-[10px] font-bold uppercase text-zinc-500 dark:text-zinc-400 mb-1">
                                Tax%
                              </label>
                              <input
                                type="number"
                                min="0"
                                max="100"
                                step="any"
                                value={it.taxRate ?? 16}
                                onChange={(e) => handleItemChange(idx, "taxRate", Number(e.target.value))}
                                className="w-full text-xs p-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 text-zinc-900 dark:text-white text-center font-mono"
                              />
                            </div>

                            <div className="col-span-2 sm:col-span-1">
                              <label className="block text-[10px] font-bold uppercase text-zinc-500 dark:text-zinc-400 mb-1">
                                Disc%
                              </label>
                              <input
                                type="number"
                                min="0"
                                max="100"
                                step="any"
                                value={it.discount ?? 0}
                                onChange={(e) => handleItemChange(idx, "discount", Number(e.target.value))}
                                className="w-full text-xs p-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 text-zinc-900 dark:text-white text-center font-mono"
                              />
                            </div>

                            <div className="col-span-12 sm:col-span-1 flex items-center justify-between sm:justify-end gap-1.5 pt-2 sm:pt-4">
                              <div className="text-right font-mono tabular-nums">
                                <span className="font-extrabold text-xs text-zinc-900 dark:text-white block">
                                  {lineTotal.toLocaleString(undefined, { maximumFractionDigits: 1 })}
                                </span>
                                {disc > 0 && (
                                  <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-bold block">
                                    -{disc.toLocaleString(undefined, { maximumFractionDigits: 0 })}
                                  </span>
                                )}
                              </div>
                              {form.items.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() => handleRemoveItem(idx)}
                                  className="p-1.5 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 rounded-lg cursor-pointer"
                                  title="Remove item"
                                >
                                  <TrashIcon className="w-4 h-4" />
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Totals */}
                <div className="flex justify-end pt-2">
                  <div className="w-full sm:w-80 space-y-2 p-4 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/80 font-mono tabular-nums">
                    <div className="flex justify-between text-zinc-500 dark:text-zinc-400 text-xs">
                      <span>Gross Subtotal:</span>
                      <span className="font-bold text-zinc-800 dark:text-zinc-200">
                        {currency} {computedTotals.gross.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                      </span>
                    </div>
                    {computedTotals.discount > 0 && (
                      <div className="flex justify-between text-emerald-600 dark:text-emerald-400 font-bold text-xs">
                        <span>Discounts:</span>
                        <span>
                          - {currency} {computedTotals.discount.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                        </span>
                      </div>
                    )}
                    <div className="flex justify-between text-zinc-600 dark:text-zinc-300 text-xs">
                      <span>Net Taxable:</span>
                      <span className="font-bold">
                        {currency} {computedTotals.subtotal.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                      </span>
                    </div>
                    <div className="flex justify-between text-zinc-500 dark:text-zinc-400 text-xs">
                      <span>Estimated Tax:</span>
                      <span className="font-bold">
                        {currency} {computedTotals.tax.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                      </span>
                    </div>
                    <div className="flex justify-between font-extrabold text-sm pt-2 border-t border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-white">
                      <span>Total Quote:</span>
                      <span className="text-indigo-600 dark:text-indigo-400">
                        {currency} {computedTotals.total.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Terms */}
                <div>
                  <label className="block font-bold mb-1.5 text-zinc-700 dark:text-zinc-300">
                    Terms &amp; Conditions
                  </label>
                  <input
                    type="text"
                    value={form.terms}
                    onChange={(e) => setForm({ ...form, terms: e.target.value })}
                    className="w-full p-2.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-zinc-900 dark:text-white"
                  />
                </div>

                <div className="flex justify-end gap-2.5 pt-4 border-t border-zinc-200 dark:border-zinc-800">
                  <button
                    type="button"
                    onClick={() => setIsCreateModalOpen(false)}
                    className="px-5 py-2.5 rounded-xl font-bold bg-zinc-100 dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-800 transition cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="px-6 py-2.5 bg-indigo-600 hover:bg-indigo-500 dark:bg-indigo-500 dark:hover:bg-indigo-400 text-white dark:text-zinc-950 rounded-xl font-extrabold transition disabled:opacity-50 cursor-pointer"
                  >
                    {isSubmitting ? "Generating..." : "Generate Quotation"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* MODAL: VIEW QUOTATION */}
        {isViewModalOpen && selectedQuotation && (
          <div
            className="fixed inset-0 bg-zinc-950/70 dark:bg-black/80 backdrop-blur-xs z-50 flex items-end sm:items-center justify-center sm:p-4 overflow-y-auto"
            onClick={(e) => {
              if (e.target === e.currentTarget) setIsViewModalOpen(false);
            }}
          >
            <div className="bg-white dark:bg-zinc-950 rounded-t-3xl sm:rounded-3xl max-w-2xl w-full p-5 sm:p-8 space-y-6 border-t sm:border border-zinc-200 dark:border-zinc-800 my-auto max-h-[94dvh] overflow-y-auto">
              <div className="flex justify-between items-start gap-4 border-b border-zinc-200 dark:border-zinc-800 pb-4">
                <div>
                  <div className="flex items-center gap-2 text-indigo-600 dark:text-indigo-400 font-extrabold text-lg sm:text-xl">
                    <ClipboardDocumentCheckIcon className="w-6 h-6" />
                    <span>{companyName}</span>
                  </div>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                    Commercial Quotation &amp; Estimate
                  </p>
                </div>
                <div className="text-right font-mono">
                  <span className="text-lg sm:text-xl font-extrabold text-zinc-900 dark:text-white">
                    {selectedQuotation.quotationNumber}
                  </span>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
                    Issued: {new Date(selectedQuotation.issueDate).toLocaleDateString()}
                  </p>
                  <p className="text-xs text-rose-600 dark:text-rose-400 font-bold">
                    Valid Until: {new Date(selectedQuotation.expiryDate).toLocaleDateString()}
                  </p>
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs">
                <span className="font-extrabold text-zinc-500 dark:text-zinc-400 uppercase text-[10px] tracking-wider">
                  Client / Recipient
                </span>
                <div className="text-base font-extrabold text-zinc-900 dark:text-white mt-1">
                  {selectedQuotation.customerName}
                </div>
                {selectedQuotation.customerEmail && (
                  <div className="text-zinc-500 dark:text-zinc-400 mt-0.5">
                    {selectedQuotation.customerEmail}
                  </div>
                )}
              </div>

              <div className="border border-zinc-200 dark:border-zinc-800 rounded-2xl overflow-hidden">
                <table className="w-full text-left text-xs">
                  <thead className="bg-zinc-50 dark:bg-zinc-900 text-zinc-500 dark:text-zinc-400 font-extrabold uppercase text-[11px]">
                    <tr>
                      <th className="py-2.5 px-3.5">Item</th>
                      <th className="py-2.5 px-3.5 text-center">Qty</th>
                      <th className="py-2.5 px-3.5 text-right">Unit Rate</th>
                      <th className="py-2.5 px-3.5 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
                    {selectedQuotation.items?.map((it: any, i: number) => (
                      <tr key={i}>
                        <td className="py-2.5 px-3.5 font-semibold text-zinc-900 dark:text-white">
                          {it.description}
                        </td>
                        <td className="py-2.5 px-3.5 text-center font-mono">{it.quantity}</td>
                        <td className="py-2.5 px-3.5 text-right font-mono tabular-nums">
                          {currency} {Number(it.unitPrice || 0).toLocaleString()}
                        </td>
                        <td className="py-2.5 px-3.5 text-right font-mono tabular-nums font-bold text-zinc-900 dark:text-white">
                          {currency} {Number(it.totalPrice || 0).toLocaleString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex justify-end text-xs font-mono tabular-nums">
                <div className="w-64 space-y-1.5 text-right">
                  <div className="flex justify-between text-zinc-500 dark:text-zinc-400">
                    <span>Subtotal:</span>
                    <span>
                      {currency} {Number(selectedQuotation.subtotal || 0).toLocaleString()}
                    </span>
                  </div>
                  <div className="flex justify-between text-zinc-500 dark:text-zinc-400">
                    <span>Tax:</span>
                    <span>
                      {currency} {Number(selectedQuotation.taxAmount || 0).toLocaleString()}
                    </span>
                  </div>
                  <div className="flex justify-between font-extrabold text-sm text-indigo-600 dark:text-indigo-400 pt-1.5 border-t border-zinc-200 dark:border-zinc-800">
                    <span>Total Estimate:</span>
                    <span>
                      {currency} {Number(selectedQuotation.totalAmount || 0).toLocaleString()}
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap justify-between items-center gap-2 pt-4 border-t border-zinc-200 dark:border-zinc-800 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setPreviewQuotation(selectedQuotation)}
                    className="flex items-center gap-1.5 px-3.5 py-2 bg-indigo-600 hover:bg-indigo-500 dark:bg-indigo-500 dark:hover:bg-indigo-400 text-white dark:text-zinc-950 rounded-xl font-extrabold transition cursor-pointer"
                  >
                    <PrinterIcon className="w-4 h-4" />
                    <span>PDF Preview</span>
                  </button>
                  <a
                    href={`/api/documents/quotation/${selectedQuotation.id}/pdf?download=true`}
                    className="flex items-center gap-1.5 px-3.5 py-2 bg-zinc-100 dark:bg-zinc-900 hover:bg-zinc-200 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-200 rounded-xl font-bold transition"
                  >
                    <ArrowDownTrayIcon className="w-4 h-4" />
                    <span>Download</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => {
                      setTargetQuotationForShare(selectedQuotation);
                      setShareTargetMode("SINGLE");
                      setShareFeedback(null);
                      setIsShareModalOpen(true);
                    }}
                    className="flex items-center gap-1.5 px-3.5 py-2 bg-emerald-600 hover:bg-emerald-500 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white dark:text-zinc-950 rounded-xl font-extrabold transition cursor-pointer"
                  >
                    <ShareIcon className="w-4 h-4" />
                    <span>Share</span>
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setIsViewModalOpen(false);
                      handleOpenEditModal(selectedQuotation);
                    }}
                    className="flex items-center gap-1.5 px-3.5 py-2 bg-amber-50 dark:bg-amber-500/10 hover:bg-amber-100 dark:hover:bg-amber-500/20 text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-500/25 rounded-xl font-bold transition cursor-pointer"
                  >
                    <PencilSquareIcon className="w-4 h-4" />
                    <span>Edit</span>
                  </button>
                  {selectedQuotation.status !== "CONVERTED" && (
                    <button
                      type="button"
                      onClick={() => setPendingConvertQuote(selectedQuotation)}
                      disabled={isConverting}
                      className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl font-extrabold transition flex items-center gap-1.5 cursor-pointer"
                    >
                      <ArrowRightCircleIcon className="w-4 h-4" />
                      <span>Convert to Invoice</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setIsViewModalOpen(false)}
                    className="px-4 py-2 bg-zinc-100 dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-800 rounded-xl font-bold transition cursor-pointer"
                  >
                    Close
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* SHARE QUOTATION(S) MODAL */}
        {isShareModalOpen && (
          <div
            className="fixed inset-0 bg-zinc-950/70 dark:bg-black/80 backdrop-blur-xs z-50 flex items-end sm:items-center justify-center sm:p-4 overflow-y-auto"
            onClick={(e) => {
              if (e.target === e.currentTarget) setIsShareModalOpen(false);
            }}
          >
            <div className="bg-white dark:bg-zinc-950 rounded-t-3xl sm:rounded-3xl max-w-lg w-full p-5 sm:p-6 space-y-5 border-t sm:border border-zinc-200 dark:border-zinc-800 my-auto text-zinc-900 dark:text-zinc-100">
              <div className="flex justify-between items-start border-b border-zinc-200 dark:border-zinc-800 pb-4">
                <div>
                  <span className="text-[11px] font-extrabold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                    Multi-Channel Distribution
                  </span>
                  <h3 className="text-base font-extrabold text-zinc-900 dark:text-white">
                    {shareTargetMode === "SINGLE" && targetQuotationForShare
                      ? `Share Quote ${targetQuotationForShare.quotationNumber}`
                      : "Share Quotations with Clients"}
                  </h3>
                  <p className="text-xs mt-0.5 text-zinc-500 dark:text-zinc-400">
                    Dispatch PDF quotations via WhatsApp and/or Email.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsShareModalOpen(false)}
                  className="p-1.5 rounded-xl text-zinc-400 hover:text-zinc-800 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800 transition cursor-pointer"
                >
                  <XMarkIcon className="h-5 w-5" />
                </button>
              </div>

              {shareTargetMode !== "SINGLE" && (
                <div className="space-y-1.5">
                  <label className="block text-xs font-bold text-zinc-700 dark:text-zinc-300">
                    Target Quotations
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setShareTargetMode("PENDING")}
                      className={`py-2 px-3 rounded-xl text-xs font-bold border transition cursor-pointer ${
                        shareTargetMode === "PENDING"
                          ? "bg-indigo-50 dark:bg-indigo-500/15 border-indigo-600 dark:border-indigo-400 text-indigo-700 dark:text-indigo-300"
                          : "border-zinc-200 dark:border-zinc-800 text-zinc-500 dark:text-zinc-400 hover:bg-zinc-50 dark:hover:bg-zinc-900"
                      }`}
                    >
                      Pending ({pendingQuotesCount})
                    </button>
                    <button
                      type="button"
                      onClick={() => setShareTargetMode("ALL")}
                      className={`py-2 px-3 rounded-xl text-xs font-bold border transition cursor-pointer ${
                        shareTargetMode === "ALL"
                          ? "bg-indigo-50 dark:bg-indigo-500/15 border-indigo-600 dark:border-indigo-400 text-indigo-700 dark:text-indigo-300"
                          : "border-zinc-200 dark:border-zinc-800 text-zinc-500 dark:text-zinc-400 hover:bg-zinc-50 dark:hover:bg-zinc-900"
                      }`}
                    >
                      All Displayed ({quotations.length})
                    </button>
                  </div>
                </div>
              )}

              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-zinc-700 dark:text-zinc-300">
                  Delivery Channel
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { key: "WHATSAPP", label: "WhatsApp", icon: ChatBubbleLeftRightIcon },
                      { key: "EMAIL", label: "Email", icon: EnvelopeIcon },
                      { key: "BOTH", label: "Both", icon: ShareIcon },
                    ] as const
                  ).map(({ key, label, icon: Icon }) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setShareChannel(key)}
                      className={`py-2 px-2.5 rounded-xl text-xs font-bold border flex items-center justify-center gap-1.5 transition cursor-pointer ${
                        shareChannel === key
                          ? "bg-emerald-50 dark:bg-emerald-500/15 border-emerald-600 dark:border-emerald-400 text-emerald-700 dark:text-emerald-300"
                          : "border-zinc-200 dark:border-zinc-800 text-zinc-500 dark:text-zinc-400 hover:bg-zinc-50 dark:hover:bg-zinc-900"
                      }`}
                    >
                      <Icon className="h-4 w-4" />
                      <span>{label}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-zinc-700 dark:text-zinc-300">
                  Custom Cover Message (Optional)
                </label>
                <textarea
                  rows={2}
                  value={customShareMessage}
                  onChange={(e) => setCustomShareMessage(e.target.value)}
                  placeholder="Add a custom note to include with the quotation..."
                  className="w-full p-2.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-xs font-medium resize-none focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex justify-between items-center text-xs">
                  <span className="font-bold text-zinc-700 dark:text-zinc-300">Recipients</span>
                  <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                    Individual PDF per quote
                  </span>
                </div>
                <div className="max-h-36 overflow-y-auto divide-y divide-zinc-100 dark:divide-zinc-800 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/70 p-2 text-xs">
                  {(shareTargetMode === "SINGLE" && targetQuotationForShare
                    ? [targetQuotationForShare]
                    : shareTargetMode === "PENDING"
                    ? quotations.filter(
                        (q) => q.status === "DRAFT" || q.status === "SENT" || q.status === "PENDING"
                      )
                    : quotations
                  ).map((q: any, idx: number) => (
                    <div key={idx} className="py-1.5 flex items-center justify-between gap-2">
                      <div className="truncate">
                        <div className="font-bold truncate text-zinc-900 dark:text-white">
                          {q.customerName}
                        </div>
                        <div className="text-[11px] font-mono text-zinc-500 dark:text-zinc-400">
                          {q.quotationNumber} • {currency} {Number(q.totalAmount || 0).toLocaleString()}
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0 font-mono text-[10px]">
                        <span
                          className={`px-1.5 py-0.5 rounded font-bold ${
                            q.customerEmail
                              ? "bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300"
                              : "bg-zinc-200/70 dark:bg-zinc-800 text-zinc-400"
                          }`}
                        >
                          Email {q.customerEmail ? "✓" : "—"}
                        </span>
                        <span
                          className={`px-1.5 py-0.5 rounded font-bold ${
                            q.customerPhone
                              ? "bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                              : "bg-zinc-200/70 dark:bg-zinc-800 text-zinc-400"
                          }`}
                        >
                          WA {q.customerPhone ? "✓" : "—"}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {shareFeedback && (
                <div
                  className={`p-3 rounded-xl text-xs font-bold border ${
                    shareFeedback.startsWith("Error") || shareFeedback.startsWith("Network")
                      ? "bg-rose-50 dark:bg-rose-500/10 text-rose-700 dark:text-rose-400 border-rose-200 dark:border-rose-500/25"
                      : "bg-emerald-50 dark:bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-500/25"
                  }`}
                >
                  {shareFeedback}
                </div>
              )}

              <div className="flex justify-end gap-2.5 pt-3 border-t border-zinc-200 dark:border-zinc-800">
                <button
                  type="button"
                  onClick={() => setIsShareModalOpen(false)}
                  disabled={isSharing}
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-zinc-100 dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-800 transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleExecuteShare}
                  disabled={isSharing}
                  className="px-5 py-2 rounded-xl text-xs font-extrabold bg-emerald-600 hover:bg-emerald-500 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white dark:text-zinc-950 transition flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                >
                  {isSharing ? (
                    <>
                      <ArrowPathIcon className="h-3.5 w-3.5 animate-spin" />
                      <span>Dispatching...</span>
                    </>
                  ) : (
                    <>
                      <ShareIcon className="h-4 w-4" />
                      <span>Send via {shareChannel}</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* EDIT QUOTATION MODAL */}
        {isEditModalOpen && (
          <div
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-zinc-950/70 dark:bg-black/80 backdrop-blur-xs overflow-y-auto"
            onClick={(e) => {
              if (e.target === e.currentTarget) setIsEditModalOpen(false);
            }}
          >
            <div className="w-full max-w-4xl max-h-[94dvh] flex flex-col rounded-t-3xl sm:rounded-3xl border-t sm:border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 overflow-hidden my-auto">
              <div className="p-5 sm:p-6 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className="h-10 w-10 rounded-2xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/25 flex items-center justify-center text-amber-600 dark:text-amber-400">
                    <PencilSquareIcon className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="text-lg sm:text-xl font-extrabold text-zinc-900 dark:text-white">
                      Edit Quotation
                    </h3>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">
                      Update client details, line items, pricing, and terms.
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setIsAiOpen(!isAiOpen)}
                    className="px-3 py-1.5 rounded-xl text-xs font-extrabold bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-500/30 hover:bg-indigo-100 dark:hover:bg-indigo-500/25 flex items-center gap-1.5 transition cursor-pointer"
                  >
                    <SparklesIcon className="h-3.5 w-3.5" />
                    <span>AI Refine</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsEditModalOpen(false)}
                    className="p-2 rounded-xl text-zinc-400 hover:text-zinc-800 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800 transition cursor-pointer"
                  >
                    <XMarkIcon className="h-5 w-5" />
                  </button>
                </div>
              </div>

              {isAiOpen && (
                <div className="p-4 bg-zinc-50 dark:bg-zinc-900 border-b border-zinc-200 dark:border-zinc-800 space-y-2.5">
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={aiPrompt}
                      onChange={(e) => setAiPrompt(e.target.value)}
                      placeholder="e.g., Add 2 backup batteries and set discount to 5%"
                      className="flex-1 text-xs rounded-xl px-3.5 py-2 border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 text-zinc-900 dark:text-white focus:outline-none focus:border-indigo-500"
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
                      className="px-4 py-2 rounded-xl text-xs font-extrabold bg-indigo-600 hover:bg-indigo-500 dark:bg-indigo-500 dark:hover:bg-indigo-400 text-white dark:text-zinc-950 disabled:opacity-50 flex items-center gap-1.5 transition cursor-pointer"
                    >
                      <SparklesIcon className="h-3.5 w-3.5" />
                      <span>{isAiGenerating ? "Refining..." : "Refine"}</span>
                    </button>
                  </div>
                  {aiFeedback && (
                    <div className="text-xs font-semibold text-indigo-600 dark:text-indigo-400">
                      {aiFeedback}
                    </div>
                  )}
                </div>
              )}

              <form
                onSubmit={handleSaveEditQuotation}
                className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-6 text-xs"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  <div className="sm:col-span-2 relative">
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="block font-bold text-zinc-700 dark:text-zinc-300">
                        Customer / Client Name *
                      </label>
                      <div className="flex items-center gap-2">
                        {editForm.customerName.trim() && !editForm.clientId && (
                          <button
                            type="button"
                            onClick={() =>
                              handleRegisterContact(
                                editForm.customerName,
                                editForm.customerEmail,
                                editForm.customerPhone,
                                "EDIT"
                              )
                            }
                            disabled={isRegisteringContact}
                            className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1 cursor-pointer"
                          >
                            <UserPlusIcon className="h-3.5 w-3.5" />
                            <span>{isRegisteringContact ? "Saving..." : "Save Client"}</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setNewCustomerTarget("EDIT");
                            setNewCustomerForm({ name: "", email: "", phone: "" });
                            setIsNewCustomerModalOpen(true);
                          }}
                          className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 hover:underline flex items-center gap-1 cursor-pointer"
                        >
                          <UserPlusIcon className="h-3.5 w-3.5" />
                          <span>+ New</span>
                        </button>
                      </div>
                    </div>
                    <div className="relative">
                      <input
                        type="text"
                        required
                        value={editForm.customerName}
                        onChange={(e) => {
                          const val = e.target.value;
                          setEditForm({ ...editForm, customerName: val, clientId: "" });
                          searchEditContacts(val);
                        }}
                        onFocus={() => {
                          if (editContactResults.length > 0) setShowEditContactDropdown(true);
                        }}
                        className="w-full rounded-xl px-3.5 py-2.5 border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-zinc-900 dark:text-white"
                      />
                      {isSearchingEditContacts && (
                        <ArrowPathIcon className="h-4 w-4 text-indigo-500 animate-spin absolute right-3 top-3" />
                      )}
                    </div>

                    {showEditContactDropdown && editContactResults.length > 0 && (
                      <div className="absolute left-0 right-0 top-full mt-1.5 z-40 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-2xl overflow-hidden max-h-56 overflow-y-auto">
                        {editContactResults.map((c) => (
                          <button
                            key={c.id}
                            type="button"
                            onClick={() => {
                              applyContactToTarget(c, "EDIT");
                              setShowEditContactDropdown(false);
                            }}
                            className="w-full text-left px-3 py-2.5 hover:bg-zinc-50 dark:hover:bg-zinc-800/70 border-b border-zinc-100 dark:border-zinc-800/70 transition flex items-center justify-between gap-2 cursor-pointer"
                          >
                            <div className="truncate">
                              <div className="font-bold text-zinc-900 dark:text-white">{c.name}</div>
                              <div className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                                {c.email || "No email"} • {c.phone || "No phone"}
                              </div>
                            </div>
                            <span className="text-[10px] px-2 py-0.5 rounded-full font-extrabold uppercase bg-indigo-50 dark:bg-indigo-500/10 text-indigo-700 dark:text-indigo-400">
                              {c.type}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <div>
                    <label className="block font-bold mb-1.5 text-zinc-700 dark:text-zinc-300">
                      Email
                    </label>
                    <input
                      type="email"
                      value={editForm.customerEmail}
                      onChange={(e) => setEditForm({ ...editForm, customerEmail: e.target.value })}
                      className="w-full rounded-xl px-3.5 py-2.5 border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-zinc-900 dark:text-white"
                    />
                  </div>

                  <div>
                    <label className="block font-bold mb-1.5 text-zinc-700 dark:text-zinc-300">
                      Phone
                    </label>
                    <input
                      type="tel"
                      value={editForm.customerPhone}
                      onChange={(e) => setEditForm({ ...editForm, customerPhone: e.target.value })}
                      className="w-full rounded-xl px-3.5 py-2.5 border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-zinc-900 dark:text-white"
                    />
                  </div>

                  <div>
                    <label className="block font-bold mb-1.5 text-zinc-700 dark:text-zinc-300">
                      Expiry Date
                    </label>
                    <input
                      type="date"
                      value={editForm.expiryDate}
                      onChange={(e) => setEditForm({ ...editForm, expiryDate: e.target.value })}
                      className="w-full rounded-xl px-3.5 py-2.5 border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-zinc-900 dark:text-white"
                    />
                  </div>

                  <div>
                    <label className="block font-bold mb-1.5 text-zinc-700 dark:text-zinc-300">
                      Status
                    </label>
                    <select
                      value={editForm.status}
                      onChange={(e) => setEditForm({ ...editForm, status: e.target.value })}
                      className="w-full rounded-xl px-3.5 py-2.5 border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-zinc-900 dark:text-white"
                    >
                      <option value="PENDING">PENDING</option>
                      <option value="DRAFT">DRAFT</option>
                      <option value="SENT">SENT</option>
                      <option value="ACCEPTED">ACCEPTED</option>
                      <option value="REJECTED">REJECTED</option>
                      <option value="EXPIRED">EXPIRED</option>
                      <option value="CONVERTED">CONVERTED</option>
                    </select>
                  </div>
                </div>

                {/* Edit Line Items */}
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="font-extrabold uppercase tracking-wider text-[11px] text-indigo-600 dark:text-indigo-400">
                      Line Items ({editForm.items.length})
                    </h4>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleOpenProductPicker("EDIT")}
                        className="px-3 py-1.5 rounded-xl font-bold bg-zinc-100 dark:bg-zinc-900 text-zinc-800 dark:text-zinc-200 border border-zinc-200 dark:border-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-800 flex items-center gap-1.5 transition cursor-pointer"
                      >
                        <BuildingStorefrontIcon className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                        <span>Catalog</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleEditAddItem}
                        className="px-3 py-1.5 rounded-xl font-extrabold bg-indigo-600 hover:bg-indigo-500 dark:bg-indigo-500 dark:hover:bg-indigo-400 text-white dark:text-zinc-950 flex items-center gap-1 transition cursor-pointer"
                      >
                        <PlusIcon className="h-3.5 w-3.5 stroke-[2.5]" />
                        <span>Add Item</span>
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
                          className="p-3.5 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/70"
                        >
                          <div className="grid grid-cols-12 gap-2.5 items-center">
                            <div className="col-span-12 sm:col-span-5">
                              <div className="flex items-center justify-between mb-1">
                                <label className="block text-[10px] font-bold uppercase text-zinc-500 dark:text-zinc-400">
                                  Description
                                </label>
                                <button
                                  type="button"
                                  onClick={() => handleOpenProductPicker("EDIT", idx)}
                                  className="text-[10px] font-bold text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1 cursor-pointer"
                                >
                                  <ShoppingBagIcon className="h-3 w-3" />
                                  <span>Pick</span>
                                </button>
                              </div>
                              <input
                                type="text"
                                required
                                value={item.description}
                                onChange={(e) => handleEditItemChange(idx, "description", e.target.value)}
                                className="w-full rounded-xl px-3 py-2 border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 text-zinc-900 dark:text-white"
                              />
                            </div>

                            <div className="col-span-4 sm:col-span-2">
                              <label className="block text-[10px] font-bold uppercase text-zinc-500 dark:text-zinc-400 mb-1">
                                Qty
                              </label>
                              <input
                                type="number"
                                min="1"
                                step="any"
                                required
                                value={item.quantity}
                                onChange={(e) => handleEditItemChange(idx, "quantity", Number(e.target.value))}
                                className="w-full rounded-xl px-3 py-2 border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 text-zinc-900 dark:text-white text-center font-mono font-bold"
                              />
                            </div>

                            <div className="col-span-4 sm:col-span-2">
                              <label className="block text-[10px] font-bold uppercase text-zinc-500 dark:text-zinc-400 mb-1">
                                Price ({currency})
                              </label>
                              <input
                                type="number"
                                min="0"
                                step="any"
                                required
                                value={item.unitPrice}
                                onChange={(e) => handleEditItemChange(idx, "unitPrice", Number(e.target.value))}
                                className="w-full rounded-xl px-3 py-2 border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 text-zinc-900 dark:text-white font-mono font-bold"
                              />
                            </div>

                            <div className="col-span-2 sm:col-span-1">
                              <label className="block text-[10px] font-bold uppercase text-zinc-500 dark:text-zinc-400 mb-1">
                                Tax%
                              </label>
                              <input
                                type="number"
                                min="0"
                                max="100"
                                step="any"
                                value={item.taxRate}
                                onChange={(e) => handleEditItemChange(idx, "taxRate", Number(e.target.value))}
                                className="w-full rounded-xl px-2 py-2 border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 text-zinc-900 dark:text-white text-center font-mono"
                              />
                            </div>

                            <div className="col-span-2 sm:col-span-1">
                              <label className="block text-[10px] font-bold uppercase text-zinc-500 dark:text-zinc-400 mb-1">
                                Disc%
                              </label>
                              <input
                                type="number"
                                min="0"
                                max="100"
                                step="any"
                                value={item.discount}
                                onChange={(e) => handleEditItemChange(idx, "discount", Number(e.target.value))}
                                className="w-full rounded-xl px-2 py-2 border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 text-zinc-900 dark:text-white text-center font-mono"
                              />
                            </div>

                            <div className="col-span-12 sm:col-span-1 flex items-center justify-between sm:justify-end gap-1.5 pt-2 sm:pt-4">
                              <span className="font-mono tabular-nums font-extrabold text-zinc-900 dark:text-white">
                                {lineTotal.toLocaleString(undefined, { maximumFractionDigits: 1 })}
                              </span>
                              {editForm.items.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() => handleEditRemoveItem(idx)}
                                  className="p-1.5 rounded-lg text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition cursor-pointer"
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
                    <label className="block font-bold mb-1.5 text-zinc-700 dark:text-zinc-300">
                      Terms &amp; Conditions
                    </label>
                    <textarea
                      rows={2}
                      value={editForm.terms}
                      onChange={(e) => setEditForm({ ...editForm, terms: e.target.value })}
                      className="w-full rounded-xl p-3 border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-zinc-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block font-bold mb-1.5 text-zinc-700 dark:text-zinc-300">
                      Internal Notes
                    </label>
                    <textarea
                      rows={2}
                      value={editForm.notes}
                      onChange={(e) => setEditForm({ ...editForm, notes: e.target.value })}
                      className="w-full rounded-xl p-3 border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-zinc-900 dark:text-white"
                    />
                  </div>
                </div>

                <div className="p-4 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/80 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 font-mono tabular-nums">
                  <div className="font-sans text-zinc-500 dark:text-zinc-400">
                    Totals update automatically as you edit line items.
                  </div>
                  <div className="flex flex-wrap items-center gap-5 text-right">
                    <div>
                      <div className="text-[10px] font-bold text-zinc-400">Subtotal</div>
                      <div className="font-bold text-zinc-800 dark:text-zinc-200">
                        {currency} {computedEditTotals.subtotal.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                      </div>
                    </div>
                    <div>
                      <div className="text-[10px] font-bold text-zinc-400">Tax</div>
                      <div className="font-bold text-zinc-800 dark:text-zinc-200">
                        {currency} {computedEditTotals.tax.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                      </div>
                    </div>
                    <div className="pl-4 border-l border-zinc-200 dark:border-zinc-800">
                      <div className="text-[10px] font-extrabold text-indigo-600 dark:text-indigo-400 uppercase">
                        Total Estimate
                      </div>
                      <div className="text-base font-extrabold text-zinc-900 dark:text-white">
                        {currency} {computedEditTotals.total.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="flex justify-end gap-2.5 pt-4 border-t border-zinc-200 dark:border-zinc-800">
                  <button
                    type="button"
                    onClick={() => setIsEditModalOpen(false)}
                    disabled={isSubmittingEdit}
                    className="px-4 py-2.5 rounded-xl font-bold bg-zinc-100 dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-800 transition cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmittingEdit}
                    className="px-6 py-2.5 rounded-xl font-extrabold bg-indigo-600 hover:bg-indigo-500 dark:bg-indigo-500 dark:hover:bg-indigo-400 text-white dark:text-zinc-950 transition flex items-center gap-2 disabled:opacity-50 cursor-pointer"
                  >
                    <CheckCircleIcon className="h-4 w-4" />
                    <span>{isSubmittingEdit ? "Saving..." : "Save Changes"}</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* CATALOG PICKER MODAL */}
        {isProductPickerOpen && (
          <div
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-zinc-950/70 dark:bg-black/80 backdrop-blur-xs overflow-y-auto"
            onClick={(e) => {
              if (e.target === e.currentTarget) setIsProductPickerOpen(false);
            }}
          >
            <div className="w-full max-w-3xl max-h-[88dvh] flex flex-col rounded-t-3xl sm:rounded-3xl border-t sm:border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 overflow-hidden my-auto">
              <div className="p-4 sm:p-5 border-b border-zinc-200 dark:border-zinc-800 space-y-3">
                <div className="flex justify-between items-center">
                  <div className="flex items-center gap-2.5">
                    <div className="h-9 w-9 rounded-2xl bg-indigo-50 dark:bg-indigo-500/10 border border-indigo-200 dark:border-indigo-500/25 flex items-center justify-center text-indigo-600 dark:text-indigo-400">
                      <BuildingStorefrontIcon className="h-5 w-5" />
                    </div>
                    <div>
                      <h4 className="text-base font-extrabold text-zinc-900 dark:text-white">
                        Product &amp; Service Catalog
                      </h4>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400">
                        Select an item to add to your quotation.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsProductPickerOpen(false)}
                    className="p-1.5 rounded-xl text-zinc-400 hover:text-zinc-800 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800 transition cursor-pointer"
                  >
                    <XMarkIcon className="h-5 w-5" />
                  </button>
                </div>

                <div className="relative">
                  <MagnifyingGlassIcon className="h-4 w-4 text-zinc-400 absolute left-3.5 top-3" />
                  <input
                    type="text"
                    placeholder="Search products, services, listings, or SKU..."
                    value={productSearch}
                    onChange={(e) => {
                      setProductSearch(e.target.value);
                      fetchProductsCatalog(e.target.value);
                    }}
                    className="w-full pl-9 pr-4 py-2.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-zinc-900 dark:text-white text-xs focus:outline-none focus:border-indigo-500"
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
                          ? "bg-indigo-600 text-white"
                          : "bg-zinc-100 dark:bg-zinc-900 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-200 dark:hover:bg-zinc-800"
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-4 sm:p-5">
                {isLoadingProducts ? (
                  <div className="py-14 text-center">
                    <ArrowPathIcon className="h-7 w-7 animate-spin mx-auto mb-2 text-indigo-600 dark:text-indigo-400" />
                    <p className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                      Loading catalog...
                    </p>
                  </div>
                ) : filteredCatalogList.length === 0 ? (
                  <div className="py-14 text-center">
                    <ShoppingBagIcon className="h-9 w-9 mx-auto mb-2 text-zinc-400" />
                    <p className="font-bold text-sm text-zinc-900 dark:text-white">No Items Found</p>
                    <p className="text-xs mt-1 text-zinc-500 dark:text-zinc-400">
                      {productSearch
                        ? `No items matching "${productSearch}".`
                        : "No products, services, or marketplace listings available."}
                    </p>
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
                          className="p-3.5 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/70 flex flex-col justify-between"
                        >
                          <div className="flex items-start gap-3">
                            <div className="h-12 w-12 rounded-xl bg-white dark:bg-zinc-950 shrink-0 overflow-hidden flex items-center justify-center border border-zinc-200 dark:border-zinc-800">
                              {imageUrl ? (
                                <img
                                  src={imageUrl}
                                  alt={prod.name}
                                  className="h-full w-full object-cover"
                                />
                              ) : (
                                <ShoppingBagIcon className="h-5 w-5 text-zinc-400" />
                              )}
                            </div>
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <h5 className="font-bold text-xs truncate text-zinc-900 dark:text-white">
                                  {prod.name}
                                </h5>
                                <span
                                  className={`text-[9px] px-1.5 py-0.5 rounded font-bold uppercase ${
                                    prod.source === "LISTING"
                                      ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400"
                                      : "bg-indigo-500/15 text-indigo-700 dark:text-indigo-400"
                                  }`}
                                >
                                  {prod.source === "LISTING" ? "Service / Listing" : "Product"}
                                </span>
                                {prod.sku && (
                                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-zinc-200 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 font-mono">
                                    {prod.sku}
                                  </span>
                                )}
                              </div>
                              {prod.categoryName && (
                                <span className="text-[10px] text-indigo-600 dark:text-indigo-400 font-semibold block mt-0.5">
                                  {prod.categoryName}
                                </span>
                              )}
                              {prod.description && (
                                <p className="text-[11px] line-clamp-1 mt-0.5 text-zinc-500 dark:text-zinc-400">
                                  {prod.description}
                                </p>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center justify-between gap-2 mt-3 pt-3 border-t border-zinc-200/80 dark:border-zinc-800">
                            <div className="flex items-baseline gap-1.5 font-mono tabular-nums">
                              <span className="font-extrabold text-sm text-zinc-900 dark:text-white">
                                {currency} {price.toLocaleString()}
                              </span>
                              {disc > 0 && (
                                <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 font-bold">
                                  {disc}% OFF
                                </span>
                              )}
                            </div>
                            <button
                              type="button"
                              onClick={() => handleSelectProduct(prod)}
                              className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 dark:bg-indigo-500 dark:hover:bg-indigo-400 text-white dark:text-zinc-950 font-extrabold text-xs transition cursor-pointer"
                            >
                              Select
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="p-4 border-t border-zinc-200 dark:border-zinc-800 flex justify-end">
                <button
                  type="button"
                  onClick={() => setIsProductPickerOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-zinc-100 dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-800 transition cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        )}

        {/* QUICK REGISTER NEW CUSTOMER MODAL */}
        {isNewCustomerModalOpen && (
          <div
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-zinc-950/70 dark:bg-black/80 backdrop-blur-xs overflow-y-auto"
            onClick={(e) => {
              if (e.target === e.currentTarget) setIsNewCustomerModalOpen(false);
            }}
          >
            <div className="w-full max-w-md rounded-t-3xl sm:rounded-3xl border-t sm:border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 overflow-hidden my-auto p-6 space-y-4">
              <div className="flex justify-between items-start border-b border-zinc-200 dark:border-zinc-800 pb-3">
                <div>
                  <span className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                    Directory
                  </span>
                  <h3 className="text-base font-extrabold text-zinc-900 dark:text-white">
                    Add New Customer
                  </h3>
                  <p className="text-xs mt-0.5 text-zinc-500 dark:text-zinc-400">
                    Save to your client directory and select for this quote.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsNewCustomerModalOpen(false)}
                  className="p-1.5 rounded-xl text-zinc-400 hover:text-zinc-800 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800 transition cursor-pointer"
                >
                  <XMarkIcon className="h-5 w-5" />
                </button>
              </div>

              <form onSubmit={handleSaveNewCustomer} className="space-y-3.5 text-xs">
                <div>
                  <label className="block font-bold mb-1 text-zinc-700 dark:text-zinc-300">
                    Customer / Company Name *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Acme Corporation"
                    value={newCustomerForm.name}
                    onChange={(e) => setNewCustomerForm({ ...newCustomerForm, name: e.target.value })}
                    className="w-full p-2.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-zinc-900 dark:text-white font-medium focus:outline-none focus:border-indigo-500"
                  />
                </div>

                <div>
                  <label className="block font-bold mb-1 text-zinc-700 dark:text-zinc-300">
                    Email Address
                  </label>
                  <input
                    type="email"
                    placeholder="accounts@acme.com"
                    value={newCustomerForm.email}
                    onChange={(e) => setNewCustomerForm({ ...newCustomerForm, email: e.target.value })}
                    className="w-full p-2.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-zinc-900 dark:text-white font-medium focus:outline-none focus:border-indigo-500"
                  />
                </div>

                <div>
                  <label className="block font-bold mb-1 text-zinc-700 dark:text-zinc-300">
                    Phone Number
                  </label>
                  <input
                    type="tel"
                    placeholder="+254 712 345678"
                    value={newCustomerForm.phone}
                    onChange={(e) => setNewCustomerForm({ ...newCustomerForm, phone: e.target.value })}
                    className="w-full p-2.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-zinc-900 dark:text-white font-medium focus:outline-none focus:border-indigo-500"
                  />
                </div>

                <div className="flex justify-end gap-2.5 pt-3 border-t border-zinc-200 dark:border-zinc-800">
                  <button
                    type="button"
                    onClick={() => setIsNewCustomerModalOpen(false)}
                    className="px-4 py-2 rounded-xl font-bold bg-zinc-100 dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-zinc-800 transition cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmittingNewCustomer}
                    className="px-5 py-2 rounded-xl font-extrabold bg-emerald-600 hover:bg-emerald-500 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white dark:text-zinc-950 transition flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                  >
                    <UserPlusIcon className="h-4 w-4" />
                    <span>{isSubmittingNewCustomer ? "Saving..." : "Save & Select"}</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* PDF PREVIEW STUDIO MODAL */}
        {previewQuotation && (
          <DocumentPdfPreviewModal
            isOpen={!!previewQuotation}
            onClose={() => setPreviewQuotation(null)}
            documentType="QUOTATION"
            documentId={previewQuotation.id}
            documentNumber={previewQuotation.quotationNumber}
            companySlug={companySlug}
            companyId={companyId}
            initialDocumentData={previewQuotation}
          />
        )}
      </div>
    </div>
  );
}