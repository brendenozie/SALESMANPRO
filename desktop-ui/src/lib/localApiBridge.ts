/**
 * Transparent Local API Bridge for Original SalesmanPro React Components.
 * Intercepts /api/* fetch calls from StorePOSPageClient, AdminInventoryClient,
 * EcomDashboardClient, AdminLayout, etc., and routes them directly to the local
 * C# Kestrel + SQLCipher runtime so the REAL SalesmanPro UI operates 100% offline.
 */
let installed = false;

function getRuntimeConfig() {
  return (window as any).__SALESMANPRO_LOCAL_RUNTIME__ || { apiBase: "", secret: "" };
}

function jsonResponse(body: any, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

export function installLocalApiBridge() {
  if (installed || typeof window === "undefined") return;
  installed = true;

  const originalFetch = window.fetch.bind(window);

  window.fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const rawUrl = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    const cfg = getRuntimeConfig();

    if (rawUrl.includes("/api/local/")) {
      return originalFetch(input, init);
    }

    const isApiCall =
      rawUrl.startsWith("/api/") ||
      rawUrl.startsWith("https://salesmanpro.store/api/") ||
      rawUrl.startsWith("https://salesmanpro.site/api/");

    if (!isApiCall) {
      return originalFetch(input, init);
    }

    const method = (init?.method || "GET").toUpperCase();
    const apiPath = rawUrl.replace(/^https?:\/\/[^/]+/, "");
    const localHeaders = {
      "Content-Type": "application/json",
      "X-Desktop-Runtime-Secret": cfg.secret || "",
    };

    try {
      if (method === "GET" && (apiPath.startsWith("/api/pos/products") || apiPath.startsWith("/api/admin/products"))) {
        const res = await originalFetch(`${cfg.apiBase}/api/local/pos/products`, { headers: localHeaders });
        const data = await res.json();
        return jsonResponse({ success: true, data: data.products || [], products: data.products || [] });
      }

      if (method === "GET" && (apiPath.startsWith("/api/orders") || apiPath.startsWith("/api/admin/orders"))) {
        const res = await originalFetch(`${cfg.apiBase}/api/local/orders`, { headers: localHeaders });
        const data = await res.json();
        return jsonResponse({ success: true, orders: data.orders || [], data: data.orders || [] }, res.status);
      }

      if ((method === "PATCH" || method === "PUT") && apiPath.startsWith("/api/orders/")) {
        const id = apiPath.replace("/api/orders/", "").split(/[/?]/)[0];
        const res = await originalFetch(`${cfg.apiBase}/api/local/orders/${encodeURIComponent(id)}/status`, {
          method: "PATCH",
          headers: localHeaders,
          body: init?.body,
        });
        const data = await res.json();
        return jsonResponse(data, res.status);
      }

      if (method === "POST" && (apiPath.startsWith("/api/orders") || apiPath.startsWith("/api/pos/sales") || apiPath.startsWith("/api/admin/company-orders"))) {
        const bodyObj = init?.body && typeof init.body === "string" ? JSON.parse(init.body) : {};
        const items = (bodyObj.items || bodyObj.cart || []).map((i: any) => ({
          productId: i.productId || i.marketplaceListingId || i.id || "",
          marketplaceListingId: i.marketplaceListingId || i.id || "",
          name: i.name || "Item",
          quantity: Number(i.quantity || 1),
          unitPrice: Number(i.finalPrice ?? i.unitPrice ?? i.price ?? 0),
          discount: Number(i.discount || 0),
        }));
        const res = await originalFetch(`${cfg.apiBase}/api/local/pos/sales`, {
          method: "POST",
          headers: localHeaders,
          body: JSON.stringify({
            customerId: bodyObj.consumerId || bodyObj.customerId,
            customerName: bodyObj.customerName || "Walk-in Customer",
            paymentMethod: bodyObj.paymentOption || bodyObj.paymentMethod || "cash",
            discountAmount: Number(bodyObj.discountAmount || 0),
            amountTendered: Number(bodyObj.amountTendered || bodyObj.paidAmount || 0),
            items,
          }),
        });
        const data = await res.json();
        return jsonResponse({ success: true, order: data.order, data: data.order, offlineCommitted: true }, res.status);
      }

      if (apiPath.startsWith("/api/admin/customers") || apiPath.startsWith("/api/admin/consumers") || apiPath.startsWith("/api/pos/customers")) {
        const res = await originalFetch(`${cfg.apiBase}/api/local/customers`, {
          method,
          headers: localHeaders,
          body: method === "POST" ? init?.body : undefined,
        });
        const data = await res.json();
        return jsonResponse({ success: true, customers: data.customers || [], customer: data.customer, data: data.customers || data.customer }, res.status);
      }

      if (apiPath.startsWith("/api/admin/inventory")) {
        if (method === "GET") {
          const res = await originalFetch(`${cfg.apiBase}/api/local/pos/products`, { headers: localHeaders });
          const data = await res.json();
          return jsonResponse({ success: true, products: data.products || [], data: data.products || [] });
        }
        if (method === "POST" || method === "PATCH") {
          const res = await originalFetch(`${cfg.apiBase}/api/local/inventory/adjust`, {
            method: "POST",
            headers: localHeaders,
            body: init?.body,
          });
          const data = await res.json();
          return jsonResponse(data, res.status);
        }
      }

      if (apiPath.startsWith("/api/admin/finance") || apiPath.startsWith("/api/finance")) {
        const res = await originalFetch(`${cfg.apiBase}/api/local/finance/summary`, { headers: localHeaders });
        const data = await res.json();
        return jsonResponse({ success: true, ...data, data: data.summary || data }, res.status);
      }

      if (apiPath.startsWith("/api/expenses") || apiPath.startsWith("/api/admin/expenses")) {
        const res = await originalFetch(`${cfg.apiBase}/api/local/finance/expenses`, {
          method: method === "GET" ? "GET" : "POST",
          headers: localHeaders,
          body: method !== "GET" ? init?.body : undefined,
        });
        const data = await res.json();
        return jsonResponse({ success: true, expenses: data.expenses || [], data: data.expenses || data.expense }, res.status);
      }

      if (apiPath.startsWith("/api/admin/fees") || apiPath.startsWith("/api/admin/student-fee-records") || apiPath.startsWith("/api/school/fees")) {
        const res = await originalFetch(`${cfg.apiBase}/api/local/school/fees`, {
          method: method === "GET" ? "GET" : "POST",
          headers: localHeaders,
          body: method !== "GET" ? init?.body : undefined,
        });
        const data = await res.json();
        return jsonResponse({ success: true, fees: data.fees || [], data: data.fees || data.fee || [] }, res.status);
      }

      if (apiPath.startsWith("/api/admin/staff-attendance") || apiPath.startsWith("/api/staff/attendance")) {
        const res = await originalFetch(`${cfg.apiBase}/api/local/staff/attendance`, {
          method: method === "GET" ? "GET" : "POST",
          headers: localHeaders,
          body: method !== "GET" ? init?.body : undefined,
        });
        const data = await res.json();
        return jsonResponse({ success: true, logs: data.logs || data.records || [], data: data.logs || data.records || [] }, res.status);
      }

      if (apiPath.startsWith("/api/admin/patients") || apiPath.startsWith("/api/health/visits") || apiPath.startsWith("/api/clinic")) {
        const res = await originalFetch(`${cfg.apiBase}/api/local/clinic/visits`, {
          method: method === "GET" ? "GET" : "POST",
          headers: localHeaders,
          body: method !== "GET" ? init?.body : undefined,
        });
        const data = await res.json();
        return jsonResponse({ success: true, visits: data.visits || [], patients: data.visits || [], data: data.visits || [] }, res.status);
      }

      if (apiPath.startsWith("/api/bookings") || apiPath.startsWith("/api/admin/bookings") || apiPath.startsWith("/api/admin/appointments") || apiPath.startsWith("/api/health/appointments")) {
        const res = await originalFetch(`${cfg.apiBase}/api/local/bookings`, {
          method: method === "GET" ? "GET" : "POST",
          headers: localHeaders,
          body: method !== "GET" ? init?.body : undefined,
        });
        const data = await res.json();
        return jsonResponse({ success: true, bookings: data.bookings || [], appointments: data.bookings || [], data: data.bookings || [] }, res.status);
      }

      if (apiPath.startsWith("/api/restaurant/tables") || apiPath.startsWith("/api/kds") || apiPath.startsWith("/api/admin/tables")) {
        const res = await originalFetch(`${cfg.apiBase}/api/local/restaurant/sessions`, {
          method: method === "GET" ? "GET" : "POST",
          headers: localHeaders,
          body: method !== "GET" ? init?.body : undefined,
        });
        const data = await res.json();
        return jsonResponse({ success: true, tables: data.sessions || data.tables || [], tickets: data.sessions || [], data: data.sessions || [] }, res.status);
      }

      if (apiPath.startsWith("/api/property/rent") || apiPath.startsWith("/api/admin/rent-receipts")) {
        const res = await originalFetch(`${cfg.apiBase}/api/local/property/rent-receipts`, {
          method: method === "GET" ? "GET" : "POST",
          headers: localHeaders,
          body: method !== "GET" ? init?.body : undefined,
        });
        const data = await res.json();
        return jsonResponse({ success: true, receipts: data.receipts || [], data: data.receipts || [] }, res.status);
      }

      if (apiPath.startsWith("/api/services/queue/public")) {
        return jsonResponse({ success: true, storeName: "SalesmanPro Store", nowServing: [], waiting: [] });
      }
      if (method === "GET" && apiPath.startsWith("/api/ghuba/seller/categories")) {
        const res = await originalFetch(`${cfg.apiBase}/api/local/snapshots/ghubaCategories`, { headers: localHeaders });
        const data = await res.json();
        let cats = Array.isArray(data.items) ? data.items : [];
        if (cats.length === 0) {
          const fallbackRes = await originalFetch(`${cfg.apiBase}/api/local/snapshots/productCategories`, { headers: localHeaders });
          const fallbackData = await fallbackRes.json();
          const rawCats = Array.isArray(fallbackData.items) ? fallbackData.items : [];
          cats = rawCats.map((c: any) => ({
            ...c,
            subcategories: Array.isArray(c.subcategories)
              ? c.subcategories.map((s: any) => (typeof s === "string" ? s : s?.name || "")).filter(Boolean)
              : [],
            brands: Array.isArray(c.brands)
              ? c.brands
              : Array.isArray(c.allBrands)
                ? c.allBrands
                : [],
          }));
        }
        return jsonResponse({ success: true, categories: cats, count: cats.length }, res.status);
      }

      if (method === "GET" && apiPath.startsWith("/api/admin/get-store-categories")) {
        const res = await originalFetch(`${cfg.apiBase}/api/local/snapshots/categories`, { headers: localHeaders });
        const data = await res.json();
        const results = Array.isArray(data.items) ? data.items : [];
        return jsonResponse({
          success: true,
          data: {
            InfoResponse: { count: results.length, next: null, prev: null, pages: 1 },
            results,
          },
        }, res.status);
      }

      if (method === "GET" && apiPath.startsWith("/api/admin/get-all-categories")) {
        const res = await originalFetch(`${cfg.apiBase}/api/local/snapshots/productCategories`, { headers: localHeaders });
        const data = await res.json();
        const results = Array.isArray(data.items) ? data.items : [];
        return jsonResponse({
          success: true,
          data: {
            InfoResponse: { count: results.length, next: 0, prev: 0, pages: 1 },
            results,
          },
        }, res.status);
      }

      if (method === "POST" && apiPath.startsWith("/api/media/upload-session")) {
        let contentType = "image/jpeg";
        try {
          const parsed = typeof init?.body === "string" ? JSON.parse(init.body) : {};
          if (parsed?.contentType) contentType = String(parsed.contentType);
        } catch { }
        const mediaId = `locmedia_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
        const encodedSecret = encodeURIComponent(cfg.secret);
        const uploadUrl = `${cfg.apiBase}/api/local/media/vault-upload/${mediaId}?secret=${encodedSecret}`;
        const publicUrl = `${cfg.apiBase}/api/local/media/${mediaId}?secret=${encodedSecret}`;
        return jsonResponse({
          success: true,
          mediaId,
          storageKey: mediaId,
          key: mediaId,
          uploadUrl,
          publicUrl,
          cdnUrl: publicUrl,
          contentType,
          offlineVault: true,
        }, 200);
      }

      if (method === "POST" && apiPath.startsWith("/api/media/verify-upload")) {
        let parsed: any = {};
        try {
          parsed = typeof init?.body === "string" ? JSON.parse(init.body) : {};
        } catch { }
        const mediaId = parsed?.mediaId || parsed?.storageKey || parsed?.key || "";
        const encodedSecret = encodeURIComponent(cfg.secret);
        const publicUrl = mediaId
          ? `${cfg.apiBase}/api/local/media/${mediaId}?secret=${encodedSecret}`
          : (parsed?.cdnUrl || parsed?.publicUrl || "");
        return jsonResponse({
          success: true,
          verified: true,
          mediaId,
          url: publicUrl,
          cdnUrl: publicUrl,
          publicUrl,
          offlineVault: true,
        }, 200);
      }

      if (method === "POST" && apiPath.startsWith("/api/admin/post-product")) {
        const res = await originalFetch(`${cfg.apiBase}/api/local/entities/products`, {
          method: "POST",
          headers: localHeaders,
          body: typeof init?.body === "string" ? init.body : "{}",
        });
        const data = await res.json();
        return jsonResponse({ success: data.success !== false, product: data.item, data: data.item, offlineCommitted: true }, res.status);
      }

      if (method === "POST" && apiPath.startsWith("/api/admin/post-market-list")) {
        const res = await originalFetch(`${cfg.apiBase}/api/local/entities/marketplaceListings`, {
          method: "POST",
          headers: localHeaders,
          body: typeof init?.body === "string" ? init.body : "{}",
        });
        const data = await res.json();
        return jsonResponse({ success: data.success !== false, listing: data.item, data: data.item, offlineCommitted: true }, res.status);
      }

      if (method === "GET" && (apiPath.startsWith("/api/admin/post-market-list") || apiPath.startsWith("/api/marketplace"))) {
        const res = await originalFetch(`${cfg.apiBase}/api/local/pos/products`, { headers: localHeaders });
        const data = await res.json();
        return jsonResponse({ success: true, data: data.products || [], products: data.products || [], listings: data.products || [] });
      }
      if (apiPath.startsWith("/api/notifications")) {
        return jsonResponse({ success: true, notifications: [], unreadCount: 0 });
      }
      if (apiPath.startsWith("/api/pos/health") || apiPath.startsWith("/api/health")) {
        return originalFetch(`${cfg.apiBase}/api/local/health`, { headers: localHeaders });
      }
      if (apiPath.startsWith("/api/sync/status")) {
        return originalFetch(`${cfg.apiBase}/api/local/sync/status`, { headers: localHeaders });
      }

      const entityRoutes: Array<[RegExp, string]> = [
        [/^\/api\/(admin\/)?blogs|^\/api\/blog/i, "blogs"],
        [/^\/api\/(admin\/)?seo-?blogs/i, "seoBlogs"],
        [/^\/api\/(admin\/)?writers/i, "writers"],
        [/^\/api\/(admin\/)?podcasts/i, "podcasts"],
        [/^\/api\/(admin\/)?newsletters/i, "newsletters"],
        [/^\/api\/(admin\/)?subscribers/i, "subscribers"],
        [/^\/api\/(admin\/)?faqs?/i, "faqs"],
        [/^\/api\/(admin\/)?testimonials?/i, "testimonials"],
        [/^\/api\/(admin\/)?banners?/i, "banners"],
        [/^\/api\/(admin\/)?galler(y|ies)/i, "galleries"],
        [/^\/api\/(admin\/)?polic(y|ies)/i, "policies"],
        [/^\/api\/(admin\/)?website-?pages|^\/api\/(admin\/)?pages/i, "pages"],
        [/^\/api\/(admin\/)?announcements/i, "announcements"],
        [/^\/api\/(admin\/)?videos/i, "videos"],
        [/^\/api\/(admin\/)?photos/i, "photos"],
        [/^\/api\/(admin\/)?contents/i, "contents"],
        [/^\/api\/(admin\/)?students/i, "students"],
        [/^\/api\/(admin\/)?(teachers|educators)/i, "teachers"],
        [/^\/api\/(admin\/)?parents/i, "parents"],
        [/^\/api\/(admin\/)?(classes|classrooms)/i, "classrooms"],
        [/^\/api\/(admin\/)?class-?schedules/i, "classSchedules"],
        [/^\/api\/(admin\/)?academic-?years/i, "academicYears"],
        [/^\/api\/(admin\/)?academic-?levels/i, "academicLevels"],
        [/^\/api\/(admin\/)?terms/i, "terms"],
        [/^\/api\/(admin\/)?courses/i, "courses"],
        [/^\/api\/(admin\/)?departments/i, "departments"],
        [/^\/api\/(admin\/)?exams/i, "exams"],
        [/^\/api\/(admin\/)?exam-?categories/i, "examCategories"],
        [/^\/api\/(admin\/)?fee-?items/i, "feeItems"],
        [/^\/api\/(admin\/)?grades/i, "grades"],
        [/^\/api\/(admin\/)?attendance/i, "attendance"],
        [/^\/api\/(admin\/)?library-?members/i, "libraryMembers"],
        [/^\/api\/(admin\/)?library/i, "libraryBooks"],
        [/^\/api\/(admin\/)?(transport\/)?vehicles/i, "transportVehicles"],
        [/^\/api\/(admin\/)?(transport\/)?routes/i, "transportRoutes"],
        [/^\/api\/(admin\/)?doctors/i, "doctors"],
        [/^\/api\/(admin\/)?prescriptions/i, "prescriptions"],
        [/^\/api\/(admin\/)?diagnoses/i, "diagnoses"],
        [/^\/api\/(admin\/)?lab-?orders/i, "labOrders"],
        [/^\/api\/(admin\/)?referrals/i, "referrals"],
        [/^\/api\/(admin\/)?service-?queue/i, "serviceQueue"],
        [/^\/api\/(admin\/)?restaurant-?areas/i, "restaurantAreas"],
        [/^\/api\/(admin\/)?reservations/i, "reservations"],
        [/^\/api\/(admin\/)?recipes/i, "recipes"],
        [/^\/api\/(admin\/)?ingredients/i, "ingredients"],
        [/^\/api\/(admin\/)?leases|^\/api\/property\/leases/i, "propertyLeases"],
        [/^\/api\/(admin\/)?property-?owners/i, "propertyOwners"],
        [/^\/api\/(admin\/)?property-?expenses/i, "propertyExpenses"],
        [/^\/api\/(admin\/)?property-?inspections/i, "propertyInspections"],
        [/^\/api\/(admin\/)?showings/i, "showings"],
        [/^\/api\/(admin\/)?inquiries/i, "inquiries"],
        [/^\/api\/(admin\/)?hostel-?members/i, "hostelMembers"],
        [/^\/api\/(admin\/)?hostel-?fees/i, "hostelFees"],
        [/^\/api\/(admin\/)?hostels?/i, "hostelBlocks"],
        [/^\/api\/(admin\/)?(staff-members|staff)/i, "staff"],
        [/^\/api\/(admin\/)?sales-?agents/i, "salesAgents"],
        [/^\/api\/ghuba\/seller\/listings/i, "marketplaceListings"],
        [/^\/api\/(admin\/)?roles/i, "roles"],
        [/^\/api\/(admin\/)?schedules/i, "staffSchedules"],
        [/^\/api\/(admin\/)?leave/i, "leaveRequests"],
        [/^\/api\/(admin\/)?payroll/i, "payroll"],
        [/^\/api\/(admin\/)?suppliers/i, "suppliers"],
        [/^\/api\/(admin\/)?purchase-?orders/i, "purchaseOrders"],
        [/^\/api\/(admin\/)?invoices/i, "invoices"],
        [/^\/api\/(admin\/)?quotations/i, "quotations"],
        [/^\/api\/(admin\/)?payments/i, "payments"],
        [/^\/api\/(admin\/)?clients/i, "clients"],
        [/^\/api\/(admin\/)?services/i, "services"],
        [/^\/api\/(admin\/)?job-?cards/i, "jobCards"],
        [/^\/api\/(admin\/)?events/i, "events"],
        [/^\/api\/(admin\/)?event-?registrations/i, "eventRegistrations"],
        [/^\/api\/(admin\/)?support-?tickets/i, "supportTickets"],
        [/^\/api\/(admin\/)?tickets|^\/api\/support/i, "tickets"],
        [/^\/api\/(admin\/)?leads/i, "leads"],
        [/^\/api\/(admin\/)?tasks/i, "tasks"],
        [/^\/api\/(admin\/)?promotions/i, "promotions"],
        [/^\/api\/(admin\/)?product-?categories/i, "productCategories"],
        [/^\/api\/(admin\/)?categories/i, "categories"],
        [/^\/api\/(admin\/)?branches|^\/api\/(admin\/)?locations/i, "branches"],
        [/^\/api\/(admin\/)?membership-?plans/i, "membershipPlans"],
        [/^\/api\/(admin\/)?gym-?check-?ins/i, "gymCheckIns"],
        [/^\/api\/(admin\/)?training-?plans/i, "trainingPlans"],
        [/^\/api\/(admin\/)?memberships|^\/api\/fitness/i, "fitnessMemberships"],
        [/^\/api\/(admin\/)?equipment/i, "equipment"],
        [/^\/api\/(admin\/)?tour-?departures/i, "tourDepartures"],
        [/^\/api\/(admin\/)?tours|^\/api\/travel/i, "tourPackages"],
        [/^\/api\/(admin\/)?destinations/i, "destinations"],
        [/^\/api\/(admin\/)?nonprofit-?programs/i, "nonprofitPrograms"],
        [/^\/api\/(admin\/)?donors/i, "donors"],
        [/^\/api\/(admin\/)?donations/i, "donations"],
        [/^\/api\/(admin\/)?beneficiaries/i, "beneficiaries"],
        [/^\/api\/(admin\/)?volunteers/i, "volunteers"],
        [/^\/api\/(admin\/)?grants/i, "grants"],
        [/^\/api\/(admin\/)?campaigns/i, "campaigns"],
        [/^\/api\/(admin\/)?assets/i, "assets"],
        [/^\/api\/(admin\/)?budgets/i, "budgets"],
        [/^\/api\/(admin\/)?accounts|^\/api\/chart-of-accounts/i, "chartOfAccounts"],
      ];

      for (const [pattern, col] of entityRoutes) {
        if (pattern.test(apiPath)) {
          const cleanPath = apiPath.split("?")[0];
          const pathParts = cleanPath.split("/").filter(Boolean);
          const lastSeg = pathParts[pathParts.length - 1] || "";
          const matchResult = cleanPath.match(pattern);
          const matchedPrefix = matchResult ? matchResult[0] : "";
          const hasIdSuffix = cleanPath.length > matchedPrefix.length + 1 && lastSeg.length > 0;
          const urlId = hasIdSuffix ? lastSeg : "";

          if (method === "GET") {
            if (urlId) {
              const res = await originalFetch(
                `${cfg.apiBase}/api/local/entities/${encodeURIComponent(col)}/${encodeURIComponent(urlId)}`,
                { headers: localHeaders }
              );
              const data = await res.json();
              return jsonResponse({ success: data.success !== false, data: data.item, item: data.item }, res.status);
            }
            const res = await originalFetch(
              `${cfg.apiBase}/api/local/entities/${encodeURIComponent(col)}`,
              { headers: localHeaders }
            );
            const data = await res.json();
            const items = data.items || [];
            return jsonResponse({ success: true, data: items, items, [col]: items }, res.status);
          }

          if (method === "POST") {
            const res = await originalFetch(`${cfg.apiBase}/api/local/entities/${encodeURIComponent(col)}`, {
              method: "POST",
              headers: localHeaders,
              body: typeof init?.body === "string" ? init.body : "{}",
            });
            const data = await res.json();
            return jsonResponse(
              { success: true, data: data.item, item: data.item, offlineCommitted: true },
              res.status
            );
          }

          if (method === "PUT" || method === "PATCH") {
            let targetId = urlId;
            if (!targetId && typeof init?.body === "string") {
              try {
                const parsed = JSON.parse(init.body);
                targetId = parsed.id || parsed._id || "";
              } catch { }
            }
            if (targetId) {
              const res = await originalFetch(
                `${cfg.apiBase}/api/local/entities/${encodeURIComponent(col)}/${encodeURIComponent(targetId)}`,
                {
                  method: "PUT",
                  headers: localHeaders,
                  body: typeof init?.body === "string" ? init.body : "{}",
                }
              );
              const data = await res.json();
              return jsonResponse(
                { success: data.success !== false, data: data.item, item: data.item, offlineCommitted: true },
                res.status
              );
            }
          }

          if (method === "DELETE") {
            const qs = new URLSearchParams(apiPath.split("?")[1] || "");
            const targetId = urlId || qs.get("id") || "";
            if (targetId) {
              const res = await originalFetch(
                `${cfg.apiBase}/api/local/entities/${encodeURIComponent(col)}/${encodeURIComponent(targetId)}`,
                { method: "DELETE", headers: localHeaders }
              );
              const data = await res.json();
              return jsonResponse({ success: true, id: targetId, ...data, offlineCommitted: true }, res.status);
            }
          }
        }
      }

      if (navigator.onLine) {
        const cloudUrl = rawUrl.startsWith("/") ? `https://salesmanpro.store${rawUrl}` : rawUrl;
        return await originalFetch(cloudUrl, init);
      }
    } catch {
      // Fall through to clean offline JSON response
    }

    return jsonResponse({ success: false, isOffline: true, data: [], message: "Operating in local offline mode" }, 200);
  };
}
