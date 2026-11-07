/**
 * lib/offline/unifiedClientDataRepository.ts
 *
 * Unified Client Data Repository (UCDR) & Durable Outbox Engine.
 * Provides deterministic, crash-proof local persistence across Web,
 * Android WebView, and Windows WPF WebView2 containers.
 *
 * Supported business entities:
 * - Products, Inventory & Stock adjustments
 * - Orders, Invoices & Provisional Receipts
 * - Customers & Client profiles
 * - School Students, Attendance & Fee payment drafts
 * - Universal Transactional Outbox Operation Journal
 */

const DB_NAME = "SalesmanPro_Unified_Offline_DB";
const DB_VERSION = 1;

export interface UnifiedOfflineOperation {
  id: string; // UUID e.g. "op_1718293849_abc"
  idempotencyKey: string; // e.g. "WPF_ABC:op_1718293849_abc"
  companyId: string;
  storeId?: string | null;
  deviceId: string;
  userId?: string | null;
  operatorId?: string | null;
  entityType:
    | "SALE"
    | "ORDER"
    | "CUSTOMER"
    | "INVENTORY_DELTA"
    | "INVENTORY_MOVEMENT"
    | "ATTENDANCE"
    | "STUDENT"
    | "FEE_RECORD"
    | "EXPENSE"
    | "QUOTATION"
    | "BOOKING";
  operationType: "CREATE" | "UPDATE" | "DELETE";
  entityId?: string;
  entityLocalId?: string;
  payload: Record<string, any>;
  createdAt: string;
  updatedAt: string;
  status: "PENDING" | "SYNCING" | "SYNCED" | "CONFLICT" | "FAILED";
  retryCount: number;
  lastError?: string;
  serverEntityId?: string;
}

export interface CachedMetadata {
  key: string;
  value: any;
  updatedAt: string;
}

class UnifiedClientDataRepository {
  private dbPromise: Promise<IDBDatabase | null> | null = null;

  private isBrowser(): boolean {
    return typeof window !== "undefined" && "indexedDB" in window;
  }

  public getDatabase(): Promise<IDBDatabase | null> {
    if (!this.isBrowser()) return Promise.resolve(null);
    if (this.dbPromise) return this.dbPromise;

    this.dbPromise = new Promise((resolve) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);

      request.onupgradeneeded = (event: IDBVersionChangeEvent) => {
        const db = (event.target as IDBOpenDBRequest).result;

        // 1. Products Store
        if (!db.objectStoreNames.contains("products")) {
          const store = db.createObjectStore("products", { keyPath: "id" });
          store.createIndex("companyId", "companyId", { unique: false });
          store.createIndex("name", "name", { unique: false });
          store.createIndex("sku", "sku", { unique: false });
          store.createIndex("category", "category", { unique: false });
        }

        // 2. Inventory Items Store
        if (!db.objectStoreNames.contains("inventory")) {
          const store = db.createObjectStore("inventory", { keyPath: "id" });
          store.createIndex("companyId", "companyId", { unique: false });
          store.createIndex("productId", "productId", { unique: false });
          store.createIndex("sku", "sku", { unique: false });
        }

        // 3. Customers Store
        if (!db.objectStoreNames.contains("customers")) {
          const store = db.createObjectStore("customers", { keyPath: "id" });
          store.createIndex("companyId", "companyId", { unique: false });
          store.createIndex("phone", "phone", { unique: false });
          store.createIndex("name", "name", { unique: false });
        }

        // 4. Orders & Invoices Store
        if (!db.objectStoreNames.contains("orders")) {
          const store = db.createObjectStore("orders", { keyPath: "id" });
          store.createIndex("companyId", "companyId", { unique: false });
          store.createIndex("status", "status", { unique: false });
          store.createIndex("createdAt", "createdAt", { unique: false });
        }

        // 5. School Students Store
        if (!db.objectStoreNames.contains("school_students")) {
          const store = db.createObjectStore("school_students", { keyPath: "id" });
          store.createIndex("companyId", "companyId", { unique: false });
          store.createIndex("classId", "classId", { unique: false });
          store.createIndex("admissionNumber", "admissionNumber", { unique: false });
        }

        // 6. School Attendance Store
        if (!db.objectStoreNames.contains("school_attendance")) {
          const store = db.createObjectStore("school_attendance", { keyPath: "id" });
          store.createIndex("companyId", "companyId", { unique: false });
          store.createIndex("date", "date", { unique: false });
          store.createIndex("classId", "classId", { unique: false });
        }

        // 7. School Fee Records Store
        if (!db.objectStoreNames.contains("school_fees")) {
          const store = db.createObjectStore("school_fees", { keyPath: "id" });
          store.createIndex("companyId", "companyId", { unique: false });
          store.createIndex("studentId", "studentId", { unique: false });
        }

        // 8. Universal Outbox Operations Store
        if (!db.objectStoreNames.contains("outbox_operations")) {
          const store = db.createObjectStore("outbox_operations", { keyPath: "id" });
          store.createIndex("companyId", "companyId", { unique: false });
          store.createIndex("status", "status", { unique: false });
          store.createIndex("entityType", "entityType", { unique: false });
          store.createIndex("createdAt", "createdAt", { unique: false });
        }

        // 9. App Metadata & Freshness Store
        if (!db.objectStoreNames.contains("metadata")) {
          db.createObjectStore("metadata", { keyPath: "key" });
        }
      };

      request.onsuccess = () => resolve(request.result);
      request.onerror = (e) => {
        console.warn("[UCDR] IndexedDB connection failed:", e);
        resolve(null);
      };
    });

    return this.dbPromise;
  }

  /* ---------------- Generic Store Helpers ---------------- */

  private async bulkPut(storeName: string, items: any[]): Promise<void> {
    const db = await this.getDatabase();
    if (!db || !items.length) return;

    return new Promise((resolve, reject) => {
      try {
        const tx = db.transaction(storeName, "readwrite");
        const store = tx.objectStore(storeName);
        for (const item of items) {
          if (item && item.id) {
            store.put(item);
          }
        }
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      } catch (err) {
        reject(err);
      }
    });
  }

  private async getAllByCompany<T>(storeName: string, companyId: string): Promise<T[]> {
    const db = await this.getDatabase();
    if (!db) return [];

    return new Promise((resolve) => {
      try {
        const tx = db.transaction(storeName, "readonly");
        const store = tx.objectStore(storeName);
        const index = store.index("companyId");
        const req = index.getAll(companyId);
        req.onsuccess = () => resolve((req.result || []) as T[]);
        req.onerror = () => resolve([]);
      } catch {
        resolve([]);
      }
    });
  }

  /* ---------------- Products & Inventory ---------------- */

  public async cacheProducts(companyId: string, products: any[]): Promise<void> {
    if (!companyId || !Array.isArray(products)) return;
    const now = new Date().toISOString();
    const normalized = products
      .filter((p) => p && p.id)
      .map((p) => ({
        id: p.id,
        productId: p.productId || p.id,
        companyId,
        name: p.name || "Product",
        sku: p.sku || p.barcode || "",
        barcode: p.barcode || p.sku || "",
        category: p.category || p.categoryName || "General",
        price: Number(p.price ?? p.sellingPrice ?? 0),
        finalPrice: Number(p.finalPrice ?? p.price ?? 0),
        stock: Number(p.stock ?? p.quantity ?? 0),
        imageUrl: p.imageUrl || p.image || null,
        _cachedAt: now,
      }));

    await this.bulkPut("products", normalized);
    await this.setMetadata(`last_sync_products_${companyId}`, now);
  }

  public async getCachedProducts(companyId: string, query = ""): Promise<any[]> {
    const all = await this.getAllByCompany<any>("products", companyId);
    if (!query) return all;
    const q = query.toLowerCase().trim();
    return all.filter(
      (p) =>
        p.name?.toLowerCase().includes(q) ||
        p.sku?.toLowerCase().includes(q) ||
        p.barcode?.toLowerCase().includes(q)
    );
  }

  public async cacheInventory(companyId: string, items: any[]): Promise<void> {
    if (!companyId || !Array.isArray(items)) return;
    const now = new Date().toISOString();
    const normalized = items.filter((i) => i && i.id).map((i) => ({ ...i, companyId, _cachedAt: now }));
    await this.bulkPut("inventory", normalized);
    await this.setMetadata(`last_sync_inventory_${companyId}`, now);
  }

  public async getCachedInventory(companyId: string): Promise<any[]> {
    return this.getAllByCompany("inventory", companyId);
  }

  /* ---------------- Customers ---------------- */

  public async cacheCustomers(companyId: string, customers: any[]): Promise<void> {
    if (!companyId || !Array.isArray(customers)) return;
    const now = new Date().toISOString();
    const normalized = customers
      .filter((c) => c && (c.id || c.consumerId))
      .map((c) => ({
        id: c.consumerId || c.id,
        companyId,
        name: c.name || "Walk-in Customer",
        phone: c.phone || "",
        email: c.email || "",
        address: c.address || "",
        notes: c.notes || "",
        _cachedAt: now,
      }));

    await this.bulkPut("customers", normalized);
    await this.setMetadata(`last_sync_customers_${companyId}`, now);
  }

  public async getCachedCustomers(companyId: string, query = ""): Promise<any[]> {
    const all = await this.getAllByCompany<any>("customers", companyId);
    if (!query) return all;
    const q = query.toLowerCase().trim();
    return all.filter(
      (c) =>
        c.name?.toLowerCase().includes(q) ||
        c.phone?.toLowerCase().includes(q) ||
        c.email?.toLowerCase().includes(q)
    );
  }

  /* ---------------- Orders & Invoices ---------------- */

  public async cacheOrders(companyId: string, orders: any[]): Promise<void> {
    if (!companyId || !Array.isArray(orders)) return;
    const now = new Date().toISOString();
    const normalized = orders.filter((o) => o && o.id).map((o) => ({ ...o, companyId, _cachedAt: now }));
    await this.bulkPut("orders", normalized);
    await this.setMetadata(`last_sync_orders_${companyId}`, now);
  }

  public async getCachedOrders(companyId: string): Promise<any[]> {
    return this.getAllByCompany("orders", companyId);
  }

  /* ---------------- School Management ---------------- */

  public async cacheStudents(companyId: string, students: any[]): Promise<void> {
    if (!companyId || !Array.isArray(students)) return;
    const now = new Date().toISOString();
    const normalized = students.filter((s) => s && s.id).map((s) => ({ ...s, companyId, _cachedAt: now }));
    await this.bulkPut("school_students", normalized);
    await this.setMetadata(`last_sync_students_${companyId}`, now);
  }

  public async getCachedStudents(companyId: string, classId?: string): Promise<any[]> {
    const all = await this.getAllByCompany<any>("school_students", companyId);
    if (!classId) return all;
    return all.filter((s) => s.classId === classId || s.classroom === classId);
  }

  public async cacheAttendance(companyId: string, records: any[]): Promise<void> {
    if (!companyId || !Array.isArray(records)) return;
    const now = new Date().toISOString();
    const normalized = records.filter((r) => r && r.id).map((r) => ({ ...r, companyId, _cachedAt: now }));
    await this.bulkPut("school_attendance", normalized);
    await this.setMetadata(`last_sync_attendance_${companyId}`, now);
  }

  public async getCachedAttendance(companyId: string, date?: string, classId?: string): Promise<any[]> {
    const all = await this.getAllByCompany<any>("school_attendance", companyId);
    return all.filter((r) => {
      if (date && r.date !== date) return false;
      if (classId && r.classId !== classId) return false;
      return true;
    });
  }

  /* ---------------- Universal Outbox Queue ---------------- */

  public async enqueueOperation(op: UnifiedOfflineOperation): Promise<void> {
    const db = await this.getDatabase();
    if (!db) return;

    return new Promise((resolve, reject) => {
      try {
        const tx = db.transaction("outbox_operations", "readwrite");
        const store = tx.objectStore("outbox_operations");
        store.put(op);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      } catch (err) {
        reject(err);
      }
    });
  }

  public async getPendingOperations(companyId?: string): Promise<UnifiedOfflineOperation[]> {
    const db = await this.getDatabase();
    if (!db) return [];

    return new Promise((resolve) => {
      try {
        const tx = db.transaction("outbox_operations", "readonly");
        const store = tx.objectStore("outbox_operations");
        const req = store.getAll();

        req.onsuccess = () => {
          const all = (req.result || []) as UnifiedOfflineOperation[];
          const pending = all.filter(
            (op) =>
              op.status === "PENDING" ||
              op.status === "FAILED" ||
              op.status === "SYNCING"
          );
          if (companyId) {
            resolve(pending.filter((op) => op.companyId === companyId));
          } else {
            resolve(pending);
          }
        };
        req.onerror = () => resolve([]);
      } catch {
        resolve([]);
      }
    });
  }

  public async updateOperationStatus(
    id: string,
    status: UnifiedOfflineOperation["status"],
    error?: string,
    serverEntityId?: string
  ): Promise<void> {
    const db = await this.getDatabase();
    if (!db) return;

    return new Promise((resolve) => {
      try {
        const tx = db.transaction("outbox_operations", "readwrite");
        const store = tx.objectStore("outbox_operations");
        const getReq = store.get(id);

        getReq.onsuccess = () => {
          const op = getReq.result as UnifiedOfflineOperation | undefined;
          if (op) {
            op.status = status;
            op.updatedAt = new Date().toISOString();
            if (error) op.lastError = error;
            if (serverEntityId) op.serverEntityId = serverEntityId;
            if (status === "FAILED") op.retryCount = (op.retryCount || 0) + 1;
            store.put(op);
          }
          resolve();
        };
        getReq.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }

  /* ---------------- App Metadata & Freshness ---------------- */

  public async setMetadata(key: string, value: any): Promise<void> {
    const db = await this.getDatabase();
    if (!db) return;

    return new Promise((resolve) => {
      try {
        const tx = db.transaction("metadata", "readwrite");
        const store = tx.objectStore("metadata");
        store.put({ key, value, updatedAt: new Date().toISOString() });
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }

  public async getMetadata(key: string): Promise<any | null> {
    const db = await this.getDatabase();
    if (!db) return null;

    return new Promise((resolve) => {
      try {
        const tx = db.transaction("metadata", "readonly");
        const store = tx.objectStore("metadata");
        const req = store.get(key);
        req.onsuccess = () => resolve(req.result ? req.result.value : null);
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  }
}

export const ucdr = new UnifiedClientDataRepository();

