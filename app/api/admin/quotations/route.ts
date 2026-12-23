import { cacheDel } from "@/lib/cache";
import prisma from "@/server/db/prismadb";
import { formatResponse } from "@/lib/formatResponse";
import { QuotationStatus } from "@prisma/client";
import { generateDocumentNumber } from "@/lib/documents/numbering";
import { NextRequest } from "next/server";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { parseJsonBody, objectIdSchema } from "@/lib/api/parseBody";
import { z } from "zod";

    const quotationItemSchema = z.object({
      description: z.string().trim().optional(),
      quantity: z.coerce.number().int().min(1).default(1),
      unitPrice: z.coerce.number().min(0).default(0),
      taxRate: z.coerce.number().min(0).max(100).default(0),
      discount: z.coerce.number().min(0).max(100).default(0),
      productId: objectIdSchema.optional().nullable(),
      marketplaceListingId: objectIdSchema.optional().nullable(),
    });

    const createQuotationSchema = z.object({
      customerName: z.string().trim().optional().nullable(),
      customerEmail: z.string().trim().optional().nullable(),
      customerPhone: z.string().trim().optional().nullable(),
      clientId: objectIdSchema.optional().nullable(),
      consumerId: objectIdSchema.optional().nullable(),
      bookingId: objectIdSchema.optional().nullable(),
      jobCardId: objectIdSchema.optional().nullable(),
      expiryDate: z.string().min(1, "expiryDate is required"),
      notes: z.string().optional().nullable(),
      terms: z.string().optional().nullable(),
      currency: z.string().trim().default("KES"),
      items: z.array(quotationItemSchema).min(1, "Quotation must contain at least one line item"),
      status: z.nativeEnum(QuotationStatus).default("DRAFT"),
    });

    export const GET = withApiHandler(
      async (req: NextRequest, context) => {
        try {
          const targetCompanyId = context.companyId!;
          const { searchParams } = new URL(req.url);
          const filterStatus = searchParams.get("status");
          const searchKeyword = searchParams.get("search");
          const parsedPage = parseInt(searchParams.get("page") || "1", 10);
          const parsedLimit = parseInt(searchParams.get("limit") || "20", 10);
          const page = Math.max(1, Number.isFinite(parsedPage) ? parsedPage : 1);
          const limit = Math.min(Math.max(1, Number.isFinite(parsedLimit) ? parsedLimit : 20), 100);

          const where: any = { companyId: targetCompanyId };

          if (filterStatus && filterStatus !== "All") {
            where.status = filterStatus as QuotationStatus;
          }

          if (searchKeyword?.trim()) {
            where.OR = [
              { quotationNumber: { contains: searchKeyword.trim(), mode: "insensitive" } },
              { customerName: { contains: searchKeyword.trim(), mode: "insensitive" } },
              { customerEmail: { contains: searchKeyword.trim(), mode: "insensitive" } },
              { notes: { contains: searchKeyword.trim(), mode: "insensitive" } },
            ];
          }

          const [quotations, total] = await Promise.all([
            prisma.quotation.findMany({
              where,
              include: {
                items: true,
                consumer: {
                  include: { user: { select: { name: true, email: true, phone: true } } },
                },
                client: {
                  include: { user: { select: { name: true, email: true, phone: true } } },
                },
              },
              orderBy: { issueDate: "desc" },
              skip: (page - 1) * limit,
              take: limit,
            }),
            prisma.quotation.count({ where }),
          ]);

          const formatted = quotations.map((q) => ({
            id: q.id,
            quotationNumber: q.quotationNumber,
            customerName:
              q.customerName ||
              q.consumer?.user?.name ||
              q.client?.user?.name ||
              "Client",
            customerEmail:
              q.customerEmail ||
              q.consumer?.user?.email ||
              q.client?.user?.email ||
              null,
            customerPhone:
              q.customerPhone ||
              q.consumer?.user?.phone ||
              q.client?.user?.phone ||
              null,
            subtotal: q.subtotal,
            taxAmount: q.taxAmount,
            discountAmount: q.discountAmount,
            totalAmount: q.totalAmount,
            currency: q.currency,
            issueDate: q.issueDate.toISOString(),
            expiryDate: q.expiryDate.toISOString(),
            status: q.status,
            convertedInvoiceId: q.convertedInvoiceId,
            notes: q.notes,
            terms: q.terms,
            items: q.items,
          }));

          const [totalQuotedAgg, acceptedAgg] = await Promise.all([
            prisma.quotation.aggregate({ where: { companyId: targetCompanyId }, _sum: { totalAmount: true } }),
            prisma.quotation.aggregate({ where: { companyId: targetCompanyId, status: "ACCEPTED" }, _sum: { totalAmount: true } }),
          ]);

          return formatResponse(
            true,
            {
              quotations: formatted,
              pagination: {
                total,
                page,
                limit,
                totalPages: Math.ceil(total / limit),
              },
              metrics: {
                totalQuoted: totalQuotedAgg._sum.totalAmount || 0,
                totalAccepted: acceptedAgg._sum.totalAmount || 0,
              },
            },
            "Quotations fetched successfully",
            200
          );
        } catch (error: any) {
          console.error("Fetch quotations error:", error);
          return formatResponse(false, null, "Failed to fetch quotations", 500);
        }
      },
      { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["orders.view", "orders.create"], companyRecords: { productId: "product", marketplaceListingId: "marketplaceListings", clientId: "client", consumerId: "consumer", bookingId: "serviceBooking", jobCardId: "serviceJobCard" } }
);

      export const POST = withApiHandler(
        async (req: NextRequest, context) => {
          try {
            const targetCompanyId = context.companyId!;
            const parsed = await parseJsonBody(req, createQuotationSchema);
            if (!parsed.success) {
      return parsed.response;
    }

            const {
              customerName,
              customerEmail,
              customerPhone,
              clientId,
              consumerId,
              bookingId,
              jobCardId,
              expiryDate,
              notes,
              terms,
              currency,
              items,
              status,
            } = parsed.data;

            let subtotal = 0;
            let taxAmount = 0;
            let discountAmount = 0;

            const normalizedItems = items.map((it: any) => {
              const qty = parseInt(it.quantity || "1", 10);
              const unitPrice = parseFloat(it.unitPrice || "0");
              const taxRate = parseFloat(it.taxRate || "0");
              const discount = parseFloat(it.discount || "0");

              const lineGross = qty * unitPrice;
              const lineDiscount = lineGross * (discount / 100);
              const lineNet = lineGross - lineDiscount;
              const lineTax = lineNet * (taxRate / 100);
              const lineTotal = lineNet + lineTax;

              subtotal += lineNet;
              taxAmount += lineTax;
              discountAmount += lineDiscount;

              return {
                description: it.description || "Quotation item",
                quantity: qty,
                unitPrice,
                taxRate,
                discount,
                totalPrice: Math.round((lineTotal + Number.EPSILON) * 100) / 100,
                productId: it.productId || null,
                marketplaceListingId: it.marketplaceListingId || null,
              };
            });

            const totalAmount = Math.round((subtotal + taxAmount + Number.EPSILON) * 100) / 100;
            const quotationNumber = await generateDocumentNumber(targetCompanyId, "QUOTATION");

            const newQuotation = await prisma.quotation.create({
              data: {
                quotationNumber,
                companyId: targetCompanyId,
                customerName: customerName || null,
                customerEmail: customerEmail || null,
                customerPhone: customerPhone || null,
                clientId: clientId || null,
                consumerId: consumerId || null,
                bookingId: bookingId || null,
                jobCardId: jobCardId || null,
                subtotal: Math.round((subtotal + Number.EPSILON) * 100) / 100,
                taxAmount: Math.round((taxAmount + Number.EPSILON) * 100) / 100,
                discountAmount: Math.round((discountAmount + Number.EPSILON) * 100) / 100,
                totalAmount,
                currency,
                issueDate: new Date(),
                expiryDate: new Date(expiryDate),
                status: status as QuotationStatus,
                notes: notes || null,
                terms: terms || "Standard estimate terms apply. Valid for 30 days.",
                items: {
                  create: normalizedItems,
                },
              },
              include: {
                items: true,
              },
            });

            try {
              await cacheDel(`tenant:${targetCompanyId}:quotations:*`);
            } catch (e) { }

            return formatResponse(true, newQuotation, "Quotation created successfully", 201);
    } catch (error: any) {
      console.error("Create quotation error:", error);
      return formatResponse(false, null, "Failed to create quotation", 500);
    }
  },
  { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["orders.create"], companyRecords: { productId: "product", marketplaceListingId: "marketplaceListings", clientId: "client", consumerId: "consumer", bookingId: "serviceBooking", jobCardId: "serviceJobCard" } }
);
