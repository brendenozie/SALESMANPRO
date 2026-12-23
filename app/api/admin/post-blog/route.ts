import { formatResponse } from "@/lib/formatResponse";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { resolveAuthorizedCompany } from "@/lib/auth/tenantScope";
import { resolveEditorialAccess } from "@/lib/blog/access";
import { articleInputSchema, toArticleInput, type ArticleInput } from "@/lib/blog/articleInput";
import { EditorialError, saveArticle } from "@/lib/blog/lifecycle";
import { parseJsonBody } from "@/lib/api/parseBody";

const createOrUpdateBlog = async (req: Request, context: any) => {
  const parsed = await parseJsonBody(req, articleInputSchema);
  if (!parsed.success) return parsed.response;
  const body = parsed.data as ArticleInput;

  const tenant = await resolveAuthorizedCompany(context?.user, body.companyId);
  if (!tenant.authorized || !tenant.companyId) {
    return formatResponse(false, null, tenant.error || "Unauthorized", tenant.status);
  }

  if (!body.content && body.status && body.status !== "DRAFT") {
    return formatResponse(false, null, "Write some content before you publish, schedule or submit.", 400);
  }

  try {
    const access = await resolveEditorialAccess(context.user, tenant.companyId);
    const { blog, heldForReview, status } = await saveArticle(access, toArticleInput(body));
    const message = heldForReview
      ? "Your change was sent for review. The current version stays as it is until an editor applies it."
      : status === "SUBMITTED" && body.status !== "SUBMITTED"
        ? "Sent for review. An editor will publish it."
        : "Blog saved successfully.";
    return formatResponse(true, { blog, status, heldForReview }, message, body.id ? 200 : 201);
  } catch (error) {
    if (error instanceof EditorialError) return formatResponse(false, null, error.message, error.status);
    console.error("[POST_BLOG_ERROR]", error);
    return formatResponse(false, null, "Failed to save the article", 500);
  }
};

export const POST = withApiHandler(createOrUpdateBlog, { requireAuth: true });
export const PUT = withApiHandler(createOrUpdateBlog, { requireAuth: true });
