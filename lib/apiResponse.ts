// ---------------------------
// DYNAMIC MULTI-TENANT CORS & RESPONSE UTILITIES
// ---------------------------

import { NextResponse } from "next/server";
import { getCorsHeaders } from "@/lib/cors";

  function withCors(json: any, status = 200, extraHeaders: Record<string, string> = {}, req?: Request) {
    return new NextResponse(JSON.stringify(json), {
      status,
      headers: {
        "Content-Type": "application/json",
        ...getCorsHeaders(req),
        ...extraHeaders,
      },
    });
  }

  // ---------------------------
  // OPTIONS (PRE-FLIGHT)
  // ---------------------------
    export function OPTIONS(req?: Request) {
      return new NextResponse(null, {
        status: 204,
        headers: getCorsHeaders(req),
      });
    }

      export function jsonResponse(data: any, status = 200, extraHeaders: Record<string, string> = {}, req?: Request) {
        return withCors(data, status, extraHeaders, req);
      }
