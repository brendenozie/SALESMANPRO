import { resolveAuthorizedCompany } from "@/lib/auth/tenantScope";
import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { withApiHandler, HandlerContext } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { getAuthSession } from "@/lib/auth";
import {
  afterwards, findLeadCompany, findListingAgent, findTeamMember, isPropertyBusiness, leadKind, notifyTeam, resolveLeadListing, tellCustomer, visibleLeads,
} from "@/lib/properties/leads";
import { isRental } from "@/lib/properties/propertyStatus";
import { documentsOf } from "@/lib/properties/applicationDocuments";
import { changeDealStatus, dealMoney, DealError, newDealReference, recordDealPayment } from "@/lib/automotive/deals";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
const VALID_STATUSES = ["Pending", "Accepted", "Rejected", "Closed"];

async function handleGetOffers(_request: Request, context: HandlerContext) {
  const companyId = context.companyId;
  if (!companyId) {
    return formatResponse(false, null, "Tenant context is required to fetch offers.", 403);
  }

  const own = visibleLeads(context, "offerContract");
  const cacheKey = buildTenantCacheKey(companyId, "offers", own);
  try {
    const cached = await cacheGet(cacheKey);
    if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
  } catch (e) { }

  const offers = await prisma.offerContract.findMany({
    where: { companyId, ...own },
    orderBy: { offerDate: "desc" },
    take: 200,
    include: {
      property: { select: { name: true, id: true, images: true, listingTransactionType: true, type: true } },
      client: { select: { name: true, id: true, email: true } },
      agent: { select: { name: true, id: true, email: true } },
    },
  });

  const formattedOffers = offers.map((offer) => ({
    id: offer.id,
    propertyId: offer.propertyId,
    propertyName: offer.property?.name || offer.propertyName,
    clientId: offer.clientId,
    clientName: offer.client?.name || offer.clientName,
    agentId: offer.agentId,
    agentName: offer.agent?.name || offer.agentName,
    offerAmount: offer.offerAmount,
    status: offer.status,
    offerDate: offer.offerDate.toISOString(),
    closureDate: offer.closureDate?.toISOString() || undefined,
    notes: offer.notes,
    clientEmail: offer.clientEmail || offer.client?.email || null,
    clientPhone: offer.clientPhone,
    activity: offer.activity,
    contractUrl: offer.contractUrl,
    depositAmount: Number(offer.depositAmount || 0),
    balanceDue: Number(offer.balanceDue ?? Math.max(0, offer.offerAmount - Number(offer.depositAmount || 0) - Number(offer.tradeInValue || 0))),
    financingStatus: offer.financingStatus || "CASH",
    lenderName: offer.lenderName || null,
    logbookStatus: offer.logbookStatus || "PENDING",
    tradeInValue: Number(offer.tradeInValue || 0),
    tradeInSummary: offer.tradeInSummary || null,
    handoverChecklist: offer.handoverChecklist || null,
    handoverCompletedAt: offer.handoverCompletedAt?.toISOString() || null,
    kind: offer.kind || null,
    reference: offer.reference || null,
    leaseId: offer.leaseId || null,
    documents: documentsOf(offer),
    rental: offer.property ? isRental(offer.property) : false,
    payments: offer.payments || [],
    amountPaid: dealMoney(offer).paid,
    createdAt: offer.createdAt.toISOString(),
    updatedAt: offer.updatedAt.toISOString(),
  }));

  try {
    await cacheSet(cacheKey, { results: formattedOffers }, 60);
  } catch (e) { }

  return formatResponse(true, { results: formattedOffers }, "Offers fetched successfully", 200);
}

async function handlePostOffer(request: Request) {
  const session = await getAuthSession().catch(() => null);
  const parsed_body = await parseJsonBody(request, portalPayloadSchema);
  if (!parsed_body.success) return parsed_body.response;
  const body = parsed_body.data as any;
  let {
    companyId: rawCompanyId,
    propertyId,
    propertyName,
    clientId: rawClientId,
    clientName: rawClientName,
    clientEmail: rawClientEmail,
    clientPhone,
    website,
    agentId,
    agentName,
    offerAmount,
    status,
    offerDate,
    closureDate,
    notes,
    contractUrl,
    depositAmount,
    financingStatus,
    lenderName,
    logbookStatus,
    tradeInValue,
    tradeInSummary,
    handoverChecklist,
  } = body;

  // Only a bot fills in the hidden field. Answer as if it worked.
  if (website) return formatResponse(true, null, "Offer created successfully", 201);

  if (!rawCompanyId || !propertyId || offerAmount === undefined) {
    return formatResponse(
      false,
      null,
      "Missing required fields (companyId, propertyId, offerAmount).",
      400
    );
  }

  const company = await findLeadCompany(rawCompanyId);
  if (!company) {
    return formatResponse(false, null, "Company not found.", 404);
  }
  const companyId = company.id;

  const userRole = String((session?.user as any)?.role || "").toUpperCase();
  const isPrivilegedStaff = Boolean(
    session?.user &&
      (await resolveAuthorizedCompany(session.user, companyId)).authorized &&
    ["SUPER_ADMIN", "ADMIN", "MANAGER", "STAFF", "AGENT", "SALES_AGENT"].includes(userRole),
  );
  // Visitors make offers in their own name. Staff may record one for a customer.
  let clientId = (isPrivilegedStaff && isValidObjectId(rawClientId) ? rawClientId : undefined) || (isPrivilegedStaff && rawClientEmail ? undefined : (session?.user as any)?.id) || undefined;
  let clientName = rawClientName || session?.user?.name || undefined;
  const clientEmail = String(rawClientEmail || (isPrivilegedStaff ? "" : session?.user?.email) || "").trim().toLowerCase() || undefined;

  const parsedAmount = parseFloat(offerAmount);
  if (isNaN(parsedAmount) || parsedAmount <= 0) {
    return formatResponse(false, null, "Offer amount must be a positive number.", 400);
  }

  if (!isValidObjectId(propertyId)) {
    return formatResponse(false, null, "Invalid propertyId.", 400);
  }

  const { listing: property, problem } = await resolveLeadListing(company, propertyId, "BUY");
  if (problem && !(isPrivilegedStaff && problem.status === 409)) return formatResponse(false, null, problem.message, problem.status);

  if (!property) {
    return formatResponse(false, null, "Property not found for this company", 404);
  }

  propertyName = property.name;
  const propertyBusiness = isPropertyBusiness(company);
  const managed = leadKind(company);
  const vehicleBusiness = managed === "VEHICLE";
  if (vehicleBusiness && !isPrivilegedStaff && !clientEmail) return formatResponse(false, null, "Enter your email address", 400);

  if (!clientId) {
    if (clientEmail) {
      let clientUser = await prisma.user.findFirst({ where: { email: clientEmail } });
      if (!clientUser) {
        clientUser = await prisma.user.create({
          data: {
            email: clientEmail,
            name: clientName || "Prospective Buyer",
            role: "CONSUMER",
          },
        });
      }
      clientId = clientUser.id;
      clientName = clientName || clientUser.name;
    } else {
      const defaultUser = await prisma.user.findFirst({
        where: { companyId },
        select: { id: true, name: true },
      });
      clientId = defaultUser?.id || company.userId;
      clientName = clientName || defaultUser?.name || "Client";
    }
  }

  const chosenAgent = isPrivilegedStaff || !managed ? await findTeamMember(companyId, agentId) : null;
  if (isPrivilegedStaff && agentId && !chosenAgent) return formatResponse(false, null, "Agent not found", 404);
  const agent = chosenAgent || (await findListingAgent(companyId, property));
  agentId = agent?.id;
  agentName = agent?.name;
  if (!agentId) {
    if (property.sellerId) {
      agentId = property.sellerId;
    } else {
      const companyUser = await prisma.user.findFirst({
        where: { companyId, role: { in: ["ADMIN", "STAFF", "AGENT"] } },
        select: { id: true, name: true },
      });
      agentId = companyUser?.id || company.userId;
      agentName = agentName || companyUser?.name || "Agent";
    }
  }

  if (!clientId || !agentId) {
    return formatResponse(false, null, "Could not resolve valid client and agent references for offer.", 400);
  }

  const validStatus =
    isPrivilegedStaff && status && VALID_STATUSES.includes(status) ? status : "Pending";
  const finalOfferDate = isPrivilegedStaff && offerDate ? new Date(offerDate) : new Date();

  // At a dealership only staff say what was paid or agreed. A sale moves the vehicle, so it is applied below.
  const typedDeposit = Math.max(0, Number(depositAmount || 0) || 0);
  if (vehicleBusiness && !isPrivilegedStaff) financingStatus = lenderName = logbookStatus = tradeInSummary = handoverChecklist = undefined;
  const parsedDeposit = vehicleBusiness ? 0 : typedDeposit;
  const parsedTradeIn = vehicleBusiness && !isPrivilegedStaff ? 0 : Math.max(0, Number(tradeInValue || 0) || 0);
  const computedBalance = Math.max(0, parsedAmount - parsedDeposit - parsedTradeIn);

  // A second press of the button, or someone who forgot they applied.
  if (propertyBusiness && !isPrivilegedStaff) {
    const open = await prisma.offerContract.findFirst({ where: { companyId, propertyId, clientId, status: { in: ["Pending", "Accepted"] } }, select: { reference: true } });
    if (open) return formatResponse(false, null, `You already have an open ${isRental(property) ? "application" : "offer"} for this property${open.reference ? ` (${open.reference})` : ""}. We will contact you about it.`, 409);
  }

  let newOffer = await prisma.offerContract.create({
    data: {
      companyId,
      propertyId,
      propertyName,
      clientId,
      clientName: clientName || "Client",
      agentId,
      agentName: agentName || "Agent",
      offerAmount: parsedAmount,
      status: vehicleBusiness ? "Pending" : validStatus,
      ...(vehicleBusiness ? { reference: newDealReference("DEAL") } : propertyBusiness ? { reference: newDealReference(isRental(property) ? "APP" : "OFFER") } : {}),
      offerDate: finalOfferDate,
      // From a customer this is the date they would like to close or move in.
      closureDate: closureDate && !isNaN(new Date(closureDate).getTime()) ? new Date(closureDate) : null,
      clientEmail: clientEmail || null,
      clientPhone: clientPhone ? String(clientPhone).trim().slice(0, 40) : null,
      notes: notes ? String(notes).slice(0, 4000) : null,
      contractUrl: isPrivilegedStaff && contractUrl ? contractUrl : null,
      depositAmount: parsedDeposit,
      balanceDue: computedBalance,
      financingStatus: financingStatus ? String(financingStatus) : "CASH",
      lenderName: lenderName ? String(lenderName) : null,
      logbookStatus: logbookStatus ? String(logbookStatus) : "PENDING",
      tradeInValue: parsedTradeIn,
      tradeInSummary: tradeInSummary ? String(tradeInSummary) : null,
      handoverChecklist: handoverChecklist || undefined,
    },
    include: {
      property: { select: { id: true, name: true, images: true } },
      client: { select: { id: true, name: true, email: true } },
      agent: { select: { id: true, name: true, email: true } },
    },
  });

  if (vehicleBusiness && isPrivilegedStaff && (typedDeposit > 0 || validStatus !== "Pending")) {
    const by = session?.user?.name || session?.user?.email;
    try {
      if (typedDeposit > 0) await recordDealPayment(company, newOffer.id, { kind: "DEPOSIT", amount: typedDeposit, method: "CASH", reference: "Entered with the deal", by });
      if (validStatus !== "Pending") await changeDealStatus(company, newOffer.id, validStatus, { by });
      newOffer = { ...newOffer, ...(await prisma.offerContract.findUnique({ where: { id: newOffer.id } })) };
    } catch (error) {
      if (!(error instanceof DealError)) throw error;
      // Nothing was agreed, so there is no deal to keep.
      const saved = await prisma.offerContract.findUnique({ where: { id: newOffer.id }, select: { status: true } });
      if (saved?.status === "Pending") await prisma.offerContract.delete({ where: { id: newOffer.id } });
      return formatResponse(false, null, error.message, error.status);
    }
  }

  try {
    await cacheDel(`tenant:${companyId}:offers:*`);
    await cacheDel(`admin:offers:*`);
  } catch (e) { }

  if (!isPrivilegedStaff) {
    const kind = propertyBusiness && isRental(property) ? "rental application" : "offer";
    const amount = `${company.currency || "KES"} ${parsedAmount.toLocaleString("en-US")}`;
    notifyTeam({
      company, model: "offerContract", id: newOffer.id, key: "new", agentId: agent?.id,
      title: `New ${kind} from ${clientName || "a customer"}`,
      message: `${propertyName}: ${amount}`,
    });
    if (managed) {
      afterwards(tellCustomer({
        company, model: "offerContract", id: newOffer.id, key: "received", name: clientName || "there", email: clientEmail, phone: clientPhone,
        subject: `We received your ${kind}: ${propertyName}`,
        text: `We have received your ${kind} of ${amount} for ${propertyName}. ${newOffer.reference ? ` Your reference is ${newOffer.reference}.` : ""} We will review it and let you know the decision.`,
      }));
    }
  }

  // The full record names the agent's and customer's accounts. A visitor gets a receipt.
  return formatResponse(true, isPrivilegedStaff || !managed ? newOffer : { id: newOffer.id, reference: newOffer.reference, status: newOffer.status, propertyName, offerAmount: parsedAmount }, "Offer created successfully", 201);
}

export const GET = withApiHandler(handleGetOffers, {
  requiredPermissions: ["customers.view", "orders.view"],
  requireAuth: true,
  requireTenant: true,
  requireRateLimit: true, companyRecords: { propertyId: "marketplaceListings" },
});
export const POST = withApiHandler(handlePostOffer, { requireAuth: false, requireRateLimit: true });
