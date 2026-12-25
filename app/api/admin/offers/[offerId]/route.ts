import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { withApiHandler, HandlerContext } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";
import { isValidObjectId } from "@/lib/auth/tenantScope";
import { afterwards, findCustomerContact, findLeadCompany, findTeamMember, followOffer, isPropertyBusiness, leadEvent, leadKind, notifyTeam, seesOwnLeadsOnly, tellCustomer, visibleLeads } from "@/lib/properties/leads";

import { isRental } from "@/lib/properties/propertyStatus";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";
import { changeDealStatus, dealMoney, DealError } from "@/lib/automotive/deals";

const portalPayloadSchema = z.object({}).passthrough();
const VALID_STATUSES = ["Pending", "Accepted", "Rejected", "Closed"];

async function handleGetOffer(_request: Request, context: HandlerContext) {
  const companyId = context.companyId;
  if (!companyId) {
    return formatResponse(false, null, "Tenant context is required.", 403);
  }

  const { offerId } = context.params || {};
  if (!isValidObjectId(offerId)) {
    return formatResponse(false, null, "Invalid offer ID.", 400);
  }

    const cacheKey = buildTenantCacheKey(companyId, "offers", { offerId, ...visibleLeads(context, "offerContract") });
    try {
      const cached = await cacheGet(cacheKey);
      if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
    } catch (e) { }

      const offer = await prisma.offerContract.findFirst({
        where: { id: offerId, companyId, ...visibleLeads(context, "offerContract") },
        include: {
          property: { select: { name: true, id: true, images: true } },
          client: { select: { name: true, id: true, email: true } },
          agent: { select: { name: true, id: true, email: true } },
        },
      });

      if(!offer) {
        return formatResponse(false, null, "Offer not found.", 404);
      }

  const formattedOffer = {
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
        createdAt: offer.createdAt.toISOString(),
        updatedAt: offer.updatedAt.toISOString(),
      };

      try {
        await cacheSet(cacheKey, formattedOffer, 60);
      } catch(e) { }

  return formatResponse(true, formattedOffer, "Offer fetched successfully", 200);
    }

async function handlePatchOffer(request: Request, context: HandlerContext) {
        const companyId = context.companyId;
        if (!companyId) {
          return formatResponse(false, null, "Tenant context is required.", 403);
        }

          const { offerId } = context.params || {};
          if (!isValidObjectId(offerId)) {
            return formatResponse(false, null, "Invalid offer ID.", 400);
          }

          const existing = await prisma.offerContract.findFirst({
            where: { id: offerId, companyId, ...visibleLeads(context, "offerContract") },
            select: { id: true, status: true, agentId: true, propertyId: true, offerAmount: true, tradeInValue: true, depositAmount: true, payments: true, leaseId: true },
          });
          if (!existing) {
            return formatResponse(false, null, "Offer not found.", 404);
          }
          const company = await findLeadCompany(companyId);
          const vehicleBusiness = leadKind(company) === "VEHICLE";

          const parsed_body = await parseJsonBody(request, portalPayloadSchema);
          if (!parsed_body.success) return parsed_body.response;
          const body = parsed_body.data as any;
          const {
            propertyId,
            propertyName,
            clientId,
            clientName,
            agentId,
            agentName,
            offerAmount,
            status,
            offerDate,
            closureDate,
            notes,
            contractUrl,
            depositAmount,
            balanceDue,
            financingStatus,
            lenderName,
            logbookStatus,
            tradeInValue,
            tradeInSummary,
            handoverChecklist,
            handoverCompletedAt,
          } = body;

          const updateData: Record<string, any> = {};
          if (depositAmount !== undefined) updateData.depositAmount = Math.max(0, Number(depositAmount) || 0);
          if (balanceDue !== undefined) updateData.balanceDue = Math.max(0, Number(balanceDue) || 0);
          if (financingStatus !== undefined) updateData.financingStatus = String(financingStatus);
          if (lenderName !== undefined) updateData.lenderName = lenderName ? String(lenderName) : null;
          if (logbookStatus !== undefined) updateData.logbookStatus = String(logbookStatus);
          if (tradeInValue !== undefined) updateData.tradeInValue = Math.max(0, Number(tradeInValue) || 0);
          if (tradeInSummary !== undefined) updateData.tradeInSummary = tradeInSummary ? String(tradeInSummary) : null;
          if (handoverChecklist !== undefined) updateData.handoverChecklist = handoverChecklist;
          if (handoverCompletedAt !== undefined) updateData.handoverCompletedAt = handoverCompletedAt ? new Date(handoverCompletedAt) : null;

          if (propertyId !== undefined) updateData.propertyId = propertyId;
          if (propertyName !== undefined) updateData.propertyName = propertyName;
          if (clientId !== undefined) updateData.clientId = clientId;
          if (clientName !== undefined) updateData.clientName = clientName;
          const agent = agentId && agentId !== existing.agentId ? await findTeamMember(companyId, agentId) : null;
          if (agentId && agentId !== existing.agentId) {
            if (seesOwnLeadsOnly(context.authContext)) return formatResponse(false, null, "Only a manager can reassign an offer", 403);
            if (!agent) return formatResponse(false, null, "Agent not found", 404);
            updateData.agentId = agent.id;
            updateData.agentName = agent.name;
          }

          if (offerAmount !== undefined) {
            const amount = parseFloat(offerAmount);
              if (isNaN(amount) || amount <= 0) {
                return formatResponse(false, null, "Offer amount must be a positive number.", 400);
              }
              updateData.offerAmount = amount;
            }

            if (offerDate) {
              const date = new Date(offerDate);
              if (isNaN(date.getTime())) {
                return formatResponse(false, null, "Invalid offerDate format. Must be a valid date string.", 400);
              }
              updateData.offerDate = date;
            }

            if (closureDate !== undefined) {
              updateData.closureDate = closureDate ? new Date(closureDate) : null;
            }

            if (notes !== undefined) updateData.notes = notes;
            if (contractUrl !== undefined) updateData.contractUrl = contractUrl;

            if (status) {
              if (!VALID_STATUSES.includes(status)) {
                return formatResponse(false, null, `Invalid status. Must be one of: ${VALID_STATUSES.join(", ")}`, 400);
              }
              if (existing.leaseId && status !== existing.status) return formatResponse(false, null, "This application became a tenancy. End the lease instead", 409);
              updateData.status = status;
            }

            if (vehicleBusiness) {
              // Money is recorded as payments (/api/admin/automotive/deals/[offerId]/payments), never typed over.
              delete updateData.depositAmount;
              delete updateData.handoverCompletedAt;
              const { balance } = dealMoney({ ...existing, ...(updateData.offerAmount !== undefined ? { offerAmount: updateData.offerAmount } : {}), ...(updateData.tradeInValue !== undefined ? { tradeInValue: updateData.tradeInValue } : {}) });
              updateData.balanceDue = balance;
              if (updateData.propertyId && updateData.propertyId !== existing.propertyId && existing.status !== "Pending") {
                return formatResponse(false, null, "The vehicle cannot be changed on a deal that has been accepted. Cancel it and start another", 409);
              }
              if (existing.status === "Closed" && (offerAmount !== undefined || tradeInValue !== undefined) && (updateData.offerAmount ?? existing.offerAmount) !== existing.offerAmount) {
                return formatResponse(false, null, "The price of a completed sale cannot be changed", 409);
              }
            }

            if (Object.keys(updateData).length === 0) {
              return formatResponse(false, null, "No fields provided for update.", 400);
            }

            const decided = Boolean(status && status !== existing.status);
            const by = context.user?.name || context.user?.email;
            const events = [
              ...(decided && !vehicleBusiness ? [leadEvent("STATUS", `Marked ${status}`, { by })] : []),
              ...(agent ? [leadEvent("ASSIGNED", `Assigned to ${agent.name}`, { by })] : []),
            ];
            if (events.length) updateData.activity = { push: events };
            let updatedOffer;
            if (vehicleBusiness && company && decided) {
              const { status: _status, activity, closureDate: _closure, ...rest } = updateData;
              try {
                updatedOffer = await changeDealStatus(company, existing.id, status, { by, allowOutstanding: body.allowOutstanding === true }, rest);
              } catch (error) {
                if (error instanceof DealError) return formatResponse(false, null, error.message, error.status);
                throw error;
              }
              if (activity) updatedOffer = await prisma.offerContract.update({ where: { id: existing.id }, data: { activity } });
            } else {
              updatedOffer = await prisma.offerContract.update({ where: { id: existing.id }, data: updateData });
            }

            try {
              await cacheDel(`tenant:${companyId}:offers:*`);
              await cacheDel(`admin:offers:*`);
            } catch (e) { }

            if (company && agent) {
              notifyTeam({
                company, model: "offerContract", id: updatedOffer.id, key: `assigned-${agent.id}`, agentId: agent.id, onlyAgent: true,
                title: "An offer was assigned to you", message: `${updatedOffer.propertyName}, from ${updatedOffer.clientName}`,
              });
            }
            if (company && decided && isPropertyBusiness(company)) {
              await followOffer(company, updatedOffer, status);
              const listed = await prisma.marketplaceListings.findFirst({ where: { id: updatedOffer.propertyId, companyId }, select: { listingTransactionType: true, type: true } });
              const word = listed && isRental(listed) ? "application" : "offer";
              const text: Record<string, string> = {
                Accepted: `Good news: your ${word} for ${updatedOffer.propertyName} has been accepted. We will contact you about the next steps.`,
                Rejected: `Thank you for your interest in ${updatedOffer.propertyName}. We are unable to accept your ${word} this time.`,
                Closed: `Congratulations! The agreement for ${updatedOffer.propertyName} is complete.`,
              };
              if (text[status]) {
                afterwards((async () => {
                  const contact = updatedOffer.clientEmail || updatedOffer.clientPhone
                    ? { email: updatedOffer.clientEmail, phone: updatedOffer.clientPhone }
                    : await findCustomerContact(companyId, updatedOffer.clientId);
                  if (!contact.email && !contact.phone) return;
                  await tellCustomer({
                    company, model: "offerContract", id: updatedOffer.id, key: `${status}-${Date.now()}`, name: updatedOffer.clientName, ...contact,
                    subject: `Your ${word} for ${updatedOffer.propertyName}: ${status.toLowerCase()}`, text: text[status],
                  });
                })());
              }
            }

            return formatResponse(true, updatedOffer, "Offer updated successfully", 200);
          }

          async function handleDeleteOffer(_request: Request, context: HandlerContext) {
            const companyId = context.companyId;
            if (!companyId) {
              return formatResponse(false, null, "Tenant context is required.", 403);
            }

          const { offerId } = context.params || {};
          if (!isValidObjectId(offerId)) {
            return formatResponse(false, null, "Invalid offer ID.", 400);
          }

            const existing = await prisma.offerContract.findFirst({
              where: { id: offerId, companyId, ...visibleLeads(context, "offerContract") },
              select: { id: true, status: true, payments: true, depositAmount: true, leaseId: true },
            });
            if (!existing) {
              return formatResponse(false, null, "Offer not found.", 404);
            }
            if (leadKind(await findLeadCompany(companyId)) === "VEHICLE") {
              if (existing.status === "Closed" || existing.payments.length || Number(existing.depositAmount) > 0) return formatResponse(false, null, "A deal with a sale or payments is part of your records and cannot be deleted", 409);
              if (existing.status === "Accepted") return formatResponse(false, null, "Cancel this deal first, so the vehicle goes back on sale", 409);
            }

            if (existing.leaseId) return formatResponse(false, null, "This application became a tenancy and is part of your records", 409);

            await prisma.offerContract.delete({ where: { id: offerId } });

            try {
              await cacheDel(`tenant:${companyId}:offers:*`);
              await cacheDel(`admin:offers:*`);
            } catch (e) { }

          return formatResponse(true, null, "Offer deleted successfully.", 200);
        }

        const handlerOptions = { requireAuth: true, requireTenant: true, requireRateLimit: true };
        export const GET = withApiHandler(handleGetOffer, { ...handlerOptions, requiredPermissions: ["customers.view", "orders.view"], companyRecords: { offerId: "offerContract", propertyId: "marketplaceListings" } });
        export const PATCH = withApiHandler(handlePatchOffer, { ...handlerOptions, requiredPermissions: ["orders.process", "customers.edit"], companyRecords: { offerId: "offerContract", propertyId: "marketplaceListings" } });
        export const PUT = withApiHandler(handlePatchOffer, { ...handlerOptions, requiredPermissions: ["orders.process", "customers.edit"], companyRecords: { offerId: "offerContract", propertyId: "marketplaceListings" } });
        export const DELETE = withApiHandler(handleDeleteOffer, { ...handlerOptions, requiredPermissions: ["customers.delete", "orders.cancel"], companyRecords: { offerId: "offerContract", propertyId: "marketplaceListings" } });
