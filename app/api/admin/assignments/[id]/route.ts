/**
 * /api/admin/assignments/[id]
 * Canonical alias forwarding to /api/admin/course-assignments/[id]
 */
export { GET, PATCH, DELETE } from "../../course-assignments/[id]/route";
