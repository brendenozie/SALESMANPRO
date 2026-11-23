/**
 * lib/crm/leadConversionService.ts
 *
 * Transactional, Safe, Destination-Aware Lead Conversion Engine.
 *
 * Clearly separates:
 * 1. PLATFORM Conversion (SalesmanPro Acquisition CRM):
 *    Creates or links an existing SalesmanPro User, optionally provisions a Company/Store
 *    with the selected business vertical & onboarding flow, prevents duplicate accounts,
 *    pauses active acquisition campaigns, preserves full lead history, and links records.
 *
 * 2. STORE Conversion (Store-Level CRM):
 *    Inspects the store's actual vertical/category and converts into the appropriate
 *    vertical entity (Customer/Consumer, Service Booking Client, Student/Parent Applicant,
 *    Clinic Patient Inquiry with privacy guard, Property Buyer/Tenant Inquiry, Project Client).
 */

import prisma from "@/server/db/prismadb";
import bcrypt from "bcryptjs";
import crypto from "crypto";
import { cacheDel } from "@/lib/cache";
import { CrmScope, getStoreConversionDestinations } from "./constants";
import { LeadService } from "./leadService";

export interface PlatformConvertInput {
  leadId: string;
  companyId: string; // Ghuba Platform Company ID
  actorUserId: string;
  actorName?: string;
  destination:
    | "PLATFORM_STORE_OWNER"
    | "PLATFORM_USER"
    | "PLATFORM_SCHOOL_ADMIN"
    | "PLATFORM_SERVICE_PROVIDER"
    | "PLATFORM_ENTERPRISE"
    | "PLATFORM_EXISTING_USER";
  email?: string;
  name?: string;
  phone?: string;
  businessName?: string;
  businessVertical?: string; // e.g., "E-commerce", "School Management", "Service Provider"
  storeSlug?: string;
  associateExistingUserId?: string;
  notes?: string;
}

export interface StoreConvertInput {
  leadId: string;
  companyId: string;
  actorUserId: string;
  actorName?: string;
  destination: string; // e.g., STORE_CUSTOMER, STORE_BOOKING_CLIENT, STORE_STUDENT_APPLICANT, STORE_PATIENT_INQUIRY, STORE_PROPERTY_INQUIRY
  email?: string;
  name?: string;
  phone?: string;
  notes?: string;
  bio?: string;
}

function generateSlug(base: string): string {
  const clean = base
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 32);
  const suffix = crypto.randomBytes(2).toString("hex");
  return `${clean || "store"}-${suffix}`;
}

export class LeadConversionService {
  /**
   * Convert a SalesmanPro Platform Acquisition Lead into a real User + optional Company/Store.
   */
  static async convertPlatformLead(input: PlatformConvertInput) {
    const lead = await prisma.lead.findFirst({
      where: {
        id: input.leadId,
        companyId: input.companyId,
        crmScope: "PLATFORM",
      },
    });

    if (!lead) {
      throw new Error("Platform lead not found");
    }

    if (lead.convertedAt && lead.convertedUserId) {
      throw new Error(
        `Lead has already been converted (linked user ID: ${lead.convertedUserId}). Duplicate conversion prevented.`
      );
    }

    const targetEmail = (input.email || lead.email || "").trim().toLowerCase();
    const targetName = (input.name || lead.contactName || lead.name || "Business Owner").trim();
    const targetPhone = (input.phone || lead.phone || "").trim() || null;
    const targetBusinessName = (
      input.businessName ||
      lead.businessName ||
      `${targetName}'s Business`
    ).trim();

    if (!targetEmail || !targetEmail.includes("@")) {
      throw new Error("A valid email address is required to convert a platform lead.");
    }

    // Check for existing user to prevent duplicate account creation
    const existingUser = input.associateExistingUserId
      ? await prisma.user.findUnique({ where: { id: input.associateExistingUserId } })
      : await prisma.user.findUnique({ where: { email: targetEmail } });

    const needsCompany =
      input.destination !== "PLATFORM_USER" && input.destination !== "PLATFORM_EXISTING_USER";

    let desiredSlug = input.storeSlug
      ? input.storeSlug.toLowerCase().replace(/[^a-z0-9-]/g, "")
      : generateSlug(targetBusinessName);

    if (needsCompany) {
      const slugTaken = await prisma.company.findUnique({ where: { slug: desiredSlug } });
      if (slugTaken) {
        desiredSlug = generateSlug(targetBusinessName);
      }
    }

    // Generate secure temporary random password if creating a brand new user
    const tempPassword = crypto.randomBytes(12).toString("base64url");
    const hashedPassword = await bcrypt.hash(tempPassword, 10);

    const result = await prisma.$transaction(async (tx) => {
      let user = existingUser;
      let createdNewUser = false;

      if (!user) {
        user = await tx.user.create({
          data: {
            name: targetName,
            email: targetEmail,
            phone: targetPhone,
            password: hashedPassword,
            role: "ADMIN",
            status: "ACTIVE",
          },
        });
        createdNewUser = true;
      }

      let company: { id: string; name: string; slug: string } | null = null;
      let createdNewCompany = false;

      if (needsCompany) {
        const category =
          input.businessVertical ||
          lead.businessType ||
          (input.destination === "PLATFORM_SCHOOL_ADMIN"
            ? "School Management"
            : input.destination === "PLATFORM_SERVICE_PROVIDER"
              ? "Service Provider"
              : "E-commerce");

        company = await tx.company.create({
          data: {
            name: targetBusinessName,
            slug: desiredSlug,
            contactEmail: targetEmail,
            contactPhone: targetPhone,
            category,
            site: category,
            userId: user.id,
            storeOrigin: "SALESMANPRO",
            hasWebsite: false,
          },
          select: { id: true, name: true, slug: true },
        });
        createdNewCompany = true;

        // Link companyId onto user if they don't already have one
        if (!user.companyId) {
          await tx.user.update({
            where: { id: user.id },
            data: { companyId: company.id },
          });
        }
      } else if (user.companyId) {
        company = await tx.company.findUnique({
          where: { id: user.companyId },
          select: { id: true, name: true, slug: true },
        });
      }

      // Preserve the original lead record and attach authoritative conversion links
      const updatedLead = await tx.lead.update({
        where: { id: lead.id },
        data: {
          stage: "converted",
          email: targetEmail,
          name: targetName,
          businessName: targetBusinessName,
          businessType: input.businessVertical || lead.businessType || null,
          convertedAt: new Date(),
          convertedByUserId: input.actorUserId,
          conversionDestination: input.destination,
          convertedUserId: user.id,
          convertedCompanyId: company?.id || null,
          convertedStoreSlug: company?.slug || null,
          convertedEntityType: company ? "COMPANY" : "USER",
          convertedEntityId: company?.id || user.id,
          onboardingStatus: "IN_PROGRESS",
          leadScore: 100,
          scoreTier: "HIGH_INTENT",
          lastActivityAt: new Date(),
        },
      });

      // Pause all active acquisition campaign enrollments for this lead immediately
      await tx.campaignEnrollment.updateMany({
        where: { leadId: lead.id, status: "ACTIVE" },
        data: {
          status: "CONVERTED",
          exitedReason: `Converted to ${input.destination}`,
        },
      });

      // Log conversion activity in timeline
      await tx.leadActivity.create({
        data: {
          companyId: input.companyId,
          leadId: lead.id,
          crmScope: "PLATFORM",
          type: "CONVERTED",
          title: `Converted to ${input.destination.replace(/_/g, " ")}`,
          description: [
            createdNewUser ? `Created new user account (${targetEmail}).` : `Linked existing user account (${targetEmail}).`,
            createdNewCompany && company ? `Provisioned workspace "${company.name}" (/${company.slug}).` : "",
            input.notes ? `Notes: ${input.notes}` : "",
          ]
            .filter(Boolean)
            .join(" "),
          channel: "SYSTEM",
          actorUserId: input.actorUserId,
          actorName: input.actorName || "Super Admin",
          metadata: {
            destination: input.destination,
            userId: user.id,
            companyId: company?.id || null,
            storeSlug: company?.slug || null,
            createdNewUser,
            createdNewCompany,
          },
        },
      });

      // Create onboarding follow-up task automatically
      await tx.leadTask.create({
        data: {
          companyId: input.companyId,
          leadId: lead.id,
          crmScope: "PLATFORM",
          title: `Complete onboarding for ${targetBusinessName}`,
          description: `Guide ${targetName} (${targetEmail}) through workspace setup, catalog/services, and payment configuration.`,
          type: "ONBOARDING",
          status: "OPEN",
          priority: "HIGH",
          dueAt: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000),
          assignedToUserId: input.actorUserId,
          createdByUserId: input.actorUserId,
        },
      });

      return {
        lead: updatedLead,
        user: { id: user.id, name: user.name, email: user.email, role: user.role },
        company,
        createdNewUser,
        createdNewCompany,
        onboardingPath: company ? `/admin/${company.slug}` : "/signin",
      };
    });

    await LeadService.invalidateCache(input.companyId);
    return result;
  }

  /**
   * Convert a Store-Level CRM Lead into the appropriate vertical-specific store entity.
   */
  static async convertStoreLead(input: StoreConvertInput) {
    const [lead, storeCompany] = await Promise.all([
      prisma.lead.findFirst({
        where: {
          id: input.leadId,
          companyId: input.companyId,
          crmScope: { not: "PLATFORM" },
        },
      }),
      prisma.company.findUnique({
        where: { id: input.companyId },
        select: { id: true, name: true, slug: true, category: true, site: true },
      }),
    ]);

    if (!lead) {
      throw new Error("Store lead not found in your workspace");
    }
    if (!storeCompany) {
      throw new Error("Store company not found");
    }
    if (lead.convertedAt && lead.convertedConsumerId) {
      throw new Error("This store lead has already been converted.");
    }

    const allowedDestinations = getStoreConversionDestinations(
      storeCompany.category,
      storeCompany.site
    );
    const matchedDest =
      allowedDestinations.find((d) => d.key === input.destination) || allowedDestinations[0];

    const targetEmail = (input.email || lead.email || "").trim().toLowerCase();
    const targetName = (input.name || lead.contactName || lead.name || "Customer").trim();
    const targetPhone = (input.phone || lead.phone || "").trim() || null;

    if (!targetEmail || !targetEmail.includes("@")) {
      throw new Error("A valid email address is required to create a linked customer profile.");
    }

    const existingUser = await prisma.user.findUnique({
      where: { email: targetEmail },
      include: {
        consumerProfile: {
          where: { companyId: input.companyId },
        },
      },
    });

    const tempPassword = crypto.randomBytes(12).toString("base64url");
    const hashedPassword = await bcrypt.hash(tempPassword, 10);
    const loginCode = Math.floor(100000 + Math.random() * 900000).toString();

    const safeNotes =
      matchedDest.entityType === "PATIENT_INQUIRY"
        ? `Converted from Clinic Inquiry Lead (${lead.id}). Clinical details managed in authorized patient portal.`
        : input.notes || `Converted from Store Lead (${lead.id}) as ${matchedDest.label}`;

    const result = await prisma.$transaction(async (tx) => {
      let consumerProfile: any = existingUser?.consumerProfile?.[0] || null;
      let userId = existingUser?.id;

      if (!existingUser) {
        const newUser = await tx.user.create({
          data: {
            name: targetName,
            email: targetEmail,
            phone: targetPhone,
            password: hashedPassword,
            role: "USER",
            companyId: input.companyId,
            consumerProfile: {
              create: {
                companyId: input.companyId,
                loginCode,
                bio: input.bio || null,
                notes: safeNotes,
                membershipStatus: "ACTIVE",
              },
            },
          },
          include: {
            consumerProfile: { include: { user: { select: { id: true, name: true, email: true, phone: true } } } },
          },
        });
        userId = newUser.id;
        consumerProfile = newUser.consumerProfile[0];
      } else if (!consumerProfile) {
        consumerProfile = await tx.consumer.create({
          data: {
            userId: existingUser.id,
            companyId: input.companyId,
            loginCode,
            bio: input.bio || null,
            notes: safeNotes,
            membershipStatus: "ACTIVE",
          },
          include: {
            user: { select: { id: true, name: true, email: true, phone: true } },
          },
        });
      }

      const updatedLead = await tx.lead.update({
        where: { id: lead.id },
        data: {
          stage: "converted",
          email: targetEmail,
          name: targetName,
          convertedAt: new Date(),
          convertedByUserId: input.actorUserId,
          conversionDestination: matchedDest.key,
          convertedUserId: userId || null,
          convertedConsumerId: consumerProfile.id,
          convertedEntityType: matchedDest.entityType,
          convertedEntityId: consumerProfile.id,
          onboardingStatus: "COMPLETED",
          leadScore: 100,
          scoreTier: "HIGH_INTENT",
          lastActivityAt: new Date(),
        },
      });

      await tx.campaignEnrollment.updateMany({
        where: { leadId: lead.id, status: "ACTIVE" },
        data: {
          status: "CONVERTED",
          exitedReason: `Converted to ${matchedDest.label}`,
        },
      });

      await tx.leadActivity.create({
        data: {
          companyId: input.companyId,
          leadId: lead.id,
          crmScope: "STORE",
          type: "CONVERTED",
          title: `Converted to ${matchedDest.label}`,
          description: `Linked to ${matchedDest.entityType} record (${consumerProfile.id}) for ${storeCompany.name}.`,
          channel: "SYSTEM",
          actorUserId: input.actorUserId,
          actorName: input.actorName || "Store Admin",
          metadata: {
            destination: matchedDest.key,
            entityType: matchedDest.entityType,
            consumerId: consumerProfile.id,
            storeCategory: storeCompany.category,
          },
        },
      });

      return {
        lead: updatedLead,
        consumer: consumerProfile,
        destination: matchedDest,
      };
    });

    await LeadService.invalidateCache(input.companyId);
    try {
      await cacheDel(`tenant:${input.companyId}:consumers:*`);
      await cacheDel(`admin:consumers:*`);
    } catch {}

    return result;
  }
}
