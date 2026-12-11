import React from "react";
import SuperAdminTrialsClient from "./SuperAdminTrialsClient";

export const metadata = {
  title: "Store Trials & Policies | Super Admin",
  description: "Configure default store creation trial days and manage individual store trial statuses.",
};

export default function SuperAdminTrialsPage() {
  return <SuperAdminTrialsClient />;
}
