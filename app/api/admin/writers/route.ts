import { buildTenantCacheKey, cacheDel, cacheGet, cacheSet } from "@/lib/cache";
// app/api/admin/writers/route.ts

import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { formatResponse } from "@/lib/formatResponse";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const portalPayloadSchema = z.object({}).passthrough();
// GET /api/admin/writers - Get all writers
export const GET = withApiHandler(async (request: Request) => {
    
const { searchParams } = new URL(request.url);
const companyId = searchParams.get('companyId');


    const cacheKey = buildTenantCacheKey(companyId, "writers", {});

  try {
    const cached = await cacheGet(cacheKey);
    if (cached) return formatResponse(true, cached, "Fetched (Cached)", 200);
  } catch (e) {}
  
  const writers = await prisma.writer.findMany({
take: 100,
where: companyId ? { companyId } : {},
include: {
user: true,
company: true,
},
});

  try {
    if (writers) {
      await cacheSet(cacheKey, writers, 60);
    }
  } catch (e) {}

return formatResponse(true, writers, "Writers fetched successfully", 200);
});

// POST /api/admin/writers - Create a new writer
export const POST = withApiHandler(async (request: Request, context: any) => {
  const parsed_body = await parseJsonBody(request, portalPayloadSchema);
  if (!parsed_body.success) return parsed_body.response;
  const body = parsed_body.data as any;
  const companyId = context.companyId || context.user?.companyId || body.companyId;
const {
name,
email,
role = 'WRITER',
phone,
bio,
address,
profilePicture,
totalArticles = 0,
articlesThisMonth = 0,
lastArticleDate,
status = "Active"
} = body;

if (!email || !name || !companyId) {
return formatResponse(false, null, 'Missing required fields: email, name, companyId', 400);
}

// Check if user exists
let user = await prisma.user.findUnique({
where: { email },
});

if (user) {
const existingWriter = await prisma.writer.findUnique({
where: { userId: user.id },
});
if (existingWriter) {
return formatResponse(false, null, 'User with this email already exists as a writer.', 409);
}
} else {
user = await prisma.user.create({
data: {
email,
name,
role,
staffProfile: { create: { 
            companyId,
            jobTitle: 'Writer',
            department: 'Content',
            employmentStatus: 'ACTIVE',
           } }
},
});
}

// Generate unique loginCode
let loginCode: string;
let isUnique = false;
do {
loginCode = Math.floor(100000 + Math.random() * 900000).toString();
const existingWriterWithCode = await prisma.writer.findUnique({
where: { loginCode },
});
if (!existingWriterWithCode) {
isUnique = true;
}
} while (!isUnique);

// Create writer
const newWriter = await prisma.writer.create({
data: {
userId: user.id,
companyId,
phone,
bio,
address,
profilePicture,
loginCode,
totalArticles,
articlesThisMonth,
lastArticleDate: lastArticleDate ? new Date(lastArticleDate) : undefined,
status,
},
include: {
user: true,
company: true,
},
});


    try {
      await cacheDel(`tenant:${companyId}:writers:*`);
      await cacheDel(`admin:writers:*`);
    } catch (e) {}
    return formatResponse(true, newWriter, "Writer created successfully", 201);
});
