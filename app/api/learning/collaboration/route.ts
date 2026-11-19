import prisma from "@/server/db/prismadb";
import { withApiHandler } from "@/lib/hooks/withApiHandler";
import { verifyAuth } from "@/lib/verifyAuth";
import { formatResponse } from "@/lib/formatResponse";

import { z } from "zod";
import { parseJsonBody } from "@/lib/api/parseBody";

const requestPayloadSchema = z.object({}).passthrough();
const STAFF_ROLES = new Set([
  "SUPER_ADMIN",
  "ADMIN",
  "EDUCATOR",
  "TEACHER",
  "TUTOR",
  "LECTURER",
  "HEADTEACHER",
  "PRINCIPAL",
  "HEAD_OF_SCHOOL",
  "SCHOOL_HEAD",
]);

/**
 * Safeguarded Collaboration API:
 * - SCHOOL: Teacher-moderated classroom challenges & group project updates (no public student profiles/PII).
 * - ONLINE_COURSE: Course community discussions & project sharing via DiscussionTopic/DiscussionPost.
 */
export const GET = withApiHandler(async (request: Request) => {
  const auth = await verifyAuth(request);
  if (!auth.success || !auth.user?.id) {
    return formatResponse(false, null, auth.error || "Unauthorized", 401);
  }

  const { searchParams } = new URL(request.url);
  const companyId = searchParams.get("companyId");
  const contextType = searchParams.get("contextType") || "SCHOOL";

  if (!companyId) {
    return formatResponse(false, null, "companyId is required", 400);
  }

  if (contextType === "ONLINE_COURSE") {
    const topics = await prisma.discussionTopic.findMany({
      where: { companyId },
      include: {
        course: { select: { id: true, title: true } },
        posts: {
          orderBy: { createdAt: "desc" },
          take: 15,
          include: {
            createdBy: { select: { name: true, role: true } },
          },
        },
      },
      orderBy: { createdAt: "desc" },
      take: 10,
    });

    const items = topics.flatMap((t) =>
      t.posts.map((p) => ({
        id: p.id,
        title: t.title,
        courseTitle: t.course?.title || "Course Community",
        courseId: t.courseId,
        content: p.content,
        authorDisplay: p.createdBy?.name?.split(" ")[0] || "Learner",
        authorRole: p.createdBy?.role || "LEARNER",
        createdAt: p.createdAt?.toISOString() || new Date().toISOString(),
      }))
    );

    return formatResponse(true, { items }, "Community posts loaded", 200);
  }

  // SCHOOL: Load teacher-created challenges & moderated student project updates
  const rows = await prisma.aIAgentMemory.findMany({
    where: {
      companyId,
      scope: "CONVERSATION",
      key: { startsWith: "school_collab:" },
    },
    orderBy: { updatedAt: "desc" },
    take: 12,
    select: { id: true, key: true, metadata: true, updatedAt: true },
  });

  const items = rows.map((r) => {
    const d: any = r.metadata || {};
    return {
      id: r.id,
      title: String(d.title || "Class Learning Challenge"),
      description: String(d.description || ""),
      subject: String(d.subject || "General"),
      kind: String(d.kind || "CHALLENGE"),
      authorDisplay: String(d.authorDisplay || "Teacher"),
      updatesCount: Array.isArray(d.updates) ? d.updates.length : 0,
      recentUpdates: Array.isArray(d.updates)
        ? d.updates.slice(-3).map((u: any) => ({
          id: String(u.id || ""),
          authorDisplay: String(u.authorDisplay || "Student"),
          note: String(u.note || ""),
          createdAt: String(u.createdAt || ""),
        }))
        : [],
      updatedAt: r.updatedAt.toISOString(),
    };
  });

  return formatResponse(true, { items }, "School collaboration hub loaded", 200);
});

export const POST = withApiHandler(async (request: Request, context: any) => {
  const auth = await verifyAuth(request);
  if (!auth.success || !auth.user?.id) {
    return formatResponse(false, null, auth.error || "Unauthorized", 401);
  }

  const parsed_body = await parseJsonBody(request, requestPayloadSchema);
  if (!parsed_body.success) return parsed_body.response;
  const body = parsed_body.data as any;
  const companyId = context.companyId || context.user?.companyId || body.companyId;
  const {
    contextType = "SCHOOL",
    action = "ADD_UPDATE",
    challengeId,
    title,
    description,
    subject,
    note,
    courseId,
  } = body;

  if (!companyId) {
    return formatResponse(false, null, "companyId is required", 400);
  }

  const firstName = (auth.user.name || "Learner").trim().split(/\s+/)[0] || "Learner";
  const roleUpper = String(auth.user.role || "").toUpperCase();
  const isStaff = STAFF_ROLES.has(roleUpper);

  if (contextType === "ONLINE_COURSE") {
    if (!courseId || !note?.trim()) {
      return formatResponse(false, null, "courseId and note are required", 400);
    }
    // Find or create a community topic for this course
    let topic = await prisma.discussionTopic.findFirst({
      where: { companyId, courseId },
      select: { id: true },
    });
    if (!topic) {
      topic = await prisma.discussionTopic.create({
        data: {
          companyId,
          courseId,
          title: title?.trim() || "Course Community & Project Showcase",
          description: "Share project progress, questions, and peer feedback.",
          createdById: auth.user.id,
        },
        select: { id: true },
      });
    }

    const post = await prisma.discussionPost.create({
      data: {
        topicId: topic.id,
        content: note.trim().slice(0, 1000),
        createdById: auth.user.id,
      },
    });

    return formatResponse(true, { id: post.id }, "Community update shared", 201);
  }

  // SCHOOL safeguarding: only staff can create new challenges; students can post safe progress notes
  if (action === "CREATE_CHALLENGE") {
    if (!isStaff) {
      return formatResponse(
        false,
        null,
        "Only teachers or school admins can publish new classroom challenges",
        403
      );
    }
    if (!title?.trim()) {
      return formatResponse(false, null, "Challenge title is required", 400);
    }

    const created = await prisma.aIAgentMemory.create({
      data: {
        companyId,
        scope: "CONVERSATION",
        key: `school_collab:challenge:${Date.now()}`,
        content: title.trim().slice(0, 120),
        metadata: {
          title: title.trim().slice(0, 120),
          description: String(description || "").trim().slice(0, 400),
          subject: String(subject || "General").trim(),
          kind: "CHALLENGE",
          authorDisplay: firstName,
          updates: [],
        } as any,
      },
    });

    return formatResponse(true, { id: created.id }, "Classroom challenge published", 201);
  }

  if (!note?.trim()) {
    return formatResponse(false, null, "Progress note is required", 400);
  }

  // Find target challenge or create a default teacher-moderated reflection board if none exists yet
  let target = challengeId
    ? await prisma.aIAgentMemory.findFirst({
      where: { id: challengeId, companyId, scope: "CONVERSATION", key: { startsWith: "school_collab:" } },
    })
    : await prisma.aIAgentMemory.findFirst({
      where: { companyId, scope: "CONVERSATION", key: { startsWith: "school_collab:" } },
    });

  const newUpdate = {
    id: `upd-${Date.now()}`,
    authorDisplay: firstName, // Safeguarding: first name only, no email/phone/ID exposed
    note: note.trim().slice(0, 400),
    createdAt: new Date().toISOString(),
  };

  if (!target) {
    target = await prisma.aIAgentMemory.create({
      data: {
        companyId,
        scope: "CONVERSATION",
        key: "school_collab:class-project-board",
        content: "Class Learning & Project Board",
        metadata: {
          title: "Class Learning & Project Board",
          description: "Share what you built or discovered in class today.",
          subject: "All Subjects",
          kind: "PROJECT",
          authorDisplay: "Class",
          updates: [newUpdate],
        } as any,
      },
    });
  } else {
    const prev: any = target.metadata || {};
    const updates = Array.isArray(prev.updates) ? [...prev.updates, newUpdate].slice(-30) : [newUpdate];
    await prisma.aIAgentMemory.update({
      where: { id: target.id },
      data: { metadata: { ...prev, updates } as any },
    });
  }

  return formatResponse(true, newUpdate, "Project update shared safely", 200);
});
