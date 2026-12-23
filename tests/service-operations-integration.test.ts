/**
 * tests/service-operations-integration.test.ts
 *
 * Live MongoDB Integration Test Suite for Service Operations:
 * 1. Atomic slot locking & ServiceBooking creation ($transaction)
 * 2. ServiceJobCard -> ServiceJobCardLineItem + executeStockMutation (part deduction & restock)
 * 3. Quotation -> CONVERT_TO_INVOICE ($transaction)
 * 4. PosMpesaTransaction DB persistence & status transition
 *
 * Cleans up all temporary records in finally{}.
 */

import assert from "node:assert/strict";
import path from "node:path";
import Module from "node:module";

const origResolveFilename = (Module as any)._resolveFilename;
(Module as any)._resolveFilename = function (
  request: string,
  parent: any,
  isMain: boolean,
  options: any
) {
  if (request.startsWith("@/")) {
    const mapped = path.join(process.cwd(), request.slice(2));
    return origResolveFilename.call(this, mapped, parent, isMain, options);
  }
  return origResolveFilename.call(this, request, parent, isMain, options);
};

async function runIntegrationTests() {
  const { default: prisma } = await import("../server/db/prismadb");
  const { createAuthoritativeServiceBooking, SlotConflictError } = await import(
    "../lib/services/serviceLifecycle"
  );
  const { executeStockMutation } = await import("../lib/inventory/inventory-service");

  const suffix = Date.now().toString(36);
  let companyId = "";
  let productId = "";
  let bookingId = "";
  let jobCardId = "";
  let quotationId = "";
  let invoiceId = "";
  let posMpesaId = "";

  try {
    // 1. Seed temporary test Company & Product + InventoryItem
    const company = await prisma.company.create({
      data: {
        name: `Integration Test Hub ${suffix}`,
        slug: `int-test-hub-${suffix}`,
        contactEmail: `int-${suffix}@test.local`,
        contactPhone: "+254700112233",
        domain: `int-${suffix}.test.local`,
      } as any,
    });
    companyId = company.id;

    const product = await prisma.product.create({
      data: {
        company: { connect: { id: companyId } },
        name: `Brake Pad Set ${suffix}`,
        quantity: 10,
        costPrice: 1200,
        sellingPrice: 2500,
        finalPrice: 2500,
        isAvailable: true,
      } as any,
    });
    productId = product.id;

    await prisma.inventoryItem.create({
      data: {
        companyId,
        productId,
        quantity: 10,
      } as any,
    });

    // 2. Test live $transaction slot locking & booking creation
    const b1 = await createAuthoritativeServiceBooking({
      companyId,
      customerName: "Integration Tester",
      customerPhone: "+254711223344",
      bookingDate: new Date(Date.now() + 14 * 86_400_000).toISOString().slice(0, 10),
      startTime: "10:00",
      durationMinutes: 60,
      vertical: "AUTOMOTIVE_REPAIR",
      channel: "GHUBA",
    });
    bookingId = b1.booking.id;
    assert.equal(b1.booking.channel, "GHUBA");

    let conflictCaught = false;
    try {
      await createAuthoritativeServiceBooking({
        companyId,
        customerName: "Second Customer",
        customerPhone: "+254722334455",
        bookingDate: new Date(Date.now() + 14 * 86_400_000).toISOString().slice(0, 10),
        startTime: "10:00",
        durationMinutes: 60,
        vertical: "AUTOMOTIVE_REPAIR",
        channel: "WEBSITE",
      });
    } catch (err: any) {
      if (err instanceof SlotConflictError) conflictCaught = true;
    }
    assert.equal(conflictCaught, true, "Live DB must reject overlapping booking slot");
    console.log("PASS: 1. Live $transaction slot lock & GHUBA channel preservation");

    // 3. Test ServiceJobCard + ServiceJobCardLineItem + executeStockMutation deduction & restock
    const jc = await prisma.serviceJobCard.create({
      data: {
        companyId,
        bookingId,
        jobNumber: `AUTO-INT-${suffix}`,
        vertical: "AUTOMOTIVE_REPAIR",
        stage: "DIAGNOSING",
        customerName: "Integration Tester",
        customerPhone: "+254711223344",
      },
    });
    jobCardId = jc.id;

    await executeStockMutation({
      companyId,
      productId,
      movementType: "SALE",
      quantityDelta: -2,
      referenceId: jc.id,
      referenceType: "SERVICE_JOB_CARD",
      reason: "Integration test part deduction",
    });
    const afterDeduct = await prisma.product.findUnique({ where: { id: productId } });
    assert.equal(afterDeduct?.quantity, 8, "Stock must decrement from 10 to 8");

    const li = await prisma.serviceJobCardLineItem.create({
      data: {
        jobCardId,
        itemType: "PART",
        productId,
        description: "Brake Pad Set",
        quantity: 2,
        unitCost: 2500,
        totalCost: 5000,
      },
    });
    assert.equal(li.totalCost, 5000);

    await executeStockMutation({
      companyId,
      productId,
      movementType: "RESTOCK",
      quantityDelta: 2,
      referenceId: jc.id,
      referenceType: "SERVICE_JOB_CARD_REVERSAL",
      reason: "Integration test part restock",
    });
    const afterRestock = await prisma.product.findUnique({ where: { id: productId } });
    assert.equal(afterRestock?.quantity, 10, "Stock must restore from 8 to 10");
    console.log("PASS: 2. Live executeStockMutation part deduction & restock");

    // 4. Test Quotation -> Invoice atomic $transaction conversion
    const quotation = await prisma.quotation.create({
      data: {
        quotationNumber: `QUO-INT-${suffix}`,
        companyId,
        jobCardId,
        bookingId,
        customerName: "Integration Tester",
        customerPhone: "+254711223344",
        subtotal: 5000,
        taxAmount: 0,
        discountAmount: 0,
        totalAmount: 5000,
        status: "ACCEPTED",
        expiryDate: new Date(Date.now() + 7 * 86400000),
      } as any,
    });
    quotationId = quotation.id;

    const invTx = await prisma.$transaction(async (tx) => {
      const inv = await tx.invoice.create({
        data: {
          invoiceNumber: `INV-INT-${suffix}`,
          companyId,
          quotationId: quotation.id,
          customerName: quotation.customerName,
          customerPhone: quotation.customerPhone,
          subtotal: 5000,
          taxAmount: 0,
          discountAmount: 0,
          amount: 5000,
          amountPaid: 0,
          amountDue: 5000,
          currency: "KES",
          issueDate: new Date(),
          dueDate: new Date(Date.now() + 86400000),
          status: "PENDING",
        },
      });
      await tx.quotation.update({
        where: { id: quotation.id },
        data: { status: "CONVERTED", convertedInvoiceId: inv.id },
      });
      return inv;
    });
    invoiceId = invTx.id;
    const convQuo = await prisma.quotation.findUnique({ where: { id: quotationId } });
    assert.equal(convQuo?.status, "CONVERTED");
    assert.equal(convQuo?.convertedInvoiceId, invoiceId);
    console.log("PASS: 3. Live Quotation -> Invoice $transaction conversion");

    // 5. Test PosMpesaTransaction persistence & status transition
    const checkoutId = `ws_CO_INT_${suffix}`;
    const stk = await prisma.posMpesaTransaction.create({
      data: {
        checkoutRequestId: checkoutId,
        companyId,
        phone: "254711223344",
        amount: 5000,
        accountReference: `AUTO-INT-${suffix}`,
        status: "PENDING",
        isSimulated: true,
      },
    });
    posMpesaId = stk.id;
    const updatedStk = await prisma.posMpesaTransaction.update({
      where: { checkoutRequestId: checkoutId },
      data: { status: "COMPLETED", mpesaReceiptNumber: `QINT${suffix}` },
    });
    assert.equal(updatedStk.status, "COMPLETED");
    console.log("PASS: 4. Live PosMpesaTransaction persistence & status transition");

    console.log("\nALL 4 LIVE MONGODB INTEGRATION TESTS PASSED.");
  } finally {
    // Cleanup temporary test records
    if (posMpesaId) await prisma.posMpesaTransaction.deleteMany({ where: { id: posMpesaId } }).catch(() => { });
    if (invoiceId) await prisma.invoice.deleteMany({ where: { id: invoiceId } }).catch(() => { });
    if (quotationId) await prisma.quotation.deleteMany({ where: { id: quotationId } }).catch(() => { });
    if (jobCardId) {
      await prisma.serviceJobCardLineItem.deleteMany({ where: { jobCardId } }).catch(() => { });
      await prisma.serviceJobCard.deleteMany({ where: { id: jobCardId } }).catch(() => { });
    }
    if (bookingId) await prisma.serviceBooking.deleteMany({ where: { id: bookingId } }).catch(() => { });
    if (companyId) {
      await prisma.notification.deleteMany({ where: { companyId } }).catch(() => { });
      await prisma.inventoryLog.deleteMany({ where: { inventoryItem: { companyId } } }).catch(() => { });
      await prisma.inventoryItem.deleteMany({ where: { companyId } }).catch(() => { });
    }
    if (productId) {
      await prisma.product.deleteMany({ where: { id: productId } }).catch(() => { });
    }
    if (companyId) await prisma.company.deleteMany({ where: { id: companyId } }).catch(() => { });
    await prisma.$disconnect();
  }
}

runIntegrationTests()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error("INTEGRATION TEST FAILED:", err);
    process.exit(1);
  });
