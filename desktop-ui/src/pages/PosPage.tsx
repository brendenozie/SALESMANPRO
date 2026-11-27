import { useEffect, useState, useMemo } from "react";
import { Search, Plus, Minus, Trash2, Printer, ShoppingBag } from "lucide-react";
import { localFetch, ProductItem, OrderRecord, printOrderReceipt, kickCashDrawer } from "../lib/localApi";
import { useRuntime } from "../context/RuntimeContext";

interface CartLine {
  productId: string;
  marketplaceListingId: string;
  name: string;
  unitPrice: number;
  quantity: number;
  discount: number;
}

export function PosPage() {
  const { session, notify, refreshSyncStatus } = useRuntime();
  const [products, setProducts] = useState<ProductItem[]>([]);
  const [search, setSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("ALL");
  const [cart, setCart] = useState<CartLine[]>([]);
  const [paymentMethod, setPaymentMethod] = useState("cash");
  const [tendered, setTendered] = useState("");
  const [discountAmount, setDiscountAmount] = useState("0");
  const [submitting, setSubmitting] = useState(false);

  const loadProducts = async (q = search) => {
    try {
      const data = await localFetch<{ products: ProductItem[] }>(`/api/local/pos/products?q=${encodeURIComponent(q)}`);
      setProducts(data.products || []);
    } catch (err: any) {
      notify(`Catalog error: ${err.message}`, "error");
    }
  };

  useEffect(() => {
    loadProducts("");
  }, []);

  const categories = useMemo(() => {
    const set = new Set<string>(["ALL"]);
    products.forEach((p) => set.add(p.categoryName || "General"));
    return Array.from(set);
  }, [products]);

  const visibleProducts = useMemo(() => {
    return products.filter((p) => {
      if (selectedCategory !== "ALL" && (p.categoryName || "General") !== selectedCategory) return false;
      return true;
    });
  }, [products, selectedCategory]);

  const addToCart = (p: ProductItem) => {
    setCart((prev) => {
      const idx = prev.findIndex((x) => x.productId === p.id);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = { ...copy[idx], quantity: copy[idx].quantity + 1 };
        return copy;
      }
      return [
        ...prev,
        {
          productId: p.id,
          marketplaceListingId: p.marketplaceListingId || p.id,
          name: p.name,
          unitPrice: Number(p.finalPrice || p.sellingPrice || 0),
          quantity: 1,
          discount: 0,
        },
      ];
    });
  };

  const updateQty = (productId: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((c) => (c.productId === productId ? { ...c, quantity: c.quantity + delta } : c))
        .filter((c) => c.quantity > 0)
    );
  };

  const subtotal = cart.reduce((acc, i) => acc + i.unitPrice * i.quantity, 0);
  const discount = Math.min(subtotal, Math.max(0, parseFloat(discountAmount || "0") || 0));
  const total = Math.max(0, subtotal - discount);
  const tenderedNum = parseFloat(tendered || "0") || 0;
  const changeDue = paymentMethod === "cash" ? Math.max(0, tenderedNum - total) : 0;

  const completeSale = async () => {
    if (cart.length === 0) return notify("Add at least one item to cart", "error");
    setSubmitting(true);
    try {
      const res = await localFetch<{ order: OrderRecord }>("/api/local/pos/sales", {
        method: "POST",
        body: JSON.stringify({
          paymentMethod,
          discountAmount: discount,
          amountTendered: tenderedNum || total,
          items: cart,
        }),
      });
      notify(`Committed locally! Receipt ${res.order.receiptNumber}`, "success");
      printOrderReceipt(res.order, session?.company?.name || "SalesmanPro Store");
      if (paymentMethod === "cash") kickCashDrawer();
      setCart([]);
      setTendered("");
      setDiscountAmount("0");
      await loadProducts();
      await refreshSyncStatus();
    } catch (err: any) {
      notify(`Sale failed: ${err.message}`, "error");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 h-[calc(100vh-6.25rem)]">
      {/* Left: Catalog */}
      <div className="lg:col-span-7 xl:col-span-8 flex flex-col min-h-0 gap-3">
        <div className="flex gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                loadProducts(e.target.value);
              }}
              placeholder="Scan barcode or search product name / SKU..."
              className="w-full pl-9 pr-3 py-2 rounded-xl bg-[#0f172a] border border-slate-800 text-sm text-white focus:outline-none focus:border-amber-500"
            />
          </div>
        </div>

        {/* Category Pills */}
        <div className="flex gap-1.5 overflow-x-auto pb-1 shrink-0">
          {categories.map((cat) => (
            <button
              key={cat}
              onClick={() => setSelectedCategory(cat)}
              className={`px-3 py-1 rounded-full text-xs font-semibold shrink-0 border transition ${
                selectedCategory === cat
                  ? "bg-amber-500 text-black border-amber-500"
                  : "bg-[#0f172a] text-slate-300 border-slate-800 hover:border-slate-700"
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        {/* Product Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-2.5 overflow-y-auto pr-1">
          {visibleProducts.length === 0 ? (
            <div className="col-span-full p-8 text-center rounded-2xl bg-[#0f172a] border border-slate-800 text-xs text-slate-400">
              No products cached locally yet. Sign in online once and click <strong>Sync</strong> to bootstrap your catalog.
            </div>
          ) : (
            visibleProducts.map((p) => (
              <button
                key={p.id}
                onClick={() => addToCart(p)}
                className="text-left p-3.5 rounded-2xl bg-[#0f172a] border border-slate-800 hover:border-amber-500/70 transition flex flex-col justify-between gap-2 group"
              >
                <div>
                  <div className="font-bold text-xs text-white group-hover:text-amber-300 line-clamp-2">{p.name}</div>
                  <div className="text-[11px] text-slate-500 mt-0.5">{p.sku || p.barcode || "No SKU"}</div>
                </div>
                <div className="flex items-center justify-between pt-1">
                  <span className="font-black text-sm text-amber-400">
                    {Number(p.finalPrice || p.sellingPrice).toFixed(2)}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      p.stockQty <= p.reorderThreshold
                        ? "bg-amber-500/15 text-amber-400"
                        : "bg-emerald-500/15 text-emerald-400"
                    }`}
                  >
                    Qty: {p.stockQty}
                  </span>
                </div>
              </button>
            ))
          )}
        </div>
      </div>

      {/* Right: Cart & Checkout */}
      <div className="lg:col-span-5 xl:col-span-4 rounded-2xl bg-[#0f172a] border border-slate-800 p-4 flex flex-col justify-between min-h-0">
        <div className="flex items-center justify-between pb-3 border-b border-slate-800">
          <h2 className="font-bold text-sm text-white flex items-center gap-2">
            <ShoppingBag className="w-4 h-4 text-amber-400" /> Active Cart ({cart.length})
          </h2>
          {cart.length > 0 && (
            <button onClick={() => setCart([])} className="text-xs text-rose-400 hover:underline font-semibold">
              Clear
            </button>
          )}
        </div>

        <div className="flex-1 overflow-y-auto py-2 space-y-2">
          {cart.length === 0 ? (
            <div className="h-full flex items-center justify-center text-xs text-slate-500">
              Tap products on the left or scan a barcode to start a sale.
            </div>
          ) : (
            cart.map((item) => (
              <div
                key={item.productId}
                className="p-2.5 rounded-xl bg-slate-900/80 border border-slate-800 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="text-xs font-bold text-white truncate">{item.name}</div>
                  <div className="text-[11px] text-slate-400">{item.unitPrice.toFixed(2)} each</div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    onClick={() => updateQty(item.productId, -1)}
                    className="p-1 rounded-lg bg-slate-800 hover:bg-slate-700"
                  >
                    <Minus className="w-3 h-3" />
                  </button>
                  <span className="w-6 text-center text-xs font-bold">{item.quantity}</span>
                  <button
                    onClick={() => updateQty(item.productId, 1)}
                    className="p-1 rounded-lg bg-slate-800 hover:bg-slate-700"
                  >
                    <Plus className="w-3 h-3" />
                  </button>
                  <button
                    onClick={() => updateQty(item.productId, -item.quantity)}
                    className="p-1 rounded-lg text-rose-400 hover:bg-rose-500/15 ml-1"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        <div className="pt-3 border-t border-slate-800 space-y-2.5">
          <div className="grid grid-cols-2 gap-2">
            <select
              value={paymentMethod}
              onChange={(e) => setPaymentMethod(e.target.value)}
              className="px-2.5 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white"
            >
              <option value="cash">Cash (Offline Confirmed)</option>
              <option value="credit">Store Credit (Offline)</option>
              <option value="mpesa">M-Pesa (Pending Online)</option>
              <option value="card">Card / Paystack (Pending)</option>
            </select>
            <input
              type="number"
              value={discountAmount}
              onChange={(e) => setDiscountAmount(e.target.value)}
              placeholder="Discount"
              className="px-2.5 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white"
            />
          </div>

          {paymentMethod === "cash" && (
            <div className="flex items-center gap-2">
              <input
                type="number"
                value={tendered}
                onChange={(e) => setTendered(e.target.value)}
                placeholder="Cash Tendered"
                className="flex-1 px-2.5 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white"
              />
              <div className="text-right text-xs">
                <div className="text-slate-400">Change</div>
                <div className="font-bold text-emerald-400">{changeDue.toFixed(2)}</div>
              </div>
            </div>
          )}

          {(paymentMethod === "mpesa" || paymentMethod === "card") && (
            <div className="text-[11px] text-amber-300 bg-amber-500/10 border border-amber-500/30 rounded-xl px-3 py-2">
              Recorded as <strong>PENDING_ONLINE</strong> until verified by SalesmanPro Cloud.
            </div>
          )}

          <div className="flex items-center justify-between text-lg font-black text-white pt-1">
            <span>Total</span>
            <span className="text-amber-400">{total.toFixed(2)}</span>
          </div>

          <button
            onClick={completeSale}
            disabled={submitting || cart.length === 0}
            className="w-full py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-extrabold text-sm flex items-center justify-center gap-2 transition disabled:opacity-50"
          >
            <Printer className="w-4 h-4" />
            {submitting ? "Committing..." : "Complete Sale & Print Receipt"}
          </button>
        </div>
      </div>
    </div>
  );
}
