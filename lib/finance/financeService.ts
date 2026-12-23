/**
 * lib/finance/financeService.ts
 *
 * Authoritative Business Finance & Operations Engine for SalesmanPro.
 * Computes Income Statement (P&L), Cost of Goods Sold (COGS), Cash Flow,
 * Accounts Receivable (AR), Accounts Payable (AP), Inventory Valuation,
 * Tax/VAT Summaries, and Operational Attention Items.
 */

import prisma from "@/server/db/prismadb";
import { isUnset } from "@/lib/isUnset";

export interface DateRangeFilter {
  startDate?: Date | string | null;
  endDate?: Date | string | null;
}

function parseDateRange(filter?: DateRangeFilter) {
  let gte: Date | undefined = undefined;
  let lte: Date | undefined = undefined;

  if (filter?.startDate) {
    gte = new Date(filter.startDate);
    gte.setHours(0, 0, 0, 0);
  }
  if (filter?.endDate) {
    lte = new Date(filter.endDate);
    lte.setHours(23, 59, 59, 999);
  }

  return { gte, lte };
}

function round2(val: number): number {
  if (!Number.isFinite(val) || isNaN(val)) return 0;
  return Math.round((val + Number.EPSILON) * 100) / 100;
}

/* -------------------------------------------------------------------------- */
/* 1. INCOME STATEMENT / PROFIT & LOSS                                        */
/* -------------------------------------------------------------------------- */

export interface ExpenseCategoryBreakdown {
  category: string;
  amount: number;
  count: number;
  percentage: number;
}

export interface IncomeStatementResult {
  period: {
    startDate: string | null;
    endDate: string | null;
  };
  revenue: {
    grossSales: number;
    discounts: number;
    returnsAndRefunds: number;
    netRevenue: number;
  };
  cogs: {
    totalCOGS: number;
    itemsSold: number;
  };
  profitability: {
    grossProfit: number;
    grossMarginPercentage: number;
    totalOperatingExpenses: number;
    operatingProfit: number; // EBIT
    operatingMarginPercentage: number;
    taxes: number;
    netProfit: number;
    netMarginPercentage: number;
  };
  expenseBreakdown: ExpenseCategoryBreakdown[];
  currency: string;
}

export async function getIncomeStatement(
  companyId: string,
  filter?: DateRangeFilter
): Promise<IncomeStatementResult> {
  const { gte, lte } = parseDateRange(filter);

  // Fetch company currency
  const company = await prisma.company.findUnique({
    where: { id: companyId },
    select: { currency: true },
  });
  const currency = company?.currency || "KES";

  // Build Date filters
  const dateClause = gte || lte ? { gte, lte } : undefined;

  // 1. Fetch valid orders contributing to revenue
  // We include orders with COMPLETED, PAID, SHIPPED, READY_FOR_PICKUP, OUT_FOR_DELIVERY, or PENDING with COMPLETED payment
  const orders = await prisma.customerOrder.findMany({
    where: {
      companyId,
      createdAt: dateClause,
      status: { notIn: ["CANCELLED", "FAILED"] },
    },
    include: {
      items: {
        include: {
          marketplaceListing: {
            select: { buyingPrice: true, sellingPrice: true, category: true, name: true },
          },
          product: {
            select: { costPrice: true, sellingPrice: true, category: true, name: true },
          },
        },
      },
    },
  });

  // Calculate Gross Sales, Discounts, Shipping, Tax, and COGS from Orders
  let grossSales = 0;
  let totalDiscounts = 0;
  let totalOrderTax = 0;
  let totalCOGS = 0;
  let itemsSold = 0;

  for (const order of orders) {
    const orderTotal = Number(order.totalFinalPrice ?? order.totalPrice ?? 0);
    grossSales += orderTotal;
    totalDiscounts += Number(order.totalDiscount ?? 0);
    totalOrderTax += Number(order.totalTax ?? 0);

    for (const item of order.items) {
      itemsSold += item.quantity;
      const unitCost =
        item.marketplaceListing?.buyingPrice ??
        item.product?.costPrice ??
        0;
      totalCOGS += item.quantity * unitCost;
    }
  }

  // 1b. Include standalone service/legal Invoices (not linked to a CustomerOrder) & BillingTransactions
  const [standaloneInvoices, billingTxs] = await Promise.all([
    prisma.invoice.findMany({
      where: {
        companyId,
        AND: isUnset("orderId"),
        issueDate: dateClause,
        status: { notIn: ["CANCELLED", "DRAFT"] },
      },
      select: {
        subtotal: true,
        taxAmount: true,
        discountAmount: true,
        amount: true,
        amountPaid: true,
        status: true,
      },
    }),
    prisma.billingTransaction.findMany({
      where: {
        companyId,
        status: "COMPLETED",
        transactionDate: dateClause,
      },
      select: { amount: true },
    }),
  ]);

  for (const inv of standaloneInvoices) {
    // Recognize billed invoice revenue (subtotal + tax - discount, or amount)
    grossSales += Number(inv.amount || 0);
    totalDiscounts += Number(inv.discountAmount || 0);
    totalOrderTax += Number(inv.taxAmount || 0);
  }

  for (const tx of billingTxs) {
    grossSales += Number(tx.amount || 0);
  }

  // 2. Fetch Returns & Refunds
  const returns = await prisma.return.findMany({
    where: {
      orderItem: {
        order: { companyId },
      },
      createdAt: dateClause,
      status: "APPROVED",
    },
    select: { refundAmount: true, quantity: true },
  });

  let returnsAndRefunds = 0;
  for (const ret of returns) {
    returnsAndRefunds += Number(ret.refundAmount ?? 0);
  }

  // Net Revenue = Gross Sales - Returns
  const netRevenue = Math.max(0, grossSales - returnsAndRefunds);

  // Gross Profit = Net Revenue - COGS
  const grossProfit = netRevenue - totalCOGS;
  const grossMarginPercentage = netRevenue > 0 ? (grossProfit / netRevenue) * 100 : 0;

  // 3. Fetch Operating Expenses
  const expenses = await prisma.expense.findMany({
    where: {
      companyId,
      date: dateClause,
      status: { notIn: ["Rejected"] },
    },
  });

  const categoryMap: Record<string, { amount: number; count: number }> = {};
  let totalOperatingExpenses = 0;
  let totalExpenseTax = 0;

  for (const exp of expenses) {
    const amt = Number(exp.amount || 0);
    totalOperatingExpenses += amt;
    totalExpenseTax += Number(exp.taxAmount || 0);

    const cat = exp.category?.trim() || "Miscellaneous";
    if (!categoryMap[cat]) {
      categoryMap[cat] = { amount: 0, count: 0 };
    }
    categoryMap[cat].amount += amt;
    categoryMap[cat].count += 1;
  }

  const expenseBreakdown: ExpenseCategoryBreakdown[] = Object.entries(categoryMap)
    .map(([category, data]) => ({
      category,
      amount: round2(data.amount),
      count: data.count,
      percentage: totalOperatingExpenses > 0 ? round2((data.amount / totalOperatingExpenses) * 100) : 0,
    }))
    .sort((a, b) => b.amount - a.amount);

  // 4. Operating Profit (EBIT) & Net Profit
  const operatingProfit = grossProfit - totalOperatingExpenses;
  const operatingMarginPercentage = netRevenue > 0 ? (operatingProfit / netRevenue) * 100 : 0;
  const netProfit = operatingProfit;
  const netMarginPercentage = netRevenue > 0 ? (netProfit / netRevenue) * 100 : 0;

  return {
    period: {
      startDate: gte ? gte.toISOString() : null,
      endDate: lte ? lte.toISOString() : null,
    },
    revenue: {
      grossSales: round2(grossSales),
      discounts: round2(totalDiscounts),
      returnsAndRefunds: round2(returnsAndRefunds),
      netRevenue: round2(netRevenue),
    },
    cogs: {
      totalCOGS: round2(totalCOGS),
      itemsSold,
    },
    profitability: {
      grossProfit: round2(grossProfit),
      grossMarginPercentage: round2(grossMarginPercentage),
      totalOperatingExpenses: round2(totalOperatingExpenses),
      operatingProfit: round2(operatingProfit),
      operatingMarginPercentage: round2(operatingMarginPercentage),
      taxes: round2(totalOrderTax),
      netProfit: round2(netProfit),
      netMarginPercentage: round2(netMarginPercentage),
    },
    expenseBreakdown,
    currency,
  };
}

/* -------------------------------------------------------------------------- */
/* 2. CASH FLOW STATEMENT                                                     */
/* -------------------------------------------------------------------------- */

export interface CashFlowMovement {
  source: string;
  amount: number;
  type: "IN" | "OUT";
  category: string;
  reference?: string;
  date: string;
}

export interface CashFlowResult {
  period: {
    startDate: string | null;
    endDate: string | null;
  };
  summary: {
    openingBalance: number;
    openingBalanceSource: "GL_ACCOUNTS" | "UNCONFIGURED";
    totalCashIn: number;
    totalCashOut: number;
    netCashMovement: number;
    closingBalance: number;
  };
  breakdown: {
    cashInByMethod: Record<string, number>;
    cashOutByCategory: Record<string, number>;
  };
  movements: CashFlowMovement[];
  currency: string;
}

export async function getCashFlowStatement(
  companyId: string,
  filter?: DateRangeFilter
): Promise<CashFlowResult> {
  const { gte, lte } = parseDateRange(filter);
  const dateClause = gte || lte ? { gte, lte } : undefined;

  const company = await prisma.company.findUnique({
    where: { id: companyId },
    select: { currency: true },
  });
  const currency = company?.currency || "KES";

  // 1. Money In: Completed customer order payments & invoice collections
  const payments = await prisma.payment.findMany({
    where: {
      companyId,
      status: "COMPLETED",
      createdAt: dateClause,
    },
    orderBy: { createdAt: "desc" },
  });

  let totalCashIn = 0;
  const cashInByMethod: Record<string, number> = {};
  const movements: CashFlowMovement[] = [];

  for (const p of payments) {
    const amt = Number(p.amount || 0);
    totalCashIn += amt;
    const method = String(p.provider || "CASH").toUpperCase();
    cashInByMethod[method] = (cashInByMethod[method] || 0) + amt;

    movements.push({
      source: `Customer Payment (${method})`,
      amount: round2(amt),
      type: "IN",
      category: "Sales Collection",
      reference: p.transactionId || p.providerTransactionId || undefined,
      date: p.createdAt?.toISOString() || new Date().toISOString(),
    });
  }

  // 1b. Money In: Standalone Invoice collections & BillingTransactions
  const [paidInvoices, completedBillingTxs] = await Promise.all([
    prisma.invoice.findMany({
      where: {
        companyId,
        AND: isUnset("orderId"),
        amountPaid: { gt: 0 },
        status: { not: "CANCELLED" },
        updatedAt: dateClause,
      },
      select: { id: true, invoiceNumber: true, customerName: true, amountPaid: true, updatedAt: true },
      orderBy: { updatedAt: "desc" },
    }),
    prisma.billingTransaction.findMany({
      where: {
        companyId,
        status: "COMPLETED",
        transactionDate: dateClause,
      },
      select: { id: true, amount: true, paymentMethod: true, transactionId: true, transactionDate: true },
      orderBy: { transactionDate: "desc" },
    }),
  ]);

  for (const inv of paidInvoices) {
    const amt = Number(inv.amountPaid || 0);
    totalCashIn += amt;
    cashInByMethod["INVOICE"] = (cashInByMethod["INVOICE"] || 0) + amt;
    movements.push({
      source: `Invoice Collection #${inv.invoiceNumber}${inv.customerName ? ` (${inv.customerName})` : ""}`,
      amount: round2(amt),
      type: "IN",
      category: "Invoice Collection",
      reference: inv.invoiceNumber,
      date: inv.updatedAt ? new Date(inv.updatedAt).toISOString() : new Date().toISOString(),
    });
  }

  for (const tx of completedBillingTxs) {
    const amt = Number(tx.amount || 0);
    totalCashIn += amt;
    const method = String(tx.paymentMethod || "BILLING").toUpperCase();
    cashInByMethod[method] = (cashInByMethod[method] || 0) + amt;
    movements.push({
      source: `Billing Transaction (${method})`,
      amount: round2(amt),
      type: "IN",
      category: "Client Billing",
      reference: tx.transactionId || tx.id,
      date: tx.transactionDate ? new Date(tx.transactionDate).toISOString() : new Date().toISOString(),
    });
  }

  // 2. Money Out: Expenses actually paid/reconciled
  const expenses = await prisma.expense.findMany({
    where: {
      companyId,
      status: { in: ["Paid", "COMPLETED", "Reconciled"] },
      date: dateClause,
    },
    orderBy: { date: "desc" },
  });

  let totalCashOut = 0;
  const cashOutByCategory: Record<string, number> = {};

  for (const exp of expenses) {
    const amt = Number(exp.amount || 0);
    totalCashOut += amt;
    const cat = exp.category || "General Expense";
    cashOutByCategory[cat] = (cashOutByCategory[cat] || 0) + amt;

    movements.push({
      source: `${exp.vendor || "Expense"} - ${exp.description || cat}`,
      amount: round2(amt),
      type: "OUT",
      category: cat,
      reference: exp.expenseId,
      date: exp.date ? new Date(exp.date).toISOString() : new Date().toISOString(),
    });
  }

  // 3. Money Out: Supplier payments
  let supplierPayments: any[] = [];
  try {
    supplierPayments = await prisma.supplierPayment.findMany({
      where: {
        bill: { companyId },
        paidAt: dateClause,
      },
      include: {
        bill: {
          include: { supplier: { select: { name: true } } },
        },
      },
      orderBy: { paidAt: "desc" },
    });
  } catch (err) {
    console.warn("getCashFlowStatement: supplierPayment include fallback", err);
  }

  for (const sp of supplierPayments) {
    const amt = Number(sp.amount || 0);
    totalCashOut += amt;
    const cat = "Supplier Bill Payment";
    cashOutByCategory[cat] = (cashOutByCategory[cat] || 0) + amt;

    movements.push({
      source: `Supplier Payment: ${sp.bill?.supplier?.name || "Vendor"} (${sp.bill?.billNumber || sp.billId || ""})`,
      amount: round2(amt),
      type: "OUT",
      category: "Procurement",
      reference: sp.reference || sp.id,
      date: sp.paidAt ? new Date(sp.paidAt).toISOString() : new Date().toISOString(),
    });
  }

  // 4. Money Out: Customer refunds
  const refunds = await prisma.return.findMany({
    where: {
      orderItem: { order: { companyId } },
      status: "APPROVED",
      createdAt: dateClause,
    },
    select: { refundAmount: true, createdAt: true, id: true },
  });

  for (const ref of refunds) {
    const amt = Number(ref.refundAmount || 0);
    if (amt > 0) {
      totalCashOut += amt;
      cashOutByCategory["Customer Refunds"] = (cashOutByCategory["Customer Refunds"] || 0) + amt;

      movements.push({
        source: `Customer Refund`,
        amount: round2(amt),
        type: "OUT",
        category: "Returns",
        reference: ref.id,
        date: ref.createdAt?.toISOString() || new Date().toISOString(),
      });
    }
  }

  // Sort all movements chronologically descending
  movements.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  const netCashMovement = totalCashIn - totalCashOut;

  // Derive Opening Balance from Chart of Accounts (ASSET / Cash & Bank accounts) + posted GL lines prior to startDate
  const assetAccounts = await prisma.chartOfAccount.findMany({
    where: { companyId, type: "ASSET", isActive: true },
    select: { id: true, code: true, name: true, category: true, openingBalance: true },
  });

  const cashAccounts = assetAccounts.filter((acc) => {
    const code = (acc.code || "").trim();
    const label = `${acc.name || ""} ${acc.category || ""}`.toLowerCase();
    return (
      code.startsWith("10") ||
      /\b(cash|bank|mpesa|mobile money|petty cash|treasury|checking|savings)\b/.test(label)
    );
  });

  let openingBalance = 0;
  let openingBalanceSource: "GL_ACCOUNTS" | "UNCONFIGURED" = "UNCONFIGURED";

  if (cashAccounts.length > 0) {
    openingBalanceSource = "GL_ACCOUNTS";
    openingBalance = cashAccounts.reduce((sum, acc) => sum + Number(acc.openingBalance || 0), 0);

    if (gte) {
      const cashAccountIds = cashAccounts.map((a) => a.id);
      const priorLines = await prisma.journalLine.findMany({
        where: {
          accountId: { in: cashAccountIds },
          journalEntry: {
            companyId,
            status: "POSTED",
            date: { lt: gte },
          },
        },
        select: { debit: true, credit: true },
      });

      for (const line of priorLines) {
        openingBalance += Number(line.debit || 0) - Number(line.credit || 0);
      }
    }
  }

  const closingBalance = openingBalance + netCashMovement;

  return {
    period: {
      startDate: gte ? gte.toISOString() : null,
      endDate: lte ? lte.toISOString() : null,
    },
    summary: {
      openingBalance: round2(openingBalance),
      openingBalanceSource,
      totalCashIn: round2(totalCashIn),
      totalCashOut: round2(totalCashOut),
      netCashMovement: round2(netCashMovement),
      closingBalance: round2(closingBalance),
    },
    breakdown: {
      cashInByMethod,
      cashOutByCategory,
    },
    movements: movements.slice(0, 100), // Top 100 most recent
    currency,
  };
}

/* -------------------------------------------------------------------------- */
/* 3. ACCOUNTS RECEIVABLE (CUSTOMER RECEIVABLES & AGING)                      */
/* -------------------------------------------------------------------------- */

export interface AgingBucket {
  current: number;     // not overdue
  days1to30: number;   // 1-30 days overdue
  days31to60: number;  // 31-60 days overdue
  days61to90: number;  // 61-90 days overdue
  daysOver90: number;  // >90 days overdue
  total: number;
}

export interface AccountsReceivableResult {
  totalReceivables: number;
  totalOverdue: number;
  unpaidInvoicesCount: number;
  aging: AgingBucket;
  invoices: Array<{
    id: string;
    invoiceNumber: string;
    customerName: string;
    customerEmail?: string | null;
    amount: number;
    amountPaid: number;
    amountDue: number;
    dueDate: string;
    daysOverdue: number;
    status: string;
  }>;
  currency: string;
}

export async function getAccountsReceivable(
  companyId: string
): Promise<AccountsReceivableResult> {
  const company = await prisma.company.findUnique({
    where: { id: companyId },
    select: { currency: true },
  });
  const currency = company?.currency || "KES";

  let invoices: any[] = [];
  try {
    invoices = await prisma.invoice.findMany({
      where: {
        companyId,
        status: { in: ["PENDING", "SENT", "VIEWED", "PARTIALLY_PAID", "OVERDUE"] },
        amountDue: { gt: 0 },
      },
      include: {
        consumer: {
          include: { user: { select: { name: true, email: true } } },
        },
        client: {
          include: { user: { select: { name: true, email: true } } },
        },
      },
      orderBy: { dueDate: "asc" },
    });
  } catch (err) {
    console.warn("getAccountsReceivable: invoice include fallback", err);
    invoices = await prisma.invoice.findMany({
      where: {
        companyId,
        status: { in: ["PENDING", "SENT", "VIEWED", "PARTIALLY_PAID", "OVERDUE"] },
        amountDue: { gt: 0 },
      },
      orderBy: { dueDate: "asc" },
    });
  }

  const now = new Date();
  const aging: AgingBucket = {
    current: 0,
    days1to30: 0,
    days31to60: 0,
    days61to90: 0,
    daysOver90: 0,
    total: 0,
  };

  let totalReceivables = 0;
  let totalOverdue = 0;

  const invoiceRows = invoices.map((inv) => {
    const due = inv.dueDate ? new Date(inv.dueDate) : now;
    const diffMs = now.getTime() - due.getTime();
    const daysOverdue = Math.max(0, Math.floor(diffMs / (1000 * 60 * 60 * 24)));
    const dueAmt = Number(inv.amountDue || (inv.amount - (inv.amountPaid || 0)));

    totalReceivables += dueAmt;

    if (daysOverdue === 0) {
      aging.current += dueAmt;
    } else {
      totalOverdue += dueAmt;
      if (daysOverdue <= 30) aging.days1to30 += dueAmt;
      else if (daysOverdue <= 60) aging.days31to60 += dueAmt;
      else if (daysOverdue <= 90) aging.days61to90 += dueAmt;
      else aging.daysOver90 += dueAmt;
    }

    aging.total += dueAmt;

    const custName =
      inv.customerName ||
      inv.consumer?.user?.name ||
      inv.client?.user?.name ||
      "Unknown Customer";

    const custEmail =
      inv.customerEmail ||
      inv.consumer?.user?.email ||
      inv.client?.user?.email ||
      null;

    return {
      id: inv.id,
      invoiceNumber: inv.invoiceNumber,
      customerName: custName,
      customerEmail: custEmail,
      amount: round2(Number(inv.amount || 0)),
      amountPaid: round2(Number(inv.amountPaid || 0)),
      amountDue: round2(dueAmt),
      dueDate: due.toISOString(),
      daysOverdue,
      status: inv.status,
    };
  });

  return {
    totalReceivables: round2(totalReceivables),
    totalOverdue: round2(totalOverdue),
    unpaidInvoicesCount: invoices.length,
    aging: {
      current: round2(aging.current),
      days1to30: round2(aging.days1to30),
      days31to60: round2(aging.days31to60),
      days61to90: round2(aging.days61to90),
      daysOver90: round2(aging.daysOver90),
      total: round2(aging.total),
    },
    invoices: invoiceRows,
    currency,
  };
}

/* -------------------------------------------------------------------------- */
/* 4. ACCOUNTS PAYABLE (SUPPLIER PAYABLES & AGING)                            */
/* -------------------------------------------------------------------------- */

export interface AccountsPayableResult {
  totalPayables: number;
  totalOverdue: number;
  unpaidBillsCount: number;
  aging: AgingBucket;
  bills: Array<{
    id: string;
    billNumber: string;
    supplierName: string;
    amount: number;
    amountPaid: number;
    amountDue: number;
    dueDate: string;
    daysOverdue: number;
    status: string;
  }>;
  currency: string;
}

export async function getAccountsPayable(
  companyId: string
): Promise<AccountsPayableResult> {
  const company = await prisma.company.findUnique({
    where: { id: companyId },
    select: { currency: true },
  });
  const currency = company?.currency || "KES";

  let bills: any[] = [];
  try {
    bills = await prisma.supplierBill.findMany({
      where: {
        companyId,
        status: { in: ["PENDING", "PARTIALLY_PAID", "OVERDUE"] },
        amountDue: { gt: 0 },
      },
      include: {
        supplier: { select: { name: true } },
      },
      orderBy: { dueDate: "asc" },
    });
  } catch (err) {
    console.warn("getAccountsPayable: supplierBill include fallback", err);
    bills = await prisma.supplierBill.findMany({
      where: {
        companyId,
        status: { in: ["PENDING", "PARTIALLY_PAID", "OVERDUE"] },
        amountDue: { gt: 0 },
      },
      orderBy: { dueDate: "asc" },
    });
  }

  const now = new Date();
  const aging: AgingBucket = {
    current: 0,
    days1to30: 0,
    days31to60: 0,
    days61to90: 0,
    daysOver90: 0,
    total: 0,
  };

  let totalPayables = 0;
  let totalOverdue = 0;

  const billRows = bills.map((b) => {
    const due = b.dueDate ? new Date(b.dueDate) : now;
    const diffMs = now.getTime() - due.getTime();
    const daysOverdue = Math.max(0, Math.floor(diffMs / (1000 * 60 * 60 * 24)));
    const dueAmt = Number(b.amountDue || (b.amount - (b.amountPaid || 0)));

    totalPayables += dueAmt;

    if (daysOverdue === 0) {
      aging.current += dueAmt;
    } else {
      totalOverdue += dueAmt;
      if (daysOverdue <= 30) aging.days1to30 += dueAmt;
      else if (daysOverdue <= 60) aging.days31to60 += dueAmt;
      else if (daysOverdue <= 90) aging.days61to90 += dueAmt;
      else aging.daysOver90 += dueAmt;
    }

    aging.total += dueAmt;

    return {
      id: b.id,
      billNumber: b.billNumber,
      supplierName: b.supplier?.name || "Unknown Vendor",
      amount: round2(Number(b.amount || 0)),
      amountPaid: round2(Number(b.amountPaid || 0)),
      amountDue: round2(dueAmt),
      dueDate: due.toISOString(),
      daysOverdue,
      status: b.status,
    };
  });

  return {
    totalPayables: round2(totalPayables),
    totalOverdue: round2(totalOverdue),
    unpaidBillsCount: bills.length,
    aging: {
      current: round2(aging.current),
      days1to30: round2(aging.days1to30),
      days31to60: round2(aging.days31to60),
      days61to90: round2(aging.days61to90),
      daysOver90: round2(aging.daysOver90),
      total: round2(aging.total),
    },
    bills: billRows,
    currency,
  };
}

/* -------------------------------------------------------------------------- */
/* 5. INVENTORY VALUATION & STOCK METRICS                                      */
/* -------------------------------------------------------------------------- */

export interface InventoryValuationResult {
  totalItemsInCatalog: number;
  totalUnitsInStock: number;
  totalCostValue: number;      // quantity * buyingPrice (Asset value)
  totalRetailValue: number;    // quantity * sellingPrice
  potentialProfit: number;     // retail - cost
  lowStockItemsCount: number;
  outOfStockItemsCount: number;
  currency: string;
}

export async function getInventoryValuation(
  companyId: string
): Promise<InventoryValuationResult> {
  const company = await prisma.company.findUnique({
    where: { id: companyId },
    select: { currency: true },
  });
  const currency = company?.currency || "KES";

  const listings = await prisma.marketplaceListings.findMany({
    where: { companyId },
    select: {
      quantity: true,
      buyingPrice: true,
      sellingPrice: true,
    },
  });

  let totalUnits = 0;
  let totalCostValue = 0;
  let totalRetailValue = 0;
  let lowStockCount = 0;
  let outOfStockCount = 0;

  for (const item of listings) {
    const qty = Math.max(0, item.quantity || 0);
    const cost = Number(item.buyingPrice || 0);
    const retail = Number(item.sellingPrice || 0);

    totalUnits += qty;
    totalCostValue += qty * cost;
    totalRetailValue += qty * retail;

    if (qty === 0) outOfStockCount++;
    else if (qty <= 5) lowStockCount++;
  }

  return {
    totalItemsInCatalog: listings.length,
    totalUnitsInStock: totalUnits,
    totalCostValue: round2(totalCostValue),
    totalRetailValue: round2(totalRetailValue),
    potentialProfit: round2(totalRetailValue - totalCostValue),
    lowStockItemsCount: lowStockCount,
    outOfStockItemsCount: outOfStockCount,
    currency,
  };
}

/* -------------------------------------------------------------------------- */
/* 6. TAX & VAT REPORT                                                        */
/* -------------------------------------------------------------------------- */

export interface TaxReportResult {
  period: {
    startDate: string | null;
    endDate: string | null;
  };
  taxCollectedOnSales: number;
  taxPaidOnExpenses: number;
  taxPaidOnProcurement: number;
  netTaxPayable: number;
  currency: string;
}

export async function getTaxReport(
  companyId: string,
  filter?: DateRangeFilter
): Promise<TaxReportResult> {
  const { gte, lte } = parseDateRange(filter);
  const dateClause = gte || lte ? { gte, lte } : undefined;

  const company = await prisma.company.findUnique({
    where: { id: companyId },
    select: { currency: true },
  });
  const currency = company?.currency || "KES";

  // Tax collected from customer orders
  const orders = await prisma.customerOrder.aggregate({
    where: {
      companyId,
      createdAt: dateClause,
      status: { notIn: ["CANCELLED", "FAILED"] },
    },
    _sum: { totalTax: true },
  });
  const taxCollectedOnSales = Number(orders._sum.totalTax || 0);

  // Tax paid on expenses
  const expenses = await prisma.expense.aggregate({
    where: {
      companyId,
      date: dateClause,
      status: { notIn: ["Rejected"] },
    },
    _sum: { taxAmount: true },
  });
  const taxPaidOnExpenses = Number(expenses._sum.taxAmount || 0);

  // Tax paid on purchase orders
  const pos = await prisma.purchaseOrder.aggregate({
    where: {
      companyId,
      issueDate: dateClause,
      status: { not: "CANCELLED" },
    },
    _sum: { taxAmount: true },
  });
  const taxPaidOnProcurement = Number(pos._sum.taxAmount || 0);

  const totalInputTax = taxPaidOnExpenses + taxPaidOnProcurement;
  const netTaxPayable = round2(taxCollectedOnSales - totalInputTax);

  return {
    period: {
      startDate: gte ? gte.toISOString() : null,
      endDate: lte ? lte.toISOString() : null,
    },
    taxCollectedOnSales: round2(taxCollectedOnSales),
    taxPaidOnExpenses: round2(taxPaidOnExpenses),
    taxPaidOnProcurement: round2(taxPaidOnProcurement),
    netTaxPayable,
    currency,
  };
}

/* -------------------------------------------------------------------------- */
/* 7. ATTENTION & ACTION CENTRE                                               */
/* -------------------------------------------------------------------------- */

export interface AttentionItem {
  id: string;
  type: "OVERDUE_INVOICE" | "SUPPLIER_DUE" | "LOW_STOCK" | "EXPENSE_APPROVAL" | "PO_APPROVAL";
  title: string;
  description: string;
  amount?: number;
  severity: "HIGH" | "MEDIUM" | "LOW";
  actionHref: string;
  date?: string;
}

export async function getAttentionItems(companyId: string): Promise<AttentionItem[]> {
  const items: AttentionItem[] = [];
  const now = new Date();

  // 1. Overdue Invoices
  const overdueInvoices = await prisma.invoice.findMany({
    where: {
      companyId,
      status: { in: ["PENDING", "SENT", "VIEWED", "PARTIALLY_PAID", "OVERDUE"] },
      dueDate: { lt: now },
      amountDue: { gt: 0 },
    },
    take: 5,
    orderBy: { dueDate: "asc" },
  });

  for (const inv of overdueInvoices) {
    const due = inv.dueDate ? new Date(inv.dueDate) : now;
    items.push({
      id: inv.id,
      type: "OVERDUE_INVOICE",
      title: `Invoice #${inv.invoiceNumber} Overdue`,
      description: `Customer owes ${inv.currency} ${Number(inv.amountDue || 0).toLocaleString()}. Due since ${due.toLocaleDateString()}`,
      amount: Number(inv.amountDue || 0),
      severity: "HIGH",
      actionHref: `/admin/{slug}/invoices`,
      date: due.toISOString(),
    });
  }

  // 2. Bills due soon or overdue
  const in7Days = new Date();
  in7Days.setDate(in7Days.getDate() + 7);

  let dueBills: any[] = [];
  try {
    dueBills = await prisma.supplierBill.findMany({
      where: {
        companyId,
        status: { in: ["PENDING", "PARTIALLY_PAID", "OVERDUE"] },
        dueDate: { lte: in7Days },
        amountDue: { gt: 0 },
      },
      include: { supplier: { select: { name: true } } },
      take: 5,
      orderBy: { dueDate: "asc" },
    });
  } catch (err) {
    console.warn("getAttentionItems: supplierBill include fallback", err);
  }

  for (const b of dueBills) {
    const due = b.dueDate ? new Date(b.dueDate) : now;
    const isOverdue = due < now;
    items.push({
      id: b.id,
      type: "SUPPLIER_DUE",
      title: `Bill #${b.billNumber} ${isOverdue ? "Overdue" : "Due Soon"}`,
      description: `Owed to ${b.supplier?.name || "Supplier"}: ${Number(b.amountDue || 0).toLocaleString()}. Due on ${due.toLocaleDateString()}`,
      amount: Number(b.amountDue || 0),
      severity: isOverdue ? "HIGH" : "MEDIUM",
      actionHref: `/admin/{slug}/finance?tab=payables`,
      date: due.toISOString(),
    });
  }

  // 3. Low stock
  const lowStock = await prisma.marketplaceListings.findMany({
    where: {
      companyId,
      quantity: { lte: 5 },
    },
    take: 5,
    select: { id: true, name: true, quantity: true },
  });

  for (const ls of lowStock) {
    items.push({
      id: ls.id,
      type: "LOW_STOCK",
      title: `Low Stock: ${ls.name}`,
      description: `Only ${ls.quantity} units remaining in inventory.`,
      severity: ls.quantity === 0 ? "HIGH" : "MEDIUM",
      actionHref: `/admin/{slug}/inventory`,
    });
  }

  // 4. Pending Expense Approvals
  const pendingExpenses = await prisma.expense.findMany({
    where: {
      companyId,
      status: "Pending Approval",
    },
    take: 5,
    orderBy: { date: "desc" },
  });

  for (const exp of pendingExpenses) {
    items.push({
      id: exp.id,
      type: "EXPENSE_APPROVAL",
      title: `Expense Approval: ${exp.category}`,
      description: `${exp.vendor || "Vendor"} - ${exp.description || exp.category}. Amount: ${Number(exp.amount || 0).toLocaleString()}`,
      amount: Number(exp.amount || 0),
      severity: "LOW",
      actionHref: `/admin/{slug}/finance?tab=expenses`,
      date: exp.date ? new Date(exp.date).toISOString() : now.toISOString(),
    });
  }

  return items;
}
