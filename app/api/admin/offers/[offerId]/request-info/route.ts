import { z } from "zod";
import prisma from "@/server/db/prismadb";
import { cacheDel } from "@/lib/cache";
import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler, HandlerContext } from "@/lib/hooks/withApiHandler";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { findCustomerContact, findLeadCompany, leadEvent, tellCustomer, visibleLeads } from "@/lib/properties/leads";
import { propertyPageUrl } from "@/lib/properties/links";

const schema = z.object({ message: z.string().trim().min(3).max(2000) }).passthrough();

/** Asks an applicant for something more. They answer, or send files, from their account. */
async function requestInfo(req: Request, context: HandlerContext) {
  const { offerId } = context.params || {};
  if (!context.companyId || !isValidObjectId(offerId)) return formatResponse(false, null, "Application not found", 404);
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return formatResponse(false, null, "Write what you need from the applicant", 400);
  const [offer, company] = await Promise.all([
    prisma.offerContract.findFirst({ where: { id: offerId, companyId: context.companyId, ...visibleLeads(context, "offerContract") } }),
    findLeadCompany(context.companyId),
  ]);
  if (!offer || !company) return formatResponse(false, null, "Application not found", 404);
  if (!["Pending", "Accepted"].includes(offer.status)) return formatResponse(false, null, "This application is closed", 409);
  const entry = leadEvent("REQUEST", parsed.data.message, { by: context.user?.name || context.user?.email });
  await prisma.offerContract.update({ where: { id: offer.id }, data: { activity: { push: entry as any } } });
  const contact = offer.clientEmail || offer.clientPhone ? { email: offer.clientEmail, phone: offer.clientPhone } : await findCustomerContact(company.id, offer.clientId);
  const sent = await tellCustomer({
    company, model: "offerContract", id: offer.id, key: `request-${entry.id}`, name: offer.clientName, ...contact,
    subject: `More information needed: ${offer.propertyName}`,
    text: `We need something more for your application${offer.reference ? ` ${offer.reference}` : ""} for ${offer.propertyName}:\n${parsed.data.message}\n\nReply or send files from your account: ${propertyPageUrl(company, "profile?tab=offers")}`,
  });
  await cacheDel(`tenant:${company.id}:offers:*`).catch(() => {});
  const saved = await prisma.offerContract.findUnique({ where: { id: offer.id }, select: { activity: true } });
  return formatResponse(true, { delivery: sent.status, channel: sent.channel, activity: saved?.activity }, sent.status === "SENT" ? "The applicant has been asked" : "Saved, but the message could not be delivered. Contact the applicant directly", 200);
}

export const POST = withApiHandler(requestInfo, { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["customers.edit", "property.manage"], companyRecords: { offerId: "offerContract" } });
