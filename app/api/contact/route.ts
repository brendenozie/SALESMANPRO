import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { rateLimit, TIER_LIMITS } from "@/lib/rate-limit";

const ContactSchema = z.object({
  name: z.string().min(2, "Name must be at least 2 characters").max(100),
  email: z.string().email("Invalid email address"),
  inquiryType: z.string().default("General Inquiry"),
  message: z.string().min(5, "Message must be at least 5 characters").max(5000),
});

export async function POST(req: NextRequest) {
  const _ip = (req.headers.get("x-forwarded-for") ?? "127.0.0.1").split(",")[0].trim();
  if (!rateLimit(_ip, TIER_LIMITS.standard.limit, TIER_LIMITS.standard.windowMs)) {
    return NextResponse.json({ success: false, message: "Too many requests" }, { status: 429 });
  }

  try {
    const body = await req.json();
    const result = ContactSchema.safeParse(body);

    if (!result.success) {
      return NextResponse.json(
        { success: false, error: result.error.errors[0]?.message || "Validation failed" },
        { status: 400 }
      );
    }

    const { name, email, inquiryType, message } = result.data;

    // Log the contact inquiry for support / CRM triage
    console.log(`[Contact Inquiry] Type: ${inquiryType} | From: ${name} <${email}> | Message length: ${message.length}`);

    return NextResponse.json(
      {
        success: true,
        message: "Your message has been received. Our team will review your inquiry within 24 hours.",
      },
      { status: 200 }
    );
  } catch (error: any) {
    console.error("[Contact API Error]:", error);
    return NextResponse.json(
      { success: false, error: "Unable to process inquiry. Please try again." },
      { status: 500 }
    );
  }
}

