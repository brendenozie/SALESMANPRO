import React, { ReactNode } from "react";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { resolveAgentContext } from "@/lib/auth/agentGuard";
import { enforcePageRouteAccess } from "@/lib/route-access/enforcement";
import AgentLayout from "@/components/agent/AgentLayout";

export const dynamic = "force-dynamic";

interface Props {
  params: Promise<{ slug: string }>;
  children: ReactNode;
}

export default async function AgentStoreLayout({ params, children }: Props) {
  const { slug } = await params;
  const context = await resolveAgentContext(slug);

  if (!context) {
    redirect(
      "https://auth.salesmanpro.store/signin?callbackUrl=" +
        encodeURIComponent(`https://salesmanpro.store/agents/${slug}/dashboard`)
    );
  }

  let currentPathname = `/agents/${slug}/dashboard`;
  try {
    const h = await headers();
    currentPathname = h.get("x-route-pathname") || currentPathname;
  } catch {}

  await enforcePageRouteAccess({
    pathname: currentPathname,
    user: {
      id: context.user.id,
      email: context.user.email,
      role: context.role,
      companyId: context.company.id,
      isActive: true,
      emailVerified: true,
      hasTenantAccess: true,
      permissions: context.permissions,
    },
    authoritativeCompanyId: context.company.id,
    authoritativeCompanySlug: context.company.slug,
  });

  return <AgentLayout context={context}>{children}</AgentLayout>;
}
