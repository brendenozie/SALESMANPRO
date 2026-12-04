import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import prisma from "../server/db/prismadb";
import {
  computeServiceProviderFinancials,
  detectSchedulingConflicts,
  getPeriodStartUTC,
  getServiceProviderDashboardData,
  getUtcDayBounds,
  type DashboardBookingItem,
} from "../lib/services/serviceProviderDashboard";

async function run() {
  console.log("=== Service Provider Dashboard Audit & Verification Tests ===");

  // 1. Financial Calculation Accuracy (Never count unpaid bookings as recognized revenue)
  {
    const fin = computeServiceProviderFinancials(
      [
        { totalAmount: 5000, depositAmount: 0, depositPaid: false, paymentStatus: "PAID", status: "COMPLETED" },
        { totalAmount: 3000, depositAmount: 1000, depositPaid: true, paymentStatus: "PENDING", status: "CONFIRMED" },
        { totalAmount: 4000, depositAmount: 0, depositPaid: false, paymentStatus: "PENDING", status: "CONFIRMED" },
        { totalAmount: 2500, depositAmount: 0, depositPaid: false, paymentStatus: "PENDING", status: "CANCELLED" },
        { totalAmount: 1500, depositAmount: 0, depositPaid: false, paymentStatus: "REFUNDED", status: "CANCELLED" },
      ],
      [
        { finalAmount: 2000, stage: "IN_PROGRESS" },
        { finalAmount: 900, stage: "CANCELLED" },
      ],
    );

    assert.equal(fin.recognizedRevenue, 6000, "Only PAID (5000) + depositPaid (1000) should be recognized");
    assert.equal(fin.invoicedTotal, 14000, "Invoiced = 5000 + 3000 + 4000 + standalone job 2000");
    assert.equal(fin.outstandingBalance, 8000, "Outstanding = 14000 - 6000");
    assert.equal(fin.depositsCollected, 1000);
    assert.equal(fin.refundedAmount, 1500);
    assert.equal(fin.pendingTransactionsCount, 2);
    console.log("  ✓ Financial calculations strictly separate recognized revenue from unpaid bookings");
  }

  // 2. Scheduling Conflict Detection
  {
    const base: Omit<DashboardBookingItem, "id" | "startTime" | "endTime" | "assignedStaffId"> = {
      bookingReference: null,
      title: "Service",
      clientName: "Client",
      clientPhone: "0700000000",
      bookingDate: "2026-12-04T00:00:00.000Z",
      durationMinutes: 60,
      status: "CONFIRMED",
      paymentStatus: "PENDING",
      totalAmount: 1000,
      assignedStaffName: "Alice",
      marketplaceListingId: null,
      jobCardId: null,
      jobNumber: null,
      jobStage: null,
    };

    const conflicts = detectSchedulingConflicts([
      { ...base, id: "1", assignedStaffId: "staff-1", startTime: "09:00", endTime: "10:00", title: "Cut A" },
      { ...base, id: "2", assignedStaffId: "staff-1", startTime: "09:30", endTime: "10:30", title: "Cut B" },
      { ...base, id: "3", assignedStaffId: "staff-1", startTime: "11:00", endTime: "12:00", title: "Cut C" },
      { ...base, id: "4", assignedStaffId: "staff-2", startTime: "09:00", endTime: "10:00", title: "Cut D" },
      { ...base, id: "5", assignedStaffId: "staff-1", startTime: "09:15", endTime: "09:45", status: "CANCELLED", title: "Cut E" },
    ]);

    assert.equal(conflicts.length, 1, "Only active overlapping bookings for same staff should conflict");
    assert.equal(conflicts[0].bookingA.id, "1");
    assert.equal(conflicts[0].bookingB.id, "2");
    console.log("  ✓ Staff scheduling conflict detection works accurately");
  }

  // 3. UTC Day & Period Bounds
  {
    const ref = new Date("2026-12-04T15:30:00.000Z");
    const day = getUtcDayBounds(ref);
    assert.equal(day.isoDate, "2026-12-04");
    assert.equal(day.start.toISOString(), "2026-12-04T00:00:00.000Z");
    assert.equal(day.end.toISOString(), "2026-12-04T23:59:59.999Z");

    const monthStart = getPeriodStartUTC("month", ref);
    assert.equal(monthStart.toISOString(), "2026-12-01T00:00:00.000Z");

    const sevenDaysStart = getPeriodStartUTC("7d", ref);
    assert.equal(sevenDaysStart.toISOString(), "2026-11-28T00:00:00.000Z");
    console.log("  ✓ UTC day and reporting period bounds are deterministic");
  }

  // 4. Aggregation with Mocked Prisma (Tenant Scope, Staff vs Clients, Hours, Empty States)
  {
    const db = prisma as any;
    const origCompany = db.company.findUnique;
    const origListings = db.marketplaceListings.findMany;
    const origBooking = db.serviceBooking.findMany;
    const origJobCard = db.serviceJobCard.findMany;
    const origStaff = db.staffProfile.findMany;
    const origSchedule = db.staffSchedule.findMany;
    const origConsumer = db.consumer.count;
    const origTestimonialCount = db.testimonial.count;
    const origTestimonialMany = db.testimonial.findMany;
    const origTestimonialAgg = db.testimonial.aggregate;
    const origTask = db.task.count;

    const capturedCompanyIds: string[] = [];
    const todayIso = new Date().toISOString().slice(0, 10);
    const todayUtc = new Date(`${todayIso}T00:00:00.000Z`);

    try {
      db.company.findUnique = async ({ where }: any) => {
        capturedCompanyIds.push(where.id);
        return { currency: "KES" };
      };
      db.marketplaceListings.findMany = async ({ where }: any) => {
        capturedCompanyIds.push(where.companyId);
        return [
          { id: "svc-1", name: "Full Car Detailing", finalPrice: 3500, sellingPrice: 3500 },
          { id: "svc-2", name: "Engine Wash", finalPrice: 1200, sellingPrice: 1200 },
        ];
      };
      db.serviceBooking.findMany = async ({ where }: any) => {
        capturedCompanyIds.push(where.companyId);
        return [
          {
            id: "bk-1",
            bookingReference: "BK-001",
            customerName: "Jane Doe",
            customerPhone: "0712345678",
            bookingDate: todayUtc,
            startTime: "10:00",
            endTime: "11:30",
            durationMinutes: 90,
            status: "COMPLETED",
            paymentStatus: "PAID",
            totalAmount: 3500,
            depositAmount: 0,
            depositPaid: false,
            assignedStaffId: "st-1",
            assignedStaff: { id: "st-1", jobTitle: "Senior Tech", user: { name: "Alex Tech" } },
            marketplaceListingId: "svc-1",
            marketplaceListing: { id: "svc-1", name: "Full Car Detailing" },
            jobCards: [],
          },
          {
            id: "bk-2",
            bookingReference: "BK-002",
            customerName: "John Smith",
            customerPhone: "0722000000",
            bookingDate: todayUtc,
            startTime: "14:00",
            endTime: "14:45",
            durationMinutes: 45,
            status: "PENDING_APPROVAL",
            paymentStatus: "PENDING",
            totalAmount: 1200,
            depositAmount: 0,
            depositPaid: false,
            assignedStaffId: null,
            assignedStaff: null,
            marketplaceListingId: "svc-2",
            marketplaceListing: { id: "svc-2", name: "Engine Wash" },
            jobCards: [],
          },
        ];
      };
      db.serviceJobCard.findMany = async ({ where }: any) => {
        capturedCompanyIds.push(where.companyId);
        return [
          {
            id: "jc-1",
            jobNumber: "AUTO-1001",
            vertical: "AUTOMOTIVE_REPAIR",
            stage: "IN_REPAIR",
            customerName: "Jane Doe",
            customerPhone: "0712345678",
            assignedStaffId: "st-1",
            assignedStaff: { id: "st-1", jobTitle: "Senior Tech", user: { name: "Alex Tech" } },
            estimatedReadyDate: null,
            finalAmount: 3500,
            bookingId: "bk-1",
            createdAt: todayUtc,
          },
        ];
      };
      db.staffProfile.findMany = async ({ where }: any) => {
        capturedCompanyIds.push(where.companyId);
        return [{ id: "st-1", jobTitle: "Senior Tech", user: { name: "Alex Tech" } }];
      };
      db.staffSchedule.findMany = async ({ where }: any) => {
        capturedCompanyIds.push(where.companyId);
        return [{ staffId: "st-1" }];
      };
      db.consumer.count = async ({ where }: any) => {
        capturedCompanyIds.push(where.companyId);
        return 14;
      };
      db.testimonial.count = async ({ where }: any) => {
        capturedCompanyIds.push(where.companyId);
        return 3;
      };
      db.testimonial.findMany = async ({ where }: any) => {
        capturedCompanyIds.push(where.companyId);
        return [{ id: "fb-1", quote: "Fast and thorough!", authorName: "Jane Doe", rating: 5 }];
      };
      db.testimonial.aggregate = async ({ where }: any) => {
        capturedCompanyIds.push(where.companyId);
        return { _avg: { rating: 4.7 } };
      };
      db.task.count = async ({ where }: any) => {
        capturedCompanyIds.push(where.companyId);
        return 2;
      };

      const data = await getServiceProviderDashboardData("company-abc", { period: "30d" });

      assert.ok(capturedCompanyIds.every((id) => id === "company-abc"), "All queries must scope to company-abc");
      assert.equal(data.stats.activeStaff, 1, "activeStaff must be 1");
      assert.equal(data.stats.activeClients, 14, "activeClients must be 14 (not conflated with staff)");
      assert.equal(data.stats.hoursWorked, 1.5, "hoursWorked must sum actual 90m = 1.5h");
      assert.equal(data.stats.pendingApprovals, 1);
      assert.equal(data.stats.todayBookings, 2);
      assert.equal(data.stats.averageRating, 4.7);
      assert.equal(data.financials.recognizedRevenue, 3500);
      assert.equal(data.financials.outstandingBalance, 1200);
      assert.equal(data.servicePerformance.topServices[0].name, "Full Car Detailing");
      assert.equal(data.staffOverview.staffMembers[0].isScheduledToday, true);
      console.log("  ✓ Live aggregation enforces tenant scope, accurate hours, staff/client separation");
    } finally {
      db.company.findUnique = origCompany;
      db.marketplaceListings.findMany = origListings;
      db.serviceBooking.findMany = origBooking;
      db.serviceJobCard.findMany = origJobCard;
      db.staffProfile.findMany = origStaff;
      db.staffSchedule.findMany = origSchedule;
      db.consumer.count = origConsumer;
      db.testimonial.count = origTestimonialCount;
      db.testimonial.findMany = origTestimonialMany;
      db.testimonial.aggregate = origTestimonialAgg;
      db.task.count = origTask;
    }
  }

  // 5. Theme Inheritance & Security Static Contract Verification
  {
    const dashboardSrc = fs.readFileSync(
      path.resolve("components/admin/ServiceProviderDashboard.tsx"),
      "utf8",
    );
    assert.ok(!dashboardSrc.includes("toggleTheme"), "Dashboard must NOT have an independent theme toggle");
    assert.ok(!dashboardSrc.includes("SunIcon"), "Dashboard must NOT render its own SunIcon theme toggle");
    assert.ok(!dashboardSrc.includes("MoonIcon"), "Dashboard must NOT render its own MoonIcon theme toggle");
    assert.ok(!dashboardSrc.includes("prefers-color-scheme"), "Dashboard must inherit global theme, not read media query");
    assert.ok(dashboardSrc.includes("dark:bg-slate-950"), "Dashboard must use Tailwind dark: classes");

    const apiSrc = fs.readFileSync(
      path.resolve("app/api/admin/dashboard/serviceprovider/[slug]/route.ts"),
      "utf8",
    );
    assert.ok(
      apiSrc.includes("resolveAuthorizedCompany"),
      "Service provider dashboard API must enforce resolveAuthorizedCompany",
    );

    const sidebarMapSrc = fs.readFileSync(
      path.resolve("constant/adminCategorySidebarMap.ts"),
      "utf8",
    );
    assert.ok(
      !sidebarMapSrc.includes("/admin/${id}/reports\""),
      "Service provider sidebar must not link to dead /reports route",
    );
    console.log("  ✓ Theme inheritance, API tenant authorization, and sidebar routes verified");
  }

  console.log("=== ALL SERVICE PROVIDER DASHBOARD TESTS PASSED ===");
}

run().catch((err) => {
  console.error("Test failed:", err);
  process.exit(1);
});
