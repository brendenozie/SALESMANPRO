import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { z } from "zod";
import { authOptions } from "@/lib/auth";
import prisma from "@/server/db/prismadb";
import { findGym } from "@/lib/fitness/publicFitness";
import { notifyFitnessTeam } from "@/lib/fitness/notifications";
import { failed, limited, refuse } from "@/lib/fitness/siteRequest";

const schema = z.object({
  name: z.string().trim().min(1, "Enter your name").max(120),
  email: z.string().trim().email("Enter a valid email").max(200).optional().or(z.literal("")).nullable(),
  phone: z.string().trim().max(30).optional().nullable(),
  interest: z.string().trim().max(120).optional().nullable(),
  notes: z.string().trim().max(3000).optional().nullable(),
  // Only a bot fills this in.
  website: z.string().max(200).optional(),
});

/** A question or a request for a visit. Saved with the gym's other enquiries, and the team is told. */
export async function POST(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const tooMany = limited(request);
  if (tooMany) return tooMany;
  try {
    const parsed = schema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) return refuse(parsed.error.errors[0]?.message || "Check the form and try again");
    const { name, email, phone, interest, notes, website } = parsed.data;
    if (!phone && !email) return refuse("Please provide a phone number or email address");
    const gym = await findGym((await params).slug);
    if (!gym) return refuse("Gym not found", 404);
    const thanks = NextResponse.json({ success: true, data: null, message: "Thank you. The gym will be in touch." }, { status: 201 });
    if (website) return thanks;
    const user = (await getServerSession(authOptions).catch(() => null))?.user as { id?: string } | undefined;
    const inquiry = await prisma.inquiry.create({
      data: { companyId: gym.id, clientId: user?.id || null, clientName: name, clientEmail: email || "", clientPhone: phone || null, propertyName: interest || null, message: notes || interest || "Please contact me about the gym.", kind: "ENQUIRY", activity: [] },
    });
    void notifyFitnessTeam({ companyId: gym.id, page: "inquiries", id: inquiry.id, eventType: "CUSTOMER_MESSAGE", title: `New enquiry from ${name}`, message: `${interest ? `${interest}: ` : ""}${inquiry.message}`, key: `inquiry:${inquiry.id}:new` });
    return thanks;
  } catch (error) {
    return failed(error, "[GYM_ENQUIRY]");
  }
}
