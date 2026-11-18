import { DELETE as deleteHandler } from "@/app/api/admin/my-market-place/[id]/route";

// Forward withApiHandler-wrapped DELETE handler
export const DELETE = deleteHandler;
