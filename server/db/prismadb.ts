import { PrismaClient } from "@prisma/client";
import { addDbDuration } from "@/lib/observability/requestTiming";
import { registerPrismaSyncChangeLogHook } from "@/lib/sync/prismaSyncMiddleware";

declare global {
  var prisma: PrismaClient | undefined;
}

/**
 * OfflinePrismaClient guarantees type resolution for offline sync models
 * across all editor environments and build runners, preventing stale TSServer
 * cache issues when opening sync routes.
 */
export type OfflinePrismaClient = PrismaClient & {
  registeredDevice: any;
  syncSequenceCounter: any;
  syncChangeLog: any;
  syncOperationReceipt: any;
  syncConflictRecord: any;
  stockAllocation: any;
  schoolFeePaymentLink: any;
  accessSubject: any;
  accessCredential: any;
  accessPoint: any;
  accessDevice: any;
  accessDeviceAssignment: any;
  accessPolicy: any;
  accessPolicyGrant: any;
  accessEvent: any;
  visitorPass: any;
  deviceSyncJob: any;
  cloudAssetReference: any;
  cloudAssetAuditLog: any;
  cloudStoragePolicy: any;
  lead: any;
  aIPackage: any;
  outreachCampaign: any;
  outreachMessageLog: any;
  smsConfiguration: any;
  supportCategory: any;
  helpArticle: any;
  supportTicket: any;
  ticketMessage: any;
  serviceBooking: any;
  serviceJobCard: any;
  serviceJobCardLineItem: any;
  posMpesaTransaction: any;
  staffSchedule: any;
};

export const client: OfflinePrismaClient = (globalThis.prisma ||
  new PrismaClient({
    log:
      process.env.NODE_ENV === "development"
        ? ["query", "error", "warn"]
        : ["error"],
  })) as OfflinePrismaClient;

if (!globalThis.prisma && typeof (client as any).$use === "function") {
  try {
    (client as any).$use(async (params: any, next: (params: any) => Promise<any>) => {
      const start = Date.now();
      try {
        return await next(params);
      } finally {
        addDbDuration(Date.now() - start);
      }
    });
    registerPrismaSyncChangeLogHook(client);
  } catch {
    // Ignore if middleware registration is unsupported
  }
}

globalThis.prisma = client as unknown as PrismaClient;

export default client;
