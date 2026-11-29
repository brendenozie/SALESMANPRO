declare global {
  interface Window {
    __SALESMANPRO_LOCAL_RUNTIME__?: {
      apiBase: string;
      secret: string;
    };
    chrome?: {
      webview?: {
        postMessage: (msg: unknown) => void;
      };
    };
  }
}

export interface CompanySubscription {
  isActive: boolean;
  status: string;
  renewalDate?: string | null;
  trialEndsAt?: string | null;
  billingCycle?: string | null;
  plan?: { id: string; name: string; category?: string | null } | null;
}

export interface CompanySummary {
  id: string;
  name: string;
  slug?: string;
  category?: string;
  currency?: string;
  logoUrl?: string;
  status?: string;
  subscription?: CompanySubscription | null;
}

export interface SessionInfo {
  user: { id: string; name: string; email: string; role: string };
  company: CompanySummary;
  companies?: CompanySummary[];
  stores?: { id: string; name: string }[];
  activeStore?: { id: string; name: string };
  deviceId: string;
  isRevoked: boolean;
  offlineGrantValid: boolean;
}

export interface SyncStatus {
  isOnline: boolean;
  isSyncing: boolean;
  isDeviceRevoked: boolean;
  lastSyncAt?: string | null;
  lastError?: string | null;
  lastPulledSequence: number;
  pendingCount: number;
  failedCount: number;
  openConflictCount: number;
  databaseHealth: string;
}

export interface DashboardSummary {
  todaySalesTotal: number;
  todayOrderCount: number;
  cashSalesTotal: number;
  pendingOnlineTotal: number;
  totalProducts: number;
  lowStockCount: number;
  totalCustomers: number;
  pendingSyncCount: number;
  failedSyncCount: number;
  openConflictCount: number;
  lastSyncAt?: string | null;
  lastPulledSequence: number;
}

export interface ProductItem {
  id: string;
  serverId?: string;
  marketplaceListingId?: string;
  sku: string;
  barcode: string;
  name: string;
  categoryName: string;
  sellingPrice: number;
  finalPrice: number;
  taxRate: number;
  stockQty: number;
  reorderThreshold: number;
  isAvailable: boolean;
}

export interface OrderRecord {
  id: string;
  receiptNumber: string;
  customerName?: string;
  orderStatus: string;
  paymentStatus: string;
  paymentMethod: string;
  subtotal: number;
  discountAmount: number;
  taxAmount: number;
  totalAmount: number;
  amountTendered: number;
  changeDue: number;
  itemsJson: string;
  syncStatus: string;
  createdAt: string;
  storeId?: string;
  companyId?: string;
}

export async function localFetch<T = any>(path: string, options: RequestInit = {}): Promise<T> {
  const cfg = window.__SALESMANPRO_LOCAL_RUNTIME__ || { apiBase: "", secret: "" };
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    "X-Desktop-Runtime-Secret": cfg.secret || "",
    ...((options.headers as Record<string, string>) || {}),
  };

  const res = await fetch(`${cfg.apiBase}${path}`, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `HTTP ${res.status}`);
  }
  return data as T;
}

export function printOrderReceipt(order: OrderRecord, storeName: string) {
  if (!window.chrome?.webview) return;
  let items: any[] = [];
  try {
    items = JSON.parse(order.itemsJson || "[]");
  } catch {
    items = [];
  }

  window.chrome.webview.postMessage({
    type: "PRINT_PAYLOAD",
    payload: {
      protocolVersion: 1,
      jobId: order.id,
      documentId: order.receiptNumber,
      documentType: "RECEIPT",
      storeId: order.storeId || "",
      companyId: order.companyId || "",
      document: {
        header: { storeName: storeName || "SalesmanPro Store" },
        receiptNumber: order.receiptNumber,
        createdAt: order.createdAt,
        paymentMethod: order.paymentMethod,
        paymentStatus: order.paymentStatus,
        items: items.map((i) => ({
          name: i.name,
          quantity: i.quantity,
          unitPrice: i.unitPrice,
          total: i.unitPrice * i.quantity,
        })),
        subtotal: order.subtotal,
        tax: order.taxAmount,
        total: order.totalAmount,
        amountTendered: order.amountTendered,
        changeDue: order.changeDue,
      },
    },
  });
}

export function kickCashDrawer() {
  window.chrome?.webview?.postMessage({ type: "CASH_DRAWER_KICK" });
}

export async function switchLocalCompany(companyId: string, storeId?: string) {
  return localFetch<{
    success: boolean;
    company: CompanySummary;
    companies: CompanySummary[];
    activeStore?: { id: string; name: string };
  }>("/api/local/auth/switch-company", {
    method: "POST",
    body: JSON.stringify({ companyId, storeId }),
  });
}

export function openCloudWeb() {
  window.chrome?.webview?.postMessage({ type: "OPEN_CLOUD_WEB" });
}
