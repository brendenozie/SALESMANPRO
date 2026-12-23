/**
 * app/api/admin/leads/import/route.ts
 *
 * High-performance, multi-format bulk lead import endpoint.
 * Supports CSV, TSV, and JSON formats with automatic header mapping,
 * international and Kenyan phone normalization, and strict companyId isolation.
 */

import { formatResponse } from "@/lib/formatResponse";
import prisma from "@/server/db/prismadb";
import { cacheDel } from "@/lib/cache";
import { NextRequest, NextResponse } from "next/server";
import { withApiHandler } from "@/lib/hooks/withApiHandler";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
    export const POST = withApiHandler(
      async (req: NextRequest, context) => {
        try {
          const contentType = req.headers.get("content-type") || "";
          let fileText = "";
          let requestedCompanyId = "";

            if (contentType.includes("multipart/form-data")) {
              const formData = await req.formData();
              const file = formData.get("file") as File;
              requestedCompanyId = (formData.get("companyId") as string) || "";

                if (!file) {
                  return NextResponse.json({ error: "No file uploaded" }, { status: 400 });
                }

                fileText = await file.text();
              } else if (contentType.includes("application/json")) {
                const parsed_body = await parseJsonBody(req, portalPayloadSchema);
                if (!parsed_body.success) return parsed_body.response;
                const body = parsed_body.data as any;
                requestedCompanyId = typeof body?.companyId === "string" ? body.companyId : "";
                const role = (context.user?.role || "").toUpperCase();
                if (requestedCompanyId && requestedCompanyId !== context.companyId && role !== "SUPER_ADMIN") {
                  return NextResponse.json({ error: "Forbidden: Cross-tenant import denied" }, { status: 403 });
                }
                const effectiveCompanyId = role === "SUPER_ADMIN" && requestedCompanyId ? requestedCompanyId : context.companyId!;
                if (Array.isArray(body?.leads)) {
                  return processLeadsArray(body.leads, effectiveCompanyId);
                }
                fileText = body?.content || "";
              } else {
                fileText = await req.text();
              }

                const role = (context.user?.role || "").toUpperCase();
                if (requestedCompanyId && requestedCompanyId !== context.companyId && role !== "SUPER_ADMIN") {
                  return NextResponse.json({ error: "Forbidden: Cross-tenant import denied" }, { status: 403 });
                }
              const companyId = role === "SUPER_ADMIN" && requestedCompanyId ? requestedCompanyId : context.companyId!;

              if (!companyId) {
                return NextResponse.json({ error: "Company ID is required" }, { status: 400 });
              }

              let records: any[] = [];

                  // Detect JSON vs CSV
                  const trimmed = fileText.trim();
                  if (trimmed.startsWith("[") || trimmed.startsWith("{")) {
                    try {
                      const parsed = JSON.parse(trimmed);
                      records = Array.isArray(parsed) ? parsed : [parsed];
                    } catch {
                      records = parseCsv(trimmed);
                    }
                  } else {
                    records = parseCsv(trimmed);
                  }

                  if (!records || records.length === 0) {
                    return NextResponse.json(
                      { error: "No valid lead records found in the uploaded file" },
                      { status: 400 }
                    );
                  }

                  return await processLeadsArray(records, companyId);
                } catch (error: any) {
                  console.error("[LEAD_IMPORT_ERROR]", error);
                  return NextResponse.json(
        { error: "Failed to process lead import" },
                    { status: 500 }
                  );
                }
              },
              { requireAuth: true, requireTenant: true, requireRateLimit: true, requiredPermissions: ["customers.create"] }
);

async function processLeadsArray(rawLeads: any[], companyId: string) {
  let created = 0;
  let updated = 0;
  let skipped = 0;
  const errors: string[] = [];

  for (let i = 0; i < rawLeads.length; i++) {
    const raw = rawLeads[i];
    const phone = normalizePhone(
      raw.phone ||
      raw.phoneNumber ||
      raw.mobile ||
      raw.telephone ||
      raw.contact ||
      raw.msisdn
    );

    if (!phone) {
      skipped++;
      if (errors.length < 5) {
        errors.push(`Row ${i + 1}: Invalid or missing phone number`);
      }
      continue;
    }

    const name = (
      raw.name ||
      raw.fullName ||
      `${raw.firstName || ""} ${raw.lastName || ""}`.trim() ||
      ""
    ).trim();

    const email = raw.email ? String(raw.email).trim().toLowerCase() : null;
    const city = raw.city || raw.location || raw.town || null;
    const businessType = raw.businessType || raw.category || raw.business || null;
    const rawChannel = (raw.preferredChannel || raw.channel || "WHATSAPP").toUpperCase();
    const preferredChannel = ["WHATSAPP", "SMS", "EMAIL", "OMNICHANNEL"].includes(rawChannel)
      ? rawChannel
      : "WHATSAPP";
    const tag = raw.tag || raw.tags || null;
    const stage = (raw.stage || "cold").toLowerCase();

    try {
      const existing = await prisma.lead.findUnique({
        where: { phone },
        select: { id: true, companyId: true },
      });

      if (existing) {
        if (existing.companyId && existing.companyId !== companyId) {
          skipped++;
          if (errors.length < 5) {
            errors.push(`Row ${i + 1} (${phone}): Lead belongs to another tenant`);
          }
          continue;
        }
        await prisma.lead.update({
          where: { id: existing.id },
          data: {
            name: name || undefined,
            email: email || undefined,
            city: city || undefined,
            businessType: businessType || undefined,
            preferredChannel,
            tag: tag || undefined,
            companyId,
          },
        });
        updated++;
      } else {
        await prisma.lead.create({
          data: {
            phone,
            name: name || null,
            email,
            city,
            businessType,
            preferredChannel,
            consentStatus: "OPTED_IN",
            consentSource: "BULK_IMPORT",
            stage,
            tag,
            companyId,
          },
        });
        created++;
      }
    } catch (err: any) {
      skipped++;
      if (errors.length < 5) {
        errors.push(`Row ${i + 1} (${phone}): ${err.message || "Database insert error"}`);
      }
    }
  }

  try {
    await cacheDel(`tenant:${companyId}:leads:*`);
    await cacheDel(`admin:leads:*`);
  } catch (e) {
    // silent
  }

  return formatResponse(
    true,
    {
      total: rawLeads.length,
      created,
      updated,
      skipped,
      errors: errors.slice(0, 5),
    },
    `Import completed: ${created} created, ${updated} updated, ${skipped} skipped.`,
    200
  );
}

// =========================================================================
// CSV / TSV ROBUST PARSER
// =========================================================================
function parseCsv(text: string): any[] {
  const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) return [];

  // Determine delimiter: comma, tab, or semicolon
  const headerLine = lines[0];
  const delimiter = headerLine.includes("\t")
    ? "\t"
    : headerLine.includes(";")
      ? ";"
      : ",";

  const headers = splitCsvRow(headerLine, delimiter).map((h) =>
    h.trim().toLowerCase().replace(/[^a-z0-9]/g, "")
  );

  const results: any[] = [];

  for (let i = 1; i < lines.length; i++) {
    const rawCells = splitCsvRow(lines[i], delimiter);
    if (rawCells.length === 0 || (rawCells.length === 1 && !rawCells[0].trim())) {
      continue;
    }

    const rowObj: Record<string, string> = {};
    headers.forEach((header, index) => {
      const val = rawCells[index] !== undefined ? rawCells[index].trim() : "";
      if (header.includes("name")) rowObj.name = rowObj.name || val;
      if (header.includes("phone") || header.includes("mobile") || header.includes("tel") || header.includes("contact")) {
        rowObj.phone = rowObj.phone || val;
      }
      if (header.includes("mail")) rowObj.email = rowObj.email || val;
      if (header.includes("city") || header.includes("town") || header.includes("loc")) rowObj.city = rowObj.city || val;
      if (header.includes("business") || header.includes("category")) rowObj.businessType = rowObj.businessType || val;
      if (header.includes("channel")) rowObj.preferredChannel = rowObj.preferredChannel || val;
      if (header.includes("stage")) rowObj.stage = rowObj.stage || val;
      if (header.includes("tag")) rowObj.tag = rowObj.tag || val;
    });

    if (rowObj.phone || rowObj.name) {
      results.push(rowObj);
    }
  }

  return results;
}

function splitCsvRow(rowText: string, delimiter: string): string[] {
  const cells: string[] = [];
  let current = "";
  let insideQuotes = false;

  for (let i = 0; i < rowText.length; i++) {
    const char = rowText[i];
    if (char === '"') {
      if (insideQuotes && rowText[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        insideQuotes = !insideQuotes;
      }
    } else if (char === delimiter && !insideQuotes) {
      cells.push(current);
      current = "";
    } else {
      current += char;
    }
  }
  cells.push(current);
  return cells;
}

// =========================================================================
// PHONE NORMALIZER (Kenyan + International E.164)
// =========================================================================
function normalizePhone(raw?: any): string | null {
  if (!raw) return null;
  let p = String(raw).trim().replace(/[^\d+]/g, "");

  // Kenyan numbers
  if (p.startsWith("07") || p.startsWith("01")) {
    p = "+254" + p.slice(1);
  } else if (p.startsWith("7") && p.length === 9) {
    p = "+254" + p;
  } else if (p.startsWith("1") && p.length === 9) {
    p = "+254" + p;
  } else if (p.startsWith("254") && !p.startsWith("+")) {
    p = "+" + p;
  }

  // International numbers
  if (p.startsWith("+")) {
    const digitsOnly = p.replace(/\D/g, "");
    if (digitsOnly.length >= 8 && digitsOnly.length <= 15) {
      return p;
    }
  }

  // Bare international without +
  if (!p.startsWith("+") && p.length >= 10 && p.length <= 15) {
    return "+" + p;
  }

  return null;
}
