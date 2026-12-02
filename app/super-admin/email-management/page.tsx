import React from "react";
import { requireSuperAdmin } from "@/lib/ai/authHelper";
import EmailManagementClient from "./EmailManagementClient";

export const dynamic = "force-dynamic";

export default async function SuperAdminEmailManagementPage() {
  await requireSuperAdmin();
  return <EmailManagementClient />;
}
