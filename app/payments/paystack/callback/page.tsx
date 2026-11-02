"use client";

import React, { useEffect } from "react";

const LoadingSpinner = () => (
  <div className="animate-spin rounded-full h-16 w-16 border-4 border-t-orange-500 border-gray-200"></div>
);

export default function PaystackCallbackPage() {
  useEffect(() => {
    const urlParams = new URLSearchParams(window.location.search);
    const ref = urlParams.get("reference") || urlParams.get("trxref");
    const provider = urlParams.get("provider");
    const checkoutRequestId = urlParams.get("checkoutRequestId");
    const orderId = urlParams.get("orderId") || urlParams.get("trackingNumber");

    if (!ref) {
      if (orderId) {
        window.location.href = `/ecommerce/track?trackingNumber=${orderId}&status=cancel`;
        return;
      }
      window.location.href = "/subscription/failed?message=No payment reference found.";
      return;
    }

    // Immediately redirect to the API verification endpoint.
    window.location.href = `/api/payments/verify?reference=${encodeURIComponent(
      ref
    )}&provider=${provider || "paystack"}&checkoutRequestId=${encodeURIComponent(
      checkoutRequestId || ""
    )}`;
  }, []);

  return (
    <div className="w-full min-h-screen font-sans bg-gray-50 flex items-center justify-center">
      <div className="max-w-lg w-full bg-white p-10 rounded-2xl shadow-2xl text-center">
        <div className="flex justify-center">
          <LoadingSpinner />
        </div>
        <h2 className="mt-6 text-2xl font-extrabold text-gray-900">
          Finalizing Your Payment...
        </h2>
        <p className="mt-2 text-gray-600">
          Please wait, we are securely confirming your transaction.
        </p>
      </div>
    </div>
  );
}
