import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";
/**
 * app/api/ai/workforce/approvals/[id]/route.ts
 *
 * Resolve a pending approval (APPROVED or REJECTED) with feedback.
 */

import { NextRequest, NextResponse } from "next/server";
import prisma from "@/server/db/prismadb";
import { resolveAIAuth } from "@/lib/ai/authHelper";
import { AgentApprovalStatus, AgentTaskStatus } from "@/lib/ai/workforce/types";
import SendMail from "@/service/mailservice";

import { isValidObjectId } from "@/lib/auth/tenantScope";
import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";
import { superAdminAIService } from "@/lib/ai/superAdminService";

const payloadSchema = z.object({}).passthrough();
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const _clientIp = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  if (!rateLimit(`rl:ai:${_clientIp}`, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, error: "Too many requests. Please slow down." }, { status: 429 });
  }

  try {
    const auth = await resolveAIAuth(req);
    const { id } = await params;
    if (!isValidObjectId(id)) {
      return NextResponse.json({ success: false, message: "Invalid ID format" }, { status: 400 });
    }
    const parsedBody = await parseJsonBody(req, payloadSchema);
    if (!parsedBody.success) return parsedBody.response;
    const body = parsedBody.data as any;
    const { status, rejectionReason } = body;

    if (!status || ![AgentApprovalStatus.APPROVED, AgentApprovalStatus.REJECTED].includes(status)) {
      return NextResponse.json(
        { success: false, error: "Invalid status. Must be APPROVED or REJECTED." },
        { status: 400 },
      );
    }

    const approval = await prisma.aIAgentApproval.findUnique({
      where: { id },
      include: {
        task: true,
      },
    });

    if (!approval) {
      return NextResponse.json({ success: false, error: "Approval request not found" }, { status: 404 });
    }

    // Security check
    if (!approval.companyId && auth.role !== "SUPER_ADMIN") {
      return NextResponse.json(
        { success: false, error: "Super Admin privileges required for platform-level approvals." },
        { status: 403 },
      );
    }
    if (approval.companyId && approval.companyId !== auth.companyId && auth.role !== "SUPER_ADMIN") {
      return NextResponse.json({ success: false, error: "Unauthorized access to approval." }, { status: 403 });
    }

    if (approval.status !== AgentApprovalStatus.PENDING) {
      return NextResponse.json(
        { success: false, error: `Approval already resolved as ${approval.status}.` },
        { status: 409 },
      );
    }

    // Global Kill Switch Enforcement: block APPROVED live dispatches while AI is paused platform-wide
    if (status === AgentApprovalStatus.APPROVED) {
      const isGlobalKilled = await superAdminAIService.getGlobalKillSwitch().catch(() => false);
      if (isGlobalKilled) {
        return NextResponse.json(
          {
            success: false,
            error: "AI operations are temporarily paused platform-wide by Super Admin. Approval remains pending until resumed.",
          },
          { status: 503 },
        );
      }
    }

    // Atomic claim to prevent TOCTOU double-approval race conditions
    const reviewedAt = new Date();
    const claim = await prisma.aIAgentApproval.updateMany({
      where: {
        id,
        status: AgentApprovalStatus.PENDING,
      },
      data: {
        status,
        rejectionReason: status === AgentApprovalStatus.REJECTED ? rejectionReason : undefined,
        reviewedBy: auth.userId,
        reviewedAt,
      },
    });

    if (claim.count === 0) {
      return NextResponse.json(
        { success: false, error: "Approval was already resolved by another concurrent request." },
        { status: 409 },
      );
    }

    const updatedApproval = await prisma.aIAgentApproval.findUnique({
      where: { id },
    });

    // Automated Outbound & Mutation Dispatch on Approval (with Post-Write Reconciliation)
    let dispatchResult: {
      dispatched: boolean;
      channel?: string;
      recipient?: string;
      error?: string;
      reconciled?: boolean;
      outcomeState?: "COMPLETED" | "PARTIALLY_COMPLETED" | "FAILED" | "REJECTED";
      reconciliation?: Record<string, any>;
    } = {
      dispatched: false,
      outcomeState: status === AgentApprovalStatus.REJECTED ? "REJECTED" : undefined,
    };

    if (status === AgentApprovalStatus.APPROVED) {
      const proposed = (approval.proposedAction as any) || {};

      // 1. WhatsApp Outbound Outreach Dispatch (with Email Fallback)
      if (
        (approval.actionType === "OUTBOUND_PROSPECT_MESSAGE" || approval.actionType === "draftOutboundOutreach") &&
        proposed.channel === "WHATSAPP"
      ) {
        const phone = proposed.phone || proposed.recipient;
        const recipientName = proposed.contactName || proposed.businessName || "Merchant Partner";
        const companyName = proposed.businessName || "SalesmanPro";
        const messageBody = proposed.message || proposed.body || approval.description || approval.title;

        if (phone) {
          try {
            const { sendOutboundProspectWhatsApp } = await import("@/lib/whatsapp/outbound");
            console.log(`[WORKFORCE_OUTBOUND_DISPATCH] Dispatching approved WhatsApp HSM outreach to: ${phone}`);
            const waRes = await sendOutboundProspectWhatsApp({
              to: phone,
              businessName: companyName,
              contactName: recipientName,
              angle: proposed.angle,
              companyId: approval.companyId || undefined,
            });

            dispatchResult = {
              dispatched: true,
              channel: waRes.channel || "WHATSAPP",
              recipient: phone,
            };

            if (proposed.prospectId) {
              await prisma.growthProspect.update({
                where: { id: proposed.prospectId },
                data: {
                  outreachCount: { increment: 1 },
                  lastContactedAt: new Date(),
                  status: "CONTACTED",
                },
              }).catch(() => undefined);
            }
          } catch (waErr: any) {
            console.warn("[WORKFORCE_WHATSAPP_DISPATCH_FALLBACK] WhatsApp failed, attempting email fallback:", waErr?.message);
            const fallbackEmail = proposed.email || (typeof proposed.recipient === "string" && proposed.recipient.includes("@") ? proposed.recipient : null);
            if (fallbackEmail) {
              try {
                const emailRes = await EmailService.sendEmail({
                  tenantType: approval.companyId ? "STORE" : "PLATFORM",
                  companyId: approval.companyId || undefined,
                  category: "MARKETING",
                  billingCategory: "MARKETING",
                  template: "DIRECT_MESSAGE",
                  recipient: fallbackEmail,
                  data: {
                    subject: `Message from ${companyName}`,
                    headline: `Hello ${recipientName}`,
                    recipientName,
                    bodyText: messageBody,
                  },
                  async: false,
                });
                dispatchResult = {
                  dispatched: emailRes.success,
                  channel: "EMAIL_FALLBACK",
                  recipient: fallbackEmail,
                  ...(emailRes.error ? { error: emailRes.error } : {}),
                };
              } catch (mailErr: any) {
                dispatchResult = {
                  dispatched: false,
                  channel: "WHATSAPP",
                  recipient: phone,
                  error: `WhatsApp failed: ${waErr?.message}. Email fallback failed: ${mailErr?.message}`,
                };
              }
            } else {
              dispatchResult = {
                dispatched: false,
                channel: "WHATSAPP",
                recipient: phone,
                error: waErr?.message || "WhatsApp outreach dispatch failed",
              };
            }
          }
        }
      }

      // 2. Email Outbound Outreach Dispatch
      else if (
        approval.actionType === "OUTBOUND_PROSPECT_MESSAGE" ||
        approval.actionType === "draftOutboundOutreach" ||
        proposed.channel === "EMAIL" ||
        (typeof proposed.recipient === "string" && proposed.recipient.includes("@"))
      ) {
        const recipientEmail = proposed.recipient || proposed.email;
        const recipientName = proposed.contactName || proposed.businessName || "Merchant Partner";
        const companyName = proposed.businessName || "SalesmanPro";
        const messageBody = proposed.message || proposed.body || approval.description || approval.title;

        if (recipientEmail && typeof recipientEmail === "string" && recipientEmail.includes("@")) {
          try {
            console.log(`[WORKFORCE_OUTBOUND_DISPATCH] Dispatching approved outreach email to: ${recipientEmail}`);
            const emailRes = await EmailService.sendEmail({
              tenantType: approval.companyId ? "STORE" : "PLATFORM",
              companyId: approval.companyId || undefined,
              category: "MARKETING",
              billingCategory: "MARKETING",
              template: "DIRECT_MESSAGE",
              recipient: recipientEmail,
              data: {
                subject: proposed.subject || `Message from ${companyName}`,
                headline: `Hello ${recipientName}`,
                recipientName,
                bodyText: messageBody,
              },
              async: false,
            });

            dispatchResult = {
              dispatched: emailRes.success,
              channel: "EMAIL",
              recipient: recipientEmail,
              ...(emailRes.error ? { error: emailRes.error } : {}),
            };

            // If linked to a GrowthProspect, update outreach status
            if (proposed.prospectId) {
              await prisma.growthProspect.update({
                where: { id: proposed.prospectId },
                data: {
                  outreachCount: { increment: 1 },
                  lastContactedAt: new Date(),
                  status: "CONTACTED",
                },
              }).catch((prospectErr) => {
                console.warn("[WORKFORCE_PROSPECT_STATUS_UPDATE_WARN]", prospectErr);
              });
            }
          } catch (dispatchErr: any) {
            console.error("[WORKFORCE_OUTBOUND_DISPATCH_ERROR]", dispatchErr);
            dispatchResult = {
              dispatched: false,
              channel: "EMAIL",
              recipient: recipientEmail,
              error: dispatchErr.message || "Failed to dispatch email",
            };
          }
        }
      }

      // 3. Social Media Direct Publishing on Approval
      else if (approval.actionType === "PUBLISH_SOCIAL_POST" && proposed.postId) {
        const pubCompanyId = proposed.companyId || approval.companyId;
        if (pubCompanyId) {
          try {
            const { socialService } = await import("@/lib/social/socialService");
            console.log(`[WORKFORCE_SOCIAL_DISPATCH] Publishing approved post ${proposed.postId} for company ${pubCompanyId}`);
            await socialService.publishNow(pubCompanyId, proposed.postId);
            dispatchResult = {
              dispatched: true,
              channel: "SOCIAL",
              recipient: (proposed.platforms || ["FACEBOOK"]).join(", "),
            };
          } catch (socialErr: any) {
            console.error("[WORKFORCE_SOCIAL_DISPATCH_ERROR]", socialErr);
            dispatchResult = {
              dispatched: false,
              channel: "SOCIAL",
              error: socialErr.message || "Failed to publish social post",
            };
          }
        }
      }

      // 4. Advertising Campaign Launch on Approval
      else if (
        (approval.actionType === "LAUNCH_AD_CAMPAIGN" || approval.actionType === "BOOST_MARKETPLACE_LISTING") &&
        proposed.campaignId
      ) {
        try {
          const targetCampaignCompanyId = approval.companyId || (auth.role !== "SUPER_ADMIN" ? auth.companyId : undefined);
          const campaign = await prisma.adCampaign.findFirst({
            where: {
              id: proposed.campaignId,
              ...(targetCampaignCompanyId ? { companyId: targetCampaignCompanyId } : {}),
            },
            select: { id: true, companyId: true },
          });

          if (!campaign) {
            throw new Error("Ad campaign not found or does not belong to the authorized company tenant.");
          }

          await prisma.adCampaign.updateMany({
            where: {
              id: campaign.id,
              ...(targetCampaignCompanyId ? { companyId: targetCampaignCompanyId } : {}),
            },
            data: {
              status: "ACTIVE",
              approvalStatus: "APPROVED",
              reviewedBy: auth.userId,
            },
          });
          dispatchResult = {
            dispatched: true,
            channel: "AD_CAMPAIGN",
            recipient: `Campaign ID: ${proposed.campaignId}`,
          };
        } catch (adErr: any) {
          console.error("[WORKFORCE_AD_APPROVAL_ERROR]", adErr);
          dispatchResult = {
            dispatched: false,
            channel: "AD_CAMPAIGN",
            error: adErr.message || "Failed to activate ad campaign",
          };
        }
      }

      // 5. Appointment / Booking Confirmation on Approval
      else if (
        approval.actionType === "PROPOSE_APPOINTMENT_BOOKING" ||
        approval.actionType === "proposeAppointmentBooking"
      ) {
        const bookingCompanyId = proposed.companyId || approval.companyId || auth.companyId;
        if (bookingCompanyId) {
          try {
            const parsedDate = proposed.scheduledDateTime ? new Date(proposed.scheduledDateTime) : new Date();
            const safeDate = isNaN(parsedDate.getTime()) ? new Date() : parsedDate;
            const createdAppt = await prisma.appointment.create({
              data: {
                companyId: bookingCompanyId,
                service: proposed.serviceName || "Service Appointment",
                date: safeDate,
                status: "CONFIRMED",
              },
            });
            dispatchResult = {
              dispatched: true,
              channel: "BOOKING",
              recipient: `Appointment #${createdAppt.id.slice(-6).toUpperCase()} (${proposed.serviceName || "Service"})`,
            };
          } catch (bookingErr: any) {
            console.error("[WORKFORCE_BOOKING_APPROVAL_ERROR]", bookingErr);
            dispatchResult = {
              dispatched: false,
              channel: "BOOKING",
              error: bookingErr.message || "Failed to persist approved appointment",
            };
          }
        }
      }

      // 6. AI Email Broadcast Dispatch on Approval
      else if (
        approval.actionType === "SEND_AI_EMAIL_BROADCAST" ||
        approval.actionType === "sendAIEmailBroadcast"
      ) {
        try {
          const { EmailService } = await import("@/lib/email/emailService");
          const tenantType = approval.companyId ? "STORE" : "PLATFORM";
          const templateId =
            proposed.campaignType === "COMMUNICATION"
              ? "SYSTEM_COMMUNICATION"
              : "PROMOTIONAL_ANNOUNCEMENT";

          const recipients: string[] = Array.isArray(proposed.recipients) ? proposed.recipients : [];
          let dispatchedCount = 0;
          for (const email of recipients.slice(0, 500)) {
            await EmailService.sendEmail({
              tenantType,
              companyId: approval.companyId || undefined,
              template: templateId,
              recipient: email,
              data: {
                subject: proposed.subject || approval.title,
                headline: proposed.headline || proposed.subject || approval.title,
                badgeText: proposed.badgeText || "Announcement",
                highlightText: proposed.highlightText,
                bodyText: proposed.bodyText || approval.description || "",
                ctaLabel: proposed.ctaLabel,
                ctaUrl: proposed.ctaUrl,
                recipientName: email.split("@")[0],
              },
              async: true,
            });
            dispatchedCount++;
          }
          dispatchResult = {
            dispatched: dispatchedCount > 0,
            channel: "EMAIL_BROADCAST",
            recipient: `${dispatchedCount} recipient(s)`,
          };
        } catch (emailErr: any) {
          console.error("[WORKFORCE_EMAIL_BROADCAST_APPROVAL_ERROR]", emailErr);
          dispatchResult = {
            dispatched: false,
            channel: "EMAIL_BROADCAST",
            error: emailErr.message || "Failed to dispatch approved email broadcast",
          };
        }
      }

      // 7. Inventory Stock Adjustment on Approval
      else if (
        (approval.actionType === "ADJUST_INVENTORY_STOCK" || approval.actionType === "adjustInventoryStock") &&
        proposed.productId
      ) {
        const invCompanyId = proposed.companyId || approval.companyId || auth.companyId;
        if (invCompanyId) {
          try {
            const product = await prisma.product.findFirst({
              where: { id: proposed.productId, companyId: invCompanyId },
              select: { id: true, name: true, quantity: true },
            });
            if (!product) {
              throw new Error("Product not found in authorized store.");
            }
            const previousQuantity = product.quantity || 0;
            const nextQty =
              typeof proposed.newQuantity === "number"
                ? Math.max(0, proposed.newQuantity)
                : Math.max(0, previousQuantity + Number(proposed.deltaQuantity || 0));
            await prisma.product.update({
              where: { id: product.id },
              data: { quantity: nextQty, isAvailable: nextQty > 0 },
            });
            // Post-write database reconciliation check
            const verifiedProduct = await prisma.product.findFirst({
              where: { id: product.id, companyId: invCompanyId },
              select: { id: true, quantity: true, isAvailable: true },
            });
            const reconciled = verifiedProduct?.quantity === nextQty;
            dispatchResult = {
              dispatched: true,
              channel: "INVENTORY",
              recipient: `${product.name} -> ${nextQty} units`,
              reconciled,
              outcomeState: reconciled ? "COMPLETED" : "PARTIALLY_COMPLETED",
              reconciliation: {
                productId: product.id,
                previousQuantity,
                requestedQuantity: nextQty,
                verifiedQuantity: verifiedProduct?.quantity ?? null,
                reconciledAt: new Date().toISOString(),
              },
            };
          } catch (invErr: any) {
            dispatchResult = {
              dispatched: false,
              channel: "INVENTORY",
              error: invErr.message || "Failed to apply stock adjustment",
              reconciled: false,
              outcomeState: "FAILED",
            };
          }
        }
      }

      // 8. Purchase Order Creation on Approval (with line-item persistence & reconciliation)
      else if (
        approval.actionType === "CREATE_PURCHASE_ORDER" ||
        approval.actionType === "preparePurchaseOrder"
      ) {
        const poCompanyId = proposed.companyId || approval.companyId || auth.companyId;
        if (poCompanyId) {
          try {
            const poItems: any[] = Array.isArray(proposed.items) ? proposed.items : [];
            const subtotal = Number(proposed.estimatedSubtotal || 0);
            if (proposed.supplierId && /^[0-9a-fA-F]{24}$/.test(String(proposed.supplierId))) {
              const poNumber = `PO-AI-${Date.now().toString().slice(-6)}`;
              const lineItemsToCreate = poItems
                .filter((item) => item && (item.name || item.description || item.productName))
                .map((item) => {
                  const qty = Math.max(1, Number(item.quantityOrdered ?? item.orderQty ?? item.quantity ?? 1));
                  const unitCost = Math.max(0, Number(item.unitCost ?? item.estimatedUnitCost ?? 0));
                  const validProductId =
                    item.productId && /^[0-9a-fA-F]{24}$/.test(String(item.productId))
                      ? String(item.productId)
                      : undefined;
                  return {
                    description: String(item.description || item.name || item.productName).slice(0, 200),
                    quantityOrdered: qty,
                    unitCost,
                    totalCost: Number((qty * unitCost).toFixed(2)),
                    ...(validProductId ? { productId: validProductId } : {}),
                  };
                });

              const createdPo = await prisma.purchaseOrder.create({
                data: {
                  poNumber,
                  companyId: poCompanyId,
                  supplierId: String(proposed.supplierId),
                  status: "DRAFT",
                  subtotal,
                  totalAmount: subtotal,
                  notes: proposed.notes || "Approved AI restock purchase order",
                  approvedBy: auth.userId,
                  ...(lineItemsToCreate.length > 0 ? { items: { create: lineItemsToCreate } } : {}),
                },
                include: {
                  items: { select: { id: true } },
                },
              });
              const reconciled = createdPo.items.length === lineItemsToCreate.length;
              dispatchResult = {
                dispatched: true,
                channel: "PROCUREMENT",
                recipient: `PO #${createdPo.poNumber} (${createdPo.items.length} persisted line items)`,
                reconciled,
                outcomeState: reconciled ? "COMPLETED" : "PARTIALLY_COMPLETED",
                reconciliation: {
                  purchaseOrderId: createdPo.id,
                  poNumber: createdPo.poNumber,
                  requestedItems: lineItemsToCreate.length,
                  persistedItems: createdPo.items.length,
                  totalAmount: createdPo.totalAmount,
                  reconciledAt: new Date().toISOString(),
                },
              };
            } else {
              dispatchResult = {
                dispatched: true,
                channel: "PROCUREMENT",
                recipient: `Approved restock plan (${poItems.length} SKUs — assign supplier in Procurement)`,
                reconciled: true,
                outcomeState: "PARTIALLY_COMPLETED",
                reconciliation: {
                  requiresSupplierAssignment: true,
                  plannedSkuCount: poItems.length,
                },
              };
            }
          } catch (poErr: any) {
            dispatchResult = {
              dispatched: false,
              channel: "PROCUREMENT",
              error: poErr.message || "Failed to create purchase order",
              reconciled: false,
              outcomeState: "FAILED",
            };
          }
        }
      }
    }

    // Reconcile parent AIAgentTask status & outcome audit metadata AFTER dispatch completes
    if (approval.taskId) {
      const dispatchFailed = status === AgentApprovalStatus.APPROVED && dispatchResult.error;
      const resolvedTaskStatus =
        status === AgentApprovalStatus.REJECTED || dispatchFailed
          ? AgentTaskStatus.FAILED
          : AgentTaskStatus.COMPLETED;

      await prisma.aIAgentTask.update({
        where: { id: approval.taskId },
        data: {
          status: resolvedTaskStatus,
          failureReason:
            status === AgentApprovalStatus.REJECTED
              ? rejectionReason || "Action rejected by reviewer"
              : dispatchFailed
                ? dispatchResult.error
                : undefined,
          approvedBy: status === AgentApprovalStatus.APPROVED ? auth.userId : undefined,
          approvedAt: status === AgentApprovalStatus.APPROVED ? reviewedAt : undefined,
          completedAt: new Date(),
          output: {
            approvalStatus: status,
            outcomeState:
              dispatchResult.outcomeState ||
              (status === AgentApprovalStatus.REJECTED
                ? "REJECTED"
                : dispatchFailed
                  ? "FAILED"
                  : "COMPLETED"),
            dispatch: dispatchResult,
          } as any,
        },
      });
    }

    return NextResponse.json({
      success: true,
      approval: updatedApproval,
      dispatch: dispatchResult,
      message: `Action ${status.toLowerCase()} successfully.${dispatchResult.dispatched ? ` Dispatched outreach via ${dispatchResult.channel} to ${dispatchResult.recipient}.` : ""}`,
    });
  } catch (error: any) {
    console.error("[WORKFORCE_APPROVAL_RESOLVE_ERROR]", error);
    return NextResponse.json(
      { success: false, error: "Failed to resolve approval" },
      { status: error.statusCode || 500 },
    );
  }
}
