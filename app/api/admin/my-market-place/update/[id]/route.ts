import { PATCH as updateHandler, PUT as putHandler } from "@/app/api/admin/my-market-place/[id]/route";

// Forward withApiHandler-wrapped PATCH/PUT/POST handlers
export const PATCH = updateHandler;
export const PUT = putHandler;
export const POST = updateHandler;
