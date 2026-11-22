/**
 * lib/route-access/criticalRoutes.ts
 *
 * Critical infrastructure classification and safeguard definitions.
 * Prevents accidental lockout of auth, logout, OAuth callbacks, password/email recovery,
 * payment webhooks, system health checks, and the Route Access Control Center itself.
 */

import {
  CRITICAL_ADMIN_SYSTEM_PREFIXES,
  CRITICAL_PUBLIC_PREFIXES,
  isCriticalProtectedPath,
  matchesPrefixEdge,
  normalizePathnameEdge,
} from "./edge";

export interface CriticalRouteRule {
  prefix: string;
  category:
    | "AUTH_INFRASTRUCTURE"
    | "OAUTH_CALLBACK"
    | "ACCOUNT_RECOVERY"
    | "HEALTH_PROBE"
    | "PAYMENT_WEBHOOK"
    | "EMERGENCY_RECOVERY";
  reason: string;
  allowStatusMutation: boolean;
}

export const CRITICAL_ROUTE_RULES: CriticalRouteRule[] = [
  { prefix: "/signin", category: "AUTH_INFRASTRUCTURE", reason: "Primary sign-in entrypoint", allowStatusMutation: false },
  { prefix: "/signup", category: "AUTH_INFRASTRUCTURE", reason: "Primary signup entrypoint", allowStatusMutation: false },
  { prefix: "/logout", category: "AUTH_INFRASTRUCTURE", reason: "Session termination entrypoint", allowStatusMutation: false },
  { prefix: "/verify-email", category: "ACCOUNT_RECOVERY", reason: "Email verification and recovery flow", allowStatusMutation: false },
  { prefix: "/unauthorized", category: "AUTH_INFRASTRUCTURE", reason: "Access denial landing page", allowStatusMutation: false },
  { prefix: "/desktop-login", category: "AUTH_INFRASTRUCTURE", reason: "Desktop and native app authentication handover", allowStatusMutation: false },
  { prefix: "/failure", category: "AUTH_INFRASTRUCTURE", reason: "Authentication error landing page", allowStatusMutation: false },
  { prefix: "/redirecting", category: "AUTH_INFRASTRUCTURE", reason: "Cross-domain handover redirect page", allowStatusMutation: false },
  { prefix: "/offline", category: "AUTH_INFRASTRUCTURE", reason: "Offline fallback page", allowStatusMutation: false },
  { prefix: "/api/auth", category: "OAUTH_CALLBACK", reason: "NextAuth OAuth callbacks, handover, and session APIs", allowStatusMutation: false },
  { prefix: "/api/register", category: "AUTH_INFRASTRUCTURE", reason: "Account registration API", allowStatusMutation: false },
  { prefix: "/api/health", category: "HEALTH_PROBE", reason: "PM2 / Load Balancer liveness & readiness probes", allowStatusMutation: false },
  { prefix: "/api/webhooks", category: "PAYMENT_WEBHOOK", reason: "External payment & WhatsApp webhook ingestion", allowStatusMutation: false },
  { prefix: "/api/pos/mpesa/callback", category: "PAYMENT_WEBHOOK", reason: "POS M-Pesa Daraja payment callback", allowStatusMutation: false },
  { prefix: "/api/payments/mpesa/callback", category: "PAYMENT_WEBHOOK", reason: "M-Pesa payment callback", allowStatusMutation: false },
  { prefix: "/api/payments/paystack/webhook", category: "PAYMENT_WEBHOOK", reason: "Paystack payment webhook", allowStatusMutation: false },
  { prefix: "/api/payments/stripe/webhook", category: "PAYMENT_WEBHOOK", reason: "Stripe payment webhook", allowStatusMutation: false },
  { prefix: "/super-admin/system/route-access", category: "EMERGENCY_RECOVERY", reason: "Centralized Route & Feature Access Control Center UI", allowStatusMutation: false },
  { prefix: "/api/super-admin/route-access", category: "EMERGENCY_RECOVERY", reason: "Centralized Route & Feature Access Control APIs", allowStatusMutation: false },
  { prefix: "/api/internal/route-access", category: "EMERGENCY_RECOVERY", reason: "Internal policy recovery endpoints", allowStatusMutation: false },
];

export {
  CRITICAL_PUBLIC_PREFIXES,
  CRITICAL_ADMIN_SYSTEM_PREFIXES,
  isCriticalProtectedPath,
  matchesPrefixEdge,
  normalizePathnameEdge,
};

export function getCriticalRouteRule(pathname: string): CriticalRouteRule | null {
  const norm = normalizePathnameEdge(pathname);
  return CRITICAL_ROUTE_RULES.find((r) => matchesPrefixEdge(norm, r.prefix)) || null;
}

export function isCriticalAdminControlRoute(pathname: string): boolean {
  const norm = normalizePathnameEdge(pathname);
  return CRITICAL_ADMIN_SYSTEM_PREFIXES.some((p) => matchesPrefixEdge(norm, p));
}
