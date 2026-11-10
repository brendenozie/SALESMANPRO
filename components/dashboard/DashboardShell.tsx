"use client";

/**
 * components/dashboard/DashboardShell.tsx
 *
 * Persistent Application-Level Dashboard Shell wrapper that provides
 * the MascotProvider and floating SalesmanProMascot across dashboard views.
 */

import React from "react";
import { MascotProvider } from "@/contexts/MascotContext";
import { SalesmanProMascot } from "@/components/ai/mascot/SalesmanProMascot";

export interface DashboardShellProps {
  companyId?: string;
  children: React.ReactNode;
}

export const DashboardShell: React.FC<DashboardShellProps> = ({
  companyId,
  children,
}) => {
  return (
    <MascotProvider companyId={companyId}>
      {children}
      <SalesmanProMascot companyId={companyId} />
    </MascotProvider>
  );
};

export default DashboardShell;
