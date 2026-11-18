/**
 * /api/admin/assignments/[id]
 * Canonical alias forwarding to withApiHandler-protected /api/admin/course-assignments/[id]
 */
export { GET, PATCH, DELETE } from "../../course-assignments/[id]/route";
