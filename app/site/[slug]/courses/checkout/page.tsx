"use client";

import React, { useState, useEffect } from "react";
import { useParams, useSearchParams, useRouter } from "next/navigation";
import Link from "next/link";
import {
  AcademicCapIcon,
  DevicePhoneMobileIcon,
  CreditCardIcon,
  CheckCircleIcon,
  ShieldCheckIcon,
  ArrowLeftIcon,
} from "@heroicons/react/24/outline";
import { CheckoutBenefitsPanel, EvaluatedBreakdown } from "@/components/benefits/CheckoutBenefitsPanel";

export default function CourseCheckoutPage() {
  const params = useParams();
  const searchParams = useSearchParams();
  const router = useRouter();
  const slug = String(params?.slug || "");
  const courseId = searchParams.get("courseId") || "";
  const initialCoupon = searchParams.get("couponCode") || "";
  const initialAward = searchParams.get("awardCode") || "";

  const [courseTitle, setCourseTitle] = useState("Course Enrollment");
  const [coursePrice, setCoursePrice] = useState<number>(0);
  const [companyId, setCompanyId] = useState<string | null>(null);
  const [loadingCourse, setLoadingCourse] = useState(true);

  const [couponCode, setCouponCode] = useState(initialCoupon);
  const [awardCode, setAwardCode] = useState(initialAward);
  const [breakdown, setBreakdown] = useState<EvaluatedBreakdown | null>(null);

  const [paymentOption, setPaymentOption] = useState<"mpesa" | "paystack">("mpesa");
  const [phone, setPhone] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [completed, setCompleted] = useState(false);

  useEffect(() => {
    if (!courseId) {
      setLoadingCourse(false);
      return;
    }
    fetch("/api/benefits/evaluate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        resourceType: "COURSE",
        resourceId: courseId,
        couponCode: initialCoupon || undefined,
        awardCode: initialAward || undefined,
      }),
    })
      .then((r) => r.json())
      .then((j) => {
        if (j?.success && j.data?.breakdown) {
          setBreakdown(j.data.breakdown);
          setCoursePrice(j.data.breakdown.originalPrice);
        }
      })
      .catch(() => {})
      .finally(() => setLoadingCourse(false));
  }, [courseId, initialCoupon, initialAward]);

  async function handleCheckout(e: React.FormEvent) {
    e.preventDefault();
    if (!courseId) return;
    setSubmitting(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const isZero = breakdown?.isZeroPayment || coursePrice <= 0;
      const res = await fetch("/api/lms/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          courseId,
          companyId: companyId || undefined,
          paymentOption: isZero ? "benefit_grant" : paymentOption,
          phone: phone.trim() || undefined,
          couponCode: couponCode.trim() || undefined,
          awardCode: awardCode.trim() || undefined,
          callbackOrigin: typeof window !== "undefined" ? window.location.origin : undefined,
        }),
      });
      if (res.status === 401) {
        router.push(`/signin?callbackUrl=${encodeURIComponent(window.location.href)}`);
        return;
      }
      const json = await res.json();
      if (!res.ok || !json?.success) {
        setError(json?.message || "Checkout could not be completed.");
        return;
      }
      if (json.data?.authorizationUrl) {
        window.location.href = json.data.authorizationUrl;
        return;
      }
      if (json.data?.completed) {
        setCompleted(true);
        setSuccessMsg("Your enrollment is now active! You can start learning immediately.");
      } else {
        setSuccessMsg(
          json.message ||
            "M-Pesa STK Push sent! Complete the prompt on your phone — your course access unlocks automatically once confirmed."
        );
      }
    } catch {
      setError("Network error while processing course checkout.");
    } finally {
      setSubmitting(false);
    }
  }

  const finalDue = breakdown ? breakdown.finalPayableAmount : coursePrice;
  const isZero = breakdown ? breakdown.isZeroPayment : coursePrice <= 0;

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 py-10 px-4">
      <div className="max-w-3xl mx-auto space-y-6">
        <Link
          href={courseId ? `/site/${slug}/courses/products/${courseId}` : `/site/${slug}/courses/products`}
          className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-500 hover:text-emerald-600"
        >
          <ArrowLeftIcon className="h-4 w-4" /> Back to Course
        </Link>

        <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8 shadow-sm space-y-6">
          <div className="flex items-center gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
            <div className="p-2.5 rounded-2xl bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-400">
              <AcademicCapIcon className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-xl font-black tracking-tight">{courseTitle}</h1>
              <p className="text-xs text-slate-500">
                Apply a scholarship award or coupon, then complete any remaining co-payment securely.
              </p>
            </div>
          </div>

          {!courseId ? (
            <div className="p-6 rounded-2xl bg-amber-50 dark:bg-amber-950/40 text-xs font-semibold text-amber-800 dark:text-amber-300">
              No course selected. Please open a course page to start enrollment checkout.
            </div>
          ) : loadingCourse ? (
            <div className="h-40 rounded-2xl bg-slate-100 dark:bg-slate-800 animate-pulse" />
          ) : (
            <form onSubmit={handleCheckout} className="space-y-6">
              <CheckoutBenefitsPanel
                resourceType="COURSE"
                resourceId={courseId}
                originalPrice={coursePrice}
                onBreakdownChange={({ breakdown: bd, couponCode: cp, awardCode: aw }) => {
                  setBreakdown(bd);
                  setCouponCode(cp);
                  setAwardCode(aw);
                }}
              />

              {!isZero && (
                <div className="space-y-4">
                  <h2 className="text-sm font-black">Select Co-Payment Method</h2>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => setPaymentOption("mpesa")}
                      className={`p-4 rounded-2xl border text-left flex items-center gap-3 transition-all ${
                        paymentOption === "mpesa"
                          ? "border-emerald-500 bg-emerald-50 dark:bg-emerald-950/30"
                          : "border-slate-200 dark:border-slate-800"
                      }`}
                    >
                      <DevicePhoneMobileIcon className="h-5 w-5 text-emerald-600" />
                      <div>
                        <div className="text-xs font-black">M-Pesa STK Push</div>
                        <div className="text-[11px] text-slate-500">Instant Safaricom mobile prompt</div>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => setPaymentOption("paystack")}
                      className={`p-4 rounded-2xl border text-left flex items-center gap-3 transition-all ${
                        paymentOption === "paystack"
                          ? "border-emerald-500 bg-emerald-50 dark:bg-emerald-950/30"
                          : "border-slate-200 dark:border-slate-800"
                      }`}
                    >
                      <CreditCardIcon className="h-5 w-5 text-indigo-600" />
                      <div>
                        <div className="text-xs font-black">Card / Paystack</div>
                        <div className="text-[11px] text-slate-500">Visa, Mastercard, Mobile Money</div>
                      </div>
                    </button>
                  </div>

                  {paymentOption === "mpesa" && (
                    <div>
                      <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">
                        M-Pesa Phone Number
                      </label>
                      <input
                        required
                        type="tel"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="07XX XXX XXX or +2547XXXXXXXX"
                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-semibold"
                      />
                    </div>
                  )}
                </div>
              )}

              {error && (
                <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs font-bold text-rose-700 dark:text-rose-300">
                  {error}
                </div>
              )}

              {successMsg && (
                <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 space-y-3">
                  <div className="flex items-center gap-2 text-xs font-bold text-emerald-800 dark:text-emerald-300">
                    <CheckCircleIcon className="h-5 w-5 shrink-0" />
                    <span>{successMsg}</span>
                  </div>
                  <Link
                    href={`/admin/${slug}/learn/${courseId}`}
                    className="inline-block px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold"
                  >
                    Open Course Player
                  </Link>
                </div>
              )}

              {!completed && (
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-3.5 px-6 rounded-2xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-sm font-black flex items-center justify-center gap-2 transition-colors"
                >
                  <ShieldCheckIcon className="h-5 w-5" />
                  {submitting
                    ? "Processing..."
                    : isZero
                      ? "Complete Fully Funded Enrollment (KES 0)"
                      : `Pay Co-Payment: KES ${Number(finalDue).toLocaleString()}`}
                </button>
              )}
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
