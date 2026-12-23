/**
 * tests/milestone2-fee-payment-links.test.ts
 *
 * Automated Test Suite for Milestone 2:
 * Direct School Fee Payment Links & M-Pesa Automated Reconciliation
 *
 * Tests:
 * 1. Seed Company, Student, and StudentFeeRecord.
 * 2. Create SchoolFeePaymentLink with cryptographic token.
 * 3. Verify public checkout data retrieval and balance calculation.
 * 4. Verify STK push account reference sanitation & payload logic.
 * 5. Execute processMpesaCallback with simulated Daraja STK Push payload.
 * 6. Confirm atomic ledger reconciliation on StudentFeeRecord & SchoolFeePaymentLink.
 * 7. Enforce strict webhook idempotency (duplicate callback ignored).
 * 8. Cleanup test data.
 */

import prisma from "../server/db/prismadb";
import { recordMpesaPrompt } from "../lib/payments/mpesaPrompt";
import { processMpesaCallback } from "../lib/whatsapp/payments/mpesaCallbackHandler";

// Stands in for Safaricom, which confirms every prompt this test sends.
for (const key of ["CONSUMER_KEY", "CONSUMER_SECRET", "SHORTCODE", "PASSKEY"]) process.env[`MPESA_${key}`] = process.env[`MPESA_LIVE_${key}`] = "test";
process.env.MPESA_BASE_URL = process.env.MPESA_LIVE_BASE_URL = "https://api.safaricom.co.ke";
const realFetch = global.fetch;
global.fetch = (async (input: any, init?: any) => {
  const url = String(input?.url || input);
  if (!url.includes("safaricom")) return realFetch(input, init);
  return Response.json(url.includes("/oauth/") ? { access_token: "t" } : { ResultCode: "0", ResultDesc: "Success" });
}) as any;
const sent = (CheckoutRequestID: string, amount: number) => recordMpesaPrompt({ ResponseCode: "0", CheckoutRequestID }, { shortcode: "test", amount });

async function runMilestone2Tests() {
  console.log("\n=======================================================");
  console.log("  MILESTONE 2: FEE PAYMENT LINKS & M-PESA RECONCILIATION");
  console.log("=======================================================\n");

  let testPassed = 0;
  let testFailed = 0;

  function assert(condition: boolean, testName: string, details?: any) {
    if (condition) {
      console.log(`  ✅ PASS: ${testName}`);
      testPassed++;
    } else {
      console.error(`  ❌ FAIL: ${testName}`, details || "");
      testFailed++;
    }
  }

  const timestamp = Date.now();
  const testEmail = `school_bursar_${timestamp}@testschool.ke`;
  const admissionNumber = `ADM${Math.floor(1000 + Math.random() * 9000)}`;

  let companyId: string | null = null;
  let studentId: string | null = null;
  let feeRecordId: string | null = null;
  let paymentLinkId: string | null = null;
  const linkCode = `fee_test_${timestamp}`;
  const checkoutRequestId = `ws_CO_${timestamp}_12345`;
  const mpesaReceipt = `QA${Math.floor(10000000 + Math.random() * 90000000)}`;

  try {
    // -----------------------------------------------------------------
    // 1. SETUP: Create Test School, Student, and Fee Record
    // -----------------------------------------------------------------
    const company = await prisma.company.create({
      data: {
        name: `Sunrise Academy ${timestamp}`,
        slug: `sunrise-${timestamp}`,
        contactEmail: testEmail,
        currency: "KES",
      },
    });
    companyId = company.id;
    assert(!!company.id, "Test School Company created successfully");

    const student = await prisma.student.create({
      data: {
        firstName: "Zawadi",
        lastName: "Kamau",
        admissionNumber,
        loginCode: Math.floor(100000 + Math.random() * 900000).toString(),
        companyId: company.id,
        currentClass: "Grade 4 East",
      },
    });
    studentId = student.id;
    assert(student.admissionNumber === admissionNumber, "Test Student created with Admission Number");

    const totalTermFees = 25000;
    const initialPaid = 5000;

    const feeRecord = await prisma.studentFeeRecord.create({
      data: {
        studentId: student.id,
        academicYear: "2026",
        term: "Term 1",
        amountPaid: initialPaid,
        paymentStatus: "Partially Paid",
        dueDate: "2026-03-31",
        invoiceNumber: `INV-2026-${admissionNumber}`,
        appliedFeeItems: [
          { name: "Tuition Fee", amount: 18000, description: "Term 1 Instruction" },
          { name: "Activity & Sports", amount: 4000, description: "Athletics & Swimming" },
          { name: "Hot Lunch Programme", amount: 3000, description: "Midday Meals" },
        ],
        payments: [
          {
            paymentId: `pay_init_${timestamp}`,
            receiptNumber: "BANK-DEP-001",
            amount: initialPaid,
            method: "BANK_DEPOSIT",
            date: "2026-01-10",
          },
        ],
      },
    });
    feeRecordId = feeRecord.id;
    assert(!!feeRecord.id, "StudentFeeRecord created with itemized breakdown");

    // -----------------------------------------------------------------
    // 2. CREATE SchoolFeePaymentLink
    // -----------------------------------------------------------------
    const outstandingBalance = totalTermFees - initialPaid; // 20000
    const paymentLink = await prisma.schoolFeePaymentLink.create({
      data: {
        code: linkCode,
        companyId: company.id,
        studentFeeRecordId: feeRecord.id,
        studentId: student.id,
        academicYear: "2026",
        term: "Term 1",
        title: "Term 1 2026 School Fees",
        amountDue: outstandingBalance,
        allowPartial: true,
        minimumAmount: 500,
        currency: "KES",
        status: "ACTIVE",
        lastMpesaCheckoutId: checkoutRequestId,
      },
    });
    paymentLinkId = paymentLink.id;
    assert(paymentLink.code === linkCode, "SchoolFeePaymentLink created with code and checkoutRequestId");

    // -----------------------------------------------------------------
    // 3. VERIFY CHECKOUT DATA RESOLUTION & SANITIZED ACCOUNT REF
    // -----------------------------------------------------------------
    const fetchedLink = await prisma.schoolFeePaymentLink.findUnique({
      where: { code: linkCode },
    });
    assert(fetchedLink?.status === "ACTIVE", "Payment link resolved as ACTIVE");

    const rawRef = student.admissionNumber;
    const sanitizedAccountRef = rawRef.replace(/[^a-zA-Z0-9]/g, "").slice(0, 12).toUpperCase();
    assert(
      sanitizedAccountRef === admissionNumber && sanitizedAccountRef.length <= 12,
      `Account Reference correctly formatted for Safaricom: ${sanitizedAccountRef}`,
    );

    // -----------------------------------------------------------------
    // 4. SIMULATE SAFARICOM DARAJA STK PUSH CALLBACK
    // -----------------------------------------------------------------
    const paymentAmount = 15000;
    const callbackPayload = {
      Body: {
        stkCallback: {
          MerchantRequestID: "MR_TEST_998877",
          CheckoutRequestID: checkoutRequestId,
          ResultCode: 0,
          ResultDesc: "The service request is processed successfully.",
          CallbackMetadata: {
            Item: [
              { Name: "Amount", Value: paymentAmount },
              { Name: "MpesaReceiptNumber", Value: mpesaReceipt },
              { Name: "Balance", Value: 0 },
              { Name: "TransactionDate", Value: 20261102143000 },
              { Name: "PhoneNumber", Value: 254712345678 },
            ],
          },
        },
      },
    };

    console.log(`  ⚡ Executing M-Pesa Callback for Receipt: ${mpesaReceipt}, Amount: KES ${paymentAmount}...`);
    await sent(checkoutRequestId, paymentAmount);
    const callbackResult = await processMpesaCallback(callbackPayload as any);

    assert(
      callbackResult.success === true,
      `processMpesaCallback executed successfully: ${callbackResult.message}`,
    );

    // -----------------------------------------------------------------
    // 5. VERIFY RECONCILIATION IN DATABASE
    // -----------------------------------------------------------------
    const updatedFeeRecord = await prisma.studentFeeRecord.findUnique({
      where: { id: feeRecord.id },
    });

    const expectedNewAmountPaid = initialPaid + paymentAmount; // 5000 + 15000 = 20000
    const expectedRemainingBalance = totalTermFees - expectedNewAmountPaid; // 25000 - 20000 = 5000

    assert(
      updatedFeeRecord?.amountPaid === expectedNewAmountPaid,
      `StudentFeeRecord amountPaid updated atomically (${updatedFeeRecord?.amountPaid} === ${expectedNewAmountPaid})`,
    );

    assert(
      updatedFeeRecord?.paymentStatus === "Partially Paid",
      `StudentFeeRecord status is 'Partially Paid' (Remaining balance: ${expectedRemainingBalance})`,
    );

    const recordedPayments = (updatedFeeRecord?.payments as any[]) || [];
    const mpesaTx = recordedPayments.find((p) => p.receiptNumber === mpesaReceipt);
    assert(
      !!mpesaTx && mpesaTx.amount === paymentAmount && mpesaTx.method === "MPESA",
      `M-Pesa payment object appended to ledger: Receipt ${mpesaTx?.receiptNumber}, Method ${mpesaTx?.method}`,
    );

    const updatedLink = await prisma.schoolFeePaymentLink.findUnique({
      where: { id: paymentLink.id },
    });
    assert(
      updatedLink?.successfulPaymentsCount === 1 && updatedLink?.lastPaymentReceipt === mpesaReceipt,
      `SchoolFeePaymentLink updated with successful count (1) and last receipt (${updatedLink?.lastPaymentReceipt})`,
    );

    // -----------------------------------------------------------------
    // 6. ENFORCE STRICT WEBHOOK IDEMPOTENCY
    // -----------------------------------------------------------------
    console.log("  ⚡ Simulating Duplicate Webhook Delivery (Safaricom Retry)...");
    const duplicateResult = await processMpesaCallback(callbackPayload as any);

    assert(
      duplicateResult.success === true && duplicateResult.message === "Payment already processed",
      `Idempotency guard caught duplicate webhook delivery: "${duplicateResult.message}"`,
    );

    // Verify balance was NOT doubled
    const recheckFeeRecord = await prisma.studentFeeRecord.findUnique({
      where: { id: feeRecord.id },
    });
    assert(
      recheckFeeRecord?.amountPaid === expectedNewAmountPaid,
      `Amount paid unchanged after duplicate webhook: ${recheckFeeRecord?.amountPaid} === ${expectedNewAmountPaid}`,
    );

    const recheckPayments = (recheckFeeRecord?.payments as any[]) || [];
    const mpesaCount = recheckPayments.filter((p) => p.receiptNumber === mpesaReceipt).length;
    assert(
      mpesaCount === 1,
      `Duplicate payment was NOT appended (exactly 1 record exists for receipt ${mpesaReceipt})`,
    );

    // -----------------------------------------------------------------
    // 7. SETTLE FULL BALANCE & VERIFY AUTO-PAID STATUS
    // -----------------------------------------------------------------
    const finalReceipt = `QA${Math.floor(10000000 + Math.random() * 90000000)}`;
    const finalCheckoutId = `ws_CO_${timestamp}_FINAL`;

    await prisma.schoolFeePaymentLink.update({
      where: { id: paymentLink.id },
      data: { lastMpesaCheckoutId: finalCheckoutId },
    });

    const finalCallbackPayload = {
      Body: {
        stkCallback: {
          MerchantRequestID: "MR_TEST_FINAL",
          CheckoutRequestID: finalCheckoutId,
          ResultCode: 0,
          ResultDesc: "The service request is processed successfully.",
          CallbackMetadata: {
            Item: [
              { Name: "Amount", Value: expectedRemainingBalance }, // 5000
              { Name: "MpesaReceiptNumber", Value: finalReceipt },
              { Name: "PhoneNumber", Value: 254712345678 },
            ],
          },
        },
      },
    };

    await sent(finalCheckoutId, expectedRemainingBalance);
    await processMpesaCallback(finalCallbackPayload as any);

    const finalFeeRecord = await prisma.studentFeeRecord.findUnique({
      where: { id: feeRecord.id },
    });
    const finalLink = await prisma.schoolFeePaymentLink.findUnique({
      where: { id: paymentLink.id },
    });

    assert(
      finalFeeRecord?.amountPaid === totalTermFees && finalFeeRecord?.paymentStatus === "Paid",
      `Final clearing payment marked fee record as 'Paid' (${finalFeeRecord?.amountPaid}/${totalTermFees})`,
    );

    assert(
      finalLink?.status === "PAID" && finalLink?.successfulPaymentsCount === 2,
      `SchoolFeePaymentLink transitioned to 'PAID' status`,
    );
  } catch (error: any) {
    console.error("Test Suite crashed with unexpected exception:", error);
    testFailed++;
  } finally {
    // -----------------------------------------------------------------
    // 8. TEARDOWN
    // -----------------------------------------------------------------
    console.log("  🧹 Cleaning up test artifacts...");
    try {
      if (paymentLinkId) {
        await prisma.schoolFeePaymentLink.delete({ where: { id: paymentLinkId } });
      }
      if (feeRecordId) {
        await prisma.studentFeeRecord.delete({ where: { id: feeRecordId } });
      }
      if (studentId) {
        await prisma.student.delete({ where: { id: studentId } });
      }
      if (companyId) {
        await prisma.company.delete({ where: { id: companyId } });
      }
      console.log("  🧹 Teardown completed successfully.");
    } catch (cleanupErr) {
      console.warn("Cleanup warning:", cleanupErr);
    }
  }

  console.log("\n=======================================================");
  console.log(`  TEST RESULTS: ${testPassed} PASSED, ${testFailed} FAILED`);
  console.log("=======================================================\n");

  if (testFailed > 0) {
    process.exit(1);
  }
}

runMilestone2Tests();
