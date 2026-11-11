import { google } from '@ai-sdk/google';
import { streamText } from 'ai';
import { resolveAIAuth } from '@/lib/ai/authHelper';
import { NextResponse } from 'next/server';

export const maxDuration = 30;

export async function POST(req: Request) {
  try {
    const auth = await resolveAIAuth(req);
    const { messages } = await req.json();

    if (!messages || !Array.isArray(messages)) {
      return NextResponse.json({ error: "Invalid messages payload" }, { status: 400 });
    }

    const result = await streamText({
      model: google('gemini-1.5-pro'),
      messages,
    });

    return result.toTextStreamResponse();
  } catch (error: any) {
    return NextResponse.json(
      { error: error.message || "Unauthorized" },
      { status: error.statusCode || 401 }
    );
  }
}