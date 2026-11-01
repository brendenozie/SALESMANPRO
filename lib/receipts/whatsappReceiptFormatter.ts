/**
 * lib/receipts/whatsappReceiptFormatter.ts
 *
 * Formats a clean, professional, structured WhatsApp receipt message for customer orders.
 * Handles both successful payment completions and incomplete / pending / failed payments.
 */

export interface WhatsAppReceiptInput {
  storeName: string;
  storePhone?: string | null;
  storeEmail?: string | null;
  storeAddress?: string | null;
  trackingNumber: string;
  orderNumber?: string | null;
  createdAt?: string;
  orderDate?: string;
  customerName?: string | null;
  customerPhone?: string | null;
  isPaid: boolean;
  paymentStatus: string; // "COMPLETED" | "PAID" | "PENDING" | "FAILED" | "INITIATED" | etc.
  paymentMethod?: string | null;
  paymentOption?: string | null;
  escrowStatus?: string | null;
  isEscrowSecured?: boolean;
  currency?: string;
  pricing?: {
    subtotal: number;
    discount?: number;
    shipping?: number;
    tax?: number;
    total: number;
  };
  subtotal?: number;
  discount?: number;
  shippingFee?: number;
  tax?: number;
  total?: number;
  items: Array<{
    id?: string;
    name: string;
    quantity: number;
    price: number;
    totalPrice?: number;
    selectedOptions?: any;
  }>;
  destinationAddress?: string | null;
  shippingAddress?: string | null;
  trackingUrl?: string | null;
}

export function normalizeReceiptData(data: WhatsAppReceiptInput) {
  const currency = data.currency || "KES";
  const rawDate = data.createdAt || data.orderDate || new Date().toISOString();
  const subtotal = data.pricing?.subtotal ?? data.subtotal ?? 0;
  const discount = data.pricing?.discount ?? data.discount ?? 0;
  const shipping = data.pricing?.shipping ?? data.shippingFee ?? 0;
  const tax = data.pricing?.tax ?? data.tax ?? 0;
  const total = data.pricing?.total ?? data.total ?? (subtotal + shipping + tax - discount);
  const address = data.destinationAddress || data.shippingAddress || null;

  return {
    ...data,
    currency,
    createdAt: rawDate,
    pricing: {
      subtotal,
      discount,
      shipping,
      tax,
      total,
    },
    destinationAddress: address,
  };
}

export function formatWhatsAppReceiptText(rawInput: WhatsAppReceiptInput): string {
  const data = normalizeReceiptData(rawInput);
  const currency = data.currency;
  const dateFormatted = new Date(data.createdAt).toLocaleString("en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
  });

  // 1. Payment Status Heading & Callout
  let statusBadge = "";
  let paymentNotice = "";

  const paymentStatusUpper = (data.paymentStatus || "").toUpperCase();
  const paymentMethodClean = (data.paymentMethod || data.paymentOption || "Cash / Direct").toUpperCase();

  if (data.isPaid || paymentStatusUpper === "COMPLETED" || paymentStatusUpper === "PAID") {
    statusBadge = "✅ *PAYMENT STATUS: PAID & VERIFIED*";
    paymentNotice = `💳 *Payment Method:* ${paymentMethodClean}\n🔒 *Status:* Completed & Confirmed`;
    if (data.isEscrowSecured || data.escrowStatus === "DEPOSITED") {
      paymentNotice += `\n🛡️ *Protection:* Ghuba Escrow Secured`;
    }
  } else if (paymentStatusUpper === "FAILED" || paymentStatusUpper === "CANCELLED") {
    statusBadge = "❌ *PAYMENT STATUS: FAILED / INCOMPLETE*";
    paymentNotice = `⚠️ *Alert:* Payment of ${currency} ${data.pricing.total.toLocaleString()} was NOT completed.\n🚫 *NOTE: THIS IS NOT A VALID PROOF OF PAYMENT.*\n👉 *Action Required:* Please retry payment or contact ${data.storeName}.`;
  } else if (
    (data.paymentOption || "").toLowerCase() === "cod" ||
    (data.paymentMethod || "").toLowerCase().includes("cash") ||
    paymentStatusUpper.includes("CASH")
  ) {
    statusBadge = "⏳ *PAYMENT STATUS: PENDING (CASH ON DELIVERY)*";
    paymentNotice = `💵 *Terms:* Cash on Delivery (Proforma / Delivery Manifest)\n💰 *Amount Due Upon Arrival:* ${currency} ${data.pricing.total.toLocaleString()}\n👉 Please have the exact payment ready for your courier rider. Official paid receipt issued upon delivery.`;
  } else {
    statusBadge = "⏳ *PAYMENT STATUS: AWAITING PAYMENT*";
    paymentNotice = `💳 *Payment Option:* ${paymentMethodClean}\n💰 *Amount Due:* ${currency} ${data.pricing.total.toLocaleString()}\n👉 Awaiting confirmation (e.g. M-Pesa PIN entry or bank processing).`;
  }

  // 2. Order Items List
  const itemsText = data.items
    .map((item, idx) => {
      let optionStr = "";
      if (item.selectedOptions) {
        if (typeof item.selectedOptions === "object" && !Array.isArray(item.selectedOptions)) {
          optionStr = ` (${Object.values(item.selectedOptions).join(", ")})`;
        } else if (Array.isArray(item.selectedOptions)) {
          optionStr = ` (${item.selectedOptions.map((o: any) => o.name || o.value || o).join(", ")})`;
        }
      }
      const itemTotal = item.totalPrice ?? item.price * (item.quantity || 1);
      return `  ${idx + 1}. *${item.name}*${optionStr}\n     Qty: ${item.quantity} × ${currency} ${item.price.toLocaleString()} = *${currency} ${itemTotal.toLocaleString()}*`;
    })
    .join("\n");

  // 3. Financial Breakdown
  const financialLines: string[] = [
    `• Subtotal: ${currency} ${data.pricing.subtotal.toLocaleString()}`,
  ];
  if (data.pricing.discount && data.pricing.discount > 0) {
    financialLines.push(`• Discount: -${currency} ${data.pricing.discount.toLocaleString()}`);
  }
  if (data.pricing.shipping && data.pricing.shipping > 0) {
    financialLines.push(`• Delivery / Courier: ${currency} ${data.pricing.shipping.toLocaleString()}`);
  }
  if (data.pricing.tax && data.pricing.tax > 0) {
    financialLines.push(`• Tax: ${currency} ${data.pricing.tax.toLocaleString()}`);
  }
  financialLines.push(`• *GRAND TOTAL:* *${currency} ${data.pricing.total.toLocaleString()}*`);

  // 4. Assemble Message
  const lines: string[] = [
    `🧾 *SALES RECEIPT & ORDER SUMMARY*`,
    `🏪 *${data.storeName}*`,
    ...(data.storeAddress ? [`📍 ${data.storeAddress}`] : []),
    ...(data.storePhone ? [`📞 Tel: ${data.storePhone}`] : []),
    `--------------------------------------`,
    `📦 *Order / Tracking #:* \`${data.trackingNumber}\``,
    `📅 *Date:* ${dateFormatted}`,
    `--------------------------------------`,
    statusBadge,
    paymentNotice,
    `--------------------------------------`,
    `🛒 *ITEMS PURCHASED:*`,
    itemsText || "  • 1x Order Consignment",
    `--------------------------------------`,
    `💰 *PRICE BREAKDOWN:*`,
    financialLines.join("\n"),
    `--------------------------------------`,
    ...(data.destinationAddress ? [`🚚 *Delivery Destination:*\n${data.destinationAddress}\n--------------------------------------`] : []),
    ...(data.trackingUrl ? [`🔗 *Live Tracking & Receipt Portal:*\n${data.trackingUrl}\n--------------------------------------`] : []),
    `Thank you for shopping with *${data.storeName}*! If you have any inquiries, reply to this chat or call us directly.`,
  ];

  return lines.join("\n");
}

export function buildWhatsAppShareUrl(phone: string | null | undefined, text: string): string {
  const cleanPhone = (phone || "").replace(/[^\d]/g, "");
  const encodedText = encodeURIComponent(text);
  if (cleanPhone && cleanPhone.length >= 9) {
    return `https://wa.me/${cleanPhone}?text=${encodedText}`;
  }
  return `https://wa.me/?text=${encodedText}`;
}
