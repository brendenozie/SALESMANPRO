import { useEffect, useState } from "react";
import { localFetch } from "./localApi";

export type DomainSnapshotMap = Record<string, any[]>;

const snapshotCache = new Map<string, DomainSnapshotMap>();
const inflightRequests = new Map<string, Promise<DomainSnapshotMap>>();

export async function fetchCompanySnapshots(
  companyId: string,
  forceRefresh = false
): Promise<DomainSnapshotMap> {
  if (!companyId) return {};
  if (!forceRefresh && snapshotCache.has(companyId)) {
    return snapshotCache.get(companyId)!;
  }
  if (!forceRefresh && inflightRequests.has(companyId)) {
    return inflightRequests.get(companyId)!;
  }

  const req = localFetch<{ snapshots?: Record<string, any[]> }>("/api/local/snapshots")
    .then((res) => {
      const normalized: DomainSnapshotMap = {};
      const raw = res?.snapshots || {};
      for (const [k, v] of Object.entries(raw)) {
        normalized[k.toLowerCase()] = Array.isArray(v) ? v : [];
      }
      snapshotCache.set(companyId, normalized);
      return normalized;
    })
    .catch(() => snapshotCache.get(companyId) || {})
    .finally(() => {
      inflightRequests.delete(companyId);
    });

  inflightRequests.set(companyId, req);
  return req;
}

export function useDomainSnapshots(companyId: string) {
  const [snapshots, setSnapshots] = useState<DomainSnapshotMap>(
    () => (companyId ? snapshotCache.get(companyId) || {} : {})
  );
  const [loaded, setLoaded] = useState<boolean>(() => Boolean(companyId && snapshotCache.has(companyId)));

  useEffect(() => {
    let active = true;
    if (!companyId) {
      setSnapshots({});
      setLoaded(true);
      return;
    }

    fetchCompanySnapshots(companyId)
      .then((data) => {
        if (active) setSnapshots(data);
      })
      .finally(() => {
        if (active) setLoaded(true);
      });

    return () => {
      active = false;
    };
  }, [companyId]);

  return { snapshots, loaded };
}

const PROP_COLLECTION_RULES: Array<[RegExp, string[]]> = [
  [/blog|article|post/i, ["blogs", "seoBlogs"]],
  [/writer|author/i, ["writers"]],
  [/podcast|episode/i, ["podcasts"]],
  [/newsletter|campaign/i, ["newsletters", "campaigns"]],
  [/subscriber/i, ["subscribers"]],
  [/faq/i, ["faqs"]],
  [/testimonial|review/i, ["testimonials"]],
  [/galler/i, ["galleries"]],
  [/banner|hero/i, ["banners"]],
  [/polic/i, ["policies"]],
  [/^pages$|^initialpages$|websitepage/i, ["pages"]],
  [/announcement/i, ["announcements"]],
  [/video/i, ["videos"]],
  [/photo|image/i, ["photos"]],
  [/student/i, ["students"]],
  [/educator|teacher|instructor/i, ["teachers"]],
  [/parent|guardian/i, ["parents"]],
  [/academicyear|^years$/i, ["academicYears"]],
  [/term/i, ["terms"]],
  [/academiclevel|^levels$/i, ["academicLevels"]],
  [/classroom|class/i, ["classrooms"]],
  [/course|subject/i, ["courses"]],
  [/department/i, ["departments"]],
  [/examcategor/i, ["examCategories"]],
  [/exam/i, ["exams"]],
  [/feeitem|feestructure/i, ["feeItems"]],
  [/grade|result|score/i, ["grades"]],
  [/attendance/i, ["attendance", "staffAttendance"]],
  [/book/i, ["libraryBooks"]],
  [/member.*lib|borrower/i, ["libraryMembers"]],
  [/vehicle|fleet|bus/i, ["transportVehicles"]],
  [/route/i, ["transportRoutes"]],
  [/schedule|timetable/i, ["classSchedules", "staffSchedules"]],
  [/doctor|physician|clinician/i, ["doctors"]],
  [/prescription/i, ["prescriptions"]],
  [/diagnos/i, ["diagnoses"]],
  [/lab/i, ["labOrders"]],
  [/encounter|visit/i, ["clinicalEncounters"]],
  [/referral/i, ["referrals"]],
  [/queue/i, ["serviceQueue"]],
  [/patient/i, ["patientInvoices", "clients"]],
  [/table/i, ["restaurantTables"]],
  [/area|zone|section/i, ["restaurantAreas"]],
  [/reservation/i, ["reservations"]],
  [/ingredient/i, ["ingredients"]],
  [/recipe/i, ["recipes"]],
  [/lease/i, ["propertyLeases"]],
  [/owner|landlord/i, ["propertyOwners"]],
  [/inspection/i, ["propertyInspections"]],
  [/showing/i, ["showings"]],
  [/inquir/i, ["inquiries"]],
  [/hostel.*block|building|block/i, ["hostelBlocks"]],
  [/hostel.*member|tenant/i, ["hostelMembers"]],
  [/hostel.*fee/i, ["hostelFees"]],
  [/membershipplan|plan/i, ["membershipPlans"]],
  [/membership|member/i, ["fitnessMemberships"]],
  [/checkin/i, ["gymCheckIns"]],
  [/training|workout|exercise/i, ["trainingPlans"]],
  [/equipment/i, ["equipment"]],
  [/destination/i, ["destinations"]],
  [/tour|package/i, ["tourPackages", "tourDepartures"]],
  [/donor/i, ["donors"]],
  [/donation/i, ["donations"]],
  [/beneficiar/i, ["beneficiaries"]],
  [/volunteer/i, ["volunteers"]],
  [/grant/i, ["grants"]],
  [/program/i, ["nonprofitPrograms"]],
  [/jobcard/i, ["jobCards"]],
  [/service/i, ["services"]],
  [/booking/i, ["bookings"]],
  [/appointment/i, ["appointments"]],
  [/ticket/i, ["tickets", "supportTickets"]],
  [/event/i, ["events"]],
  [/supplier/i, ["suppliers"]],
  [/purchaseorder/i, ["purchaseOrders"]],
  [/expense/i, ["expenses"]],
  [/quotation/i, ["quotations"]],
  [/invoice/i, ["invoices", "patientInvoices"]],
  [/payment|transaction/i, ["payments"]],
  [/promotion|discount|coupon/i, ["promotions"]],
  [/lead/i, ["leads"]],
  [/task/i, ["tasks"]],
  [/asset/i, ["assets"]],
  [/account/i, ["chartOfAccounts"]],
  [/budget/i, ["budgets"]],
  [/role/i, ["roles"]],
  [/leave/i, ["leaveRequests"]],
  [/payroll/i, ["payroll"]],
  [/staff/i, ["staff", "users"]],
  [/client|customer|consumer/i, ["clients"]],
  [/categor/i, ["categories", "productCategories"]],
  [/branch|location|store/i, ["branches", "locations"]],
];

export function getSnapshotCollection(snapshots: DomainSnapshotMap, ...keys: string[]): any[] {
  for (const k of keys) {
    const arr = snapshots[k.toLowerCase()];
    if (Array.isArray(arr) && arr.length > 0) return arr;
  }
  return [];
}

export function resolveSnapshotForProp(propName: string, snapshots: DomainSnapshotMap): any[] {
  const direct = snapshots[propName.toLowerCase()];
  if (Array.isArray(direct) && direct.length > 0) return direct;

  const normalized = propName.replace(/^(initial|all|company|store|school)/i, "").toLowerCase();
  if (normalized && Array.isArray(snapshots[normalized]) && snapshots[normalized].length > 0) {
    return snapshots[normalized];
  }

  for (const [pattern, candidates] of PROP_COLLECTION_RULES) {
    if (pattern.test(propName)) {
      const hit = getSnapshotCollection(snapshots, ...candidates);
      if (hit.length > 0) return hit;
    }
  }
  return [];
}
