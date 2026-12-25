/** lib/lms/http.ts: turns the course rules' refusals into answers a screen can show. */
import { formatResponse } from "@/lib/formatResponse";
import { EducationModelError } from "@/lib/education/educationModelGuard";
import { LmsError } from "./access";

export async function answer(work: () => Promise<Response>): Promise<Response> {
  try {
    return await work();
  } catch (error) {
    if (error instanceof LmsError) return formatResponse(false, error.data as any, error.message, error.status);
    if (error instanceof EducationModelError) return formatResponse(false, null, error.message, error.statusCode);
    throw error;
  }
}
