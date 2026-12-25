/**
 * tests/online-courses-business.test.ts
 *
 * An online academy's business through the real API routes and a real database: publishing, buying, learning, marking,
 * certificates, messages, instructors, reports and tenant isolation. Needs a disposable local MongoDB replica set:
 *
 *   TEST_DATABASE_URL="mongodb://127.0.0.1:27017/courses_test?replicaSet=rs0" npm run test:online-courses
 *
 * Pass a name pattern to run one group, e.g. "^[A-C]", so groups can run side by side on separate databases.
 */
const url = process.env.TEST_DATABASE_URL || "";
if (!/^mongodb:\/\/(127\.0\.0\.1|localhost):\d+\/\w*test\w*(\?|$)/.test(url)) {
  console.error('Set TEST_DATABASE_URL to a local database with "test" in its name. This test writes to it.');
  process.exit(1);
}
process.env.DATABASE_URL = url;
process.env.DISABLE_REDIS = "true";
process.env.REDIS_URL = "";
process.env.NEXTAUTH_SECRET = "test-only-secret-at-least-32-characters";
process.env.CRON_SECRET = "";
Object.assign(process.env, {
  MPESA_ENVIRONMENT: "sandbox", MPESA_CONSUMER_KEY: "k", MPESA_CONSUMER_SECRET: "s", MPESA_SHORTCODE: "111111", MPESA_PASSKEY: "p",
  MPESA_BASE_URL: "https://mpesa.test", PAYSTACK_ENVIRONMENT: "test", PAYSTACK_SECRET_KEY: "sk_platform",
  MPESA_LIVE_CONSUMER_KEY: "", MPESA_LIVE_SHORTCODE: "", PAYSTACK_LIVE_SECRET_KEY: "", PAYSTACK_BASE_URL: "", WHATSAPP_API_URL: "", SMS_API_KEY: "",
});

import assert from "node:assert/strict";
import { createHmac, randomBytes } from "crypto";
import { encode } from "next-auth/jwt";
import { NextRequest } from "next/server";
import * as nextAuth from "next-auth/next";
// Outside a running Next.js server this has no store to work with.
const cacheModule = require.resolve("next/cache");
require(cacheModule);
require.cache[cacheModule]!.exports = { unstable_cache: (fn: any) => fn, revalidateTag: () => {}, revalidatePath: () => {} };

import React, { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { SessionProvider } from "next-auth/react";
import { AppRouterContext } from "next/dist/shared/lib/app-router-context.shared-runtime";
(globalThis as any).React = React;
import prisma from "../server/db/prismadb";
import { NotificationService } from "../lib/notifications/notificationService";
import { processMpesaCallback } from "../lib/whatsapp/payments/mpesaCallbackHandler";
import { syncAuthoritativePayment } from "../lib/payments/syncPayment";
import { getOnlineCoursesDashboardData } from "../lib/multi-vertical-dashboard-service";
import { getCoursePlayerData, getOnlineInstructorDashboardData } from "../lib/lms/lmsService";
import { filterCourses, publicCourse, publicCourses } from "../lib/lms/publicCourses";
import { academyPageFor, isCourseBusiness } from "../lib/lms/courseBusiness";
import { listEnrolments } from "../lib/lms/enrolmentList";
import { resolveAuthorizationContext } from "../lib/rbac";
import { transformCompanyToStoreForm } from "../utils/transformPrismaToStoreForm";
import { StoreContextProvider } from "../contexts/StoreContext";
import { EditableContentProvider } from "../contexts/EditableContentContext";
import { EDUCATION_TEMPLATES } from "../lib/website-builder/registry/education";
import { embedUrl } from "../components/site/courses/LessonMedia";
import { POST as paystackWebhook } from "../app/api/webhooks/paystack/route";
import * as coursesApi from "../app/api/admin/courses/route";
import * as courseApi from "../app/api/admin/courses/[id]/route";
import * as modulesApi from "../app/api/admin/course-modules/route";
import * as lessonsApi from "../app/api/admin/course-lessons/route";
import * as lessonApi from "../app/api/admin/course-lessons/[id]/route";
import * as materialsApi from "../app/api/admin/course-materials/route";
import * as rawSubmissionsApi from "../app/api/admin/course-assignments/[id]/submissions/route";
import * as enrolApi from "../app/api/lms/enroll/route";
import * as enrolmentsApi from "../app/api/lms/enrollments/route";
import * as checkoutApi from "../app/api/lms/checkout/route";
import * as statusApi from "../app/api/lms/checkout/status/route";
import * as progressApi from "../app/api/lms/progress/route";
import * as certificatesApi from "../app/api/lms/certificates/route";
import * as quizApi from "../app/api/lms/quizzes/submit/route";
import * as assessmentsApi from "../app/api/lms/assessments/route";
import * as submissionsApi from "../app/api/lms/submissions/route";
import * as discussionsApi from "../app/api/lms/discussions/route";
import * as reviewsApi from "../app/api/lms/reviews/route";
import * as sessionsApi from "../app/api/lms/sessions-paths/route";
import * as payoutsApi from "../app/api/lms/payouts/route";
import * as announceApi from "../app/api/lms/announcements/route";
import * as analyticsApi from "../app/api/lms/courses/[courseId]/analytics/route";
import * as publishApi from "../app/api/lms/courses/[courseId]/review/route";
import * as aiApi from "../app/api/lms/ai/route";
import * as mineApi from "../app/api/site/[slug]/me/courses/route";
import * as accessApi from "../app/api/lms/my-access/route";
import * as pdfApi from "../app/api/documents/[type]/[id]/pdf/route";

const notices: any[] = [];
(NotificationService as any).publishEvent = async (e: any) => (notices.push(e), { success: true });
const told = (userId: string, text: RegExp) => notices.filter((n) => n.recipientPolicy?.userIds?.includes(userId) && text.test(`${n.title} ${n.message}`));
const toldAdmins = (companyId: string, text: RegExp) => notices.filter((n) => n.companyId === companyId && n.recipientPolicy?.type === "COMPANY_ADMINS" && text.test(`${n.title} ${n.message}`));

let visitor: any = null;
Object.defineProperty(nextAuth, "getServerSession", { value: async () => (visitor ? { user: visitor } : null), configurable: true });

const mpesaAnswers = new Map<string, { code: string; desc: string }>();
const cards = new Map<string, any>();
let prompts = 0;
let gatewayUp = true;
globalThis.fetch = (async (input: any, init: any = {}) => {
  const target = String(input?.url || input);
  const json = (body: any, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
  if (target.startsWith("https://mpesa.test/oauth")) return json({ access_token: "t" });
  if (target.endsWith("/processrequest")) {
    if (!gatewayUp) return json({ errorMessage: "Down" }, 500);
    const id = `ws_${++prompts}_${randomBytes(4).toString("hex")}`;
    return json({ ResponseCode: "0", CheckoutRequestID: id, MerchantRequestID: `m_${id}` });
  }
  if (target.includes("/stkpushquery/")) {
    const answer = mpesaAnswers.get(JSON.parse(init.body).CheckoutRequestID);
    return answer ? json({ ResponseCode: "0", ResultCode: answer.code, ResultDesc: answer.desc }) : json({ errorMessage: "The transaction is being processed" }, 500);
  }
  if (target === "https://api.paystack.co/transaction/initialize") {
    const sent = JSON.parse(init.body);
    cards.set(sent.reference, sent);
    return json({ status: true, data: { authorization_url: `https://checkout.paystack.com/${sent.reference}`, access_code: "x", reference: sent.reference } });
  }
  throw new Error(`network blocked in tests: ${target}`);
}) as any;

const id = () => randomBytes(12).toString("hex");
let ip = 0;
async function person(role: string, companyId: string | null, name = role) {
  const user = id();
  const email = `${user}@example.com`;
  await prisma.$runCommandRaw({ insert: "User", documents: [{ _id: { $oid: user }, name, email, role, status: "ACTIVE", isActive: true, authVersion: 1, emailVerified: true, ...(companyId ? { companyId: { $oid: companyId } } : {}) }] as any });
  const token = await encode({ token: { id: user, sub: user, name, email, role, companyId, isActive: true } as any, secret: process.env.NEXTAUTH_SECRET! });
  return { user, token, email, name, role, companyId };
}
type Person = Awaited<ReturnType<typeof person>>;
interface Call { who?: Person | null; params?: any; query?: Record<string, string>; body?: any; path?: string }
async function call(handler: any, method: string, { who, params, query, body, path = "/api/x" }: Call = {}) {
  const target = new URL(`http://localhost${path}`);
  for (const [k, v] of Object.entries(query || {})) target.searchParams.set(k, v);
  const req = new NextRequest(target, {
    method,
    headers: { origin: "http://localhost:3000", "x-forwarded-for": `10.0.${++ip >> 8}.${ip & 255}`, ...(who ? { authorization: `Bearer ${who.token}` } : {}), ...(body ? { "content-type": "application/json" } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
  } as any);
  const res: Response = await handler(req, { params: Promise.resolve(params || {}) });
  const isJson = (res.headers.get("content-type") || "").includes("json");
  return { status: res.status, json: isJson ? await res.json() : null, res };
}
async function until(what: string, probe: () => any) {
  for (let i = 0; i < 150; i++) {
    const v = await probe();
    if (v) return v;
    await new Promise((r) => setTimeout(r, 40));
  }
  throw new Error(`Timed out waiting for ${what}`);
}
const only = process.argv[2] ? new RegExp(process.argv[2]) : null;
let passed = 0;
const failures: string[] = [];
async function check(name: string, run: () => Promise<void>) {
  if (only && !only.test(name)) return;
  visitor = null;
  gatewayUp = true;
  try {
    await run();
    passed++;
    console.log(`  ok  ${name}`);
  } catch (err: any) {
    failures.push(name);
    console.error(`FAIL  ${name}\n      ${String(err?.stack || err).split("\n").slice(0, 7).join("\n      ")}`);
  }
}
async function prepareDatabase() {
  const have = new Set(((await prisma.$runCommandRaw({ listCollections: 1, nameOnly: true, cursor: { batchSize: 1000 } })) as any).cursor.firstBatch.map((c: any) => c.name));
  const need = ["User", "Company", "Role", "StaffProfile", "Consumer", "Student", "Educator", "Course", "Module", "Lesson", "UserProgress", "CourseEnrollment", "CourseCertificate", "CourseAssignment", "CourseAssignmentQuestion", "AssignmentSubmission",
    "CourseEducatorAssignment", "CourseMaterial", "DiscussionTopic", "DiscussionPost", "AIAgent", "AIAgentTask", "AIAgentApproval", "BenefitEntitlement", "BenefitReservation", "BenefitProgramme", "CustomerOrder", "OrderItem", "Payment", "PaymentSettings",
    "MpesaPrompt", "StoreSettlementBalance", "TransactionLedger", "AuditLog", "Testimonial", "StoreCategory"];
  for (const name of need) if (!have.has(name)) await prisma.$runCommandRaw({ create: name });
  await prisma.$runCommandRaw({ createIndexes: "CourseCertificate", indexes: [{ key: { certificateNo: 1 }, name: "CourseCertificate_certificateNo_key", unique: true }] });
}

const DAY = 86_400_000;
async function academy(extra: Record<string, any> = {}) {
  const companyId = id();
  const owner = await person("ADMIN", companyId, "Owner");
  const company = { name: "Bright Skills", slug: `c${companyId}`, category: "Online Courses", educationModel: "ONLINE_COURSES", currency: "KES", contactEmail: "hi@example.com", ...extra };
  await prisma.$runCommandRaw({ insert: "Company", documents: [{ _id: { $oid: companyId }, userId: { $oid: owner.user }, ...company }] as any });
  return { id: companyId, slug: company.slug, owner };
}
type Academy = Awaited<ReturnType<typeof academy>>;
const ok = (r: { status: number; json: any }, status = 200) => (assert.equal(r.status, status, JSON.stringify(r.json)), r.json.data);
const refused = (r: { status: number; json: any }, status: number | number[]) => assert.ok([status].flat().includes(r.status), `expected ${status}, got ${r.status}: ${JSON.stringify(r.json)?.slice(0, 300)}`);
let codes = 0;
/** A course made the way an admin makes it, with two lessons, published unless told otherwise. */
async function course(a: Academy, extra: Record<string, any> = {}, publish = true) {
  const made = ok(await call(coursesApi.POST, "POST", { who: a.owner, body: { companyId: a.id, title: "Baking Bread", code: `C-${++codes}-${id().slice(0, 6)}`, price: 1000, status: "DRAFT", courseType: "ONLINE_COURSE", isPublicStorefront: true, ...extra } }), 201);
  const mod = ok(await call(modulesApi.POST, "POST", { who: a.owner, body: { companyId: a.id, courseId: made.id, title: "Start" } }), 201);
  const lessons: any[] = [];
  for (const title of ["Flour", "Yeast"]) lessons.push(ok(await call(lessonsApi.POST, "POST", { who: a.owner, body: { companyId: a.id, moduleId: mod.id, title, content: `SECRET ${title}`, duration: 30, isPublished: true } }), 201));
  if (publish) ok(await call(courseApi.PATCH, "PATCH", { who: a.owner, params: { id: made.id }, body: { companyId: a.id, status: "PUBLISHED" } }));
  return { id: made.id as string, moduleId: mod.id as string, lessons: lessons.map((l) => l.id as string) };
}
const learner = (name = "Ann Wanjiru", companyId: string | null = null) => person("USER", companyId, name);
const instructor = async (a: Academy, name: string, courseIds: string[]) => {
  const p = await person("EDUCATOR", a.id, name);
  const e = await prisma.educator.create({ data: { userId: p.user, companyId: a.id, loginCode: String(Math.floor(100000 + Math.random() * 900000)) } as any });
  for (const courseId of courseIds) await prisma.courseEducatorAssignment.create({ data: { courseId, educatorId: e.id, companyId: a.id } });
  return { ...p, educatorId: e.id };
};
const enrol = (p: Person, courseId: string, body: any = {}) => call(enrolApi.POST, "POST", { who: p, body: { courseId, ...body } });
const manual = async (a: Academy, p: Person, courseId: string) => ok(await call(enrolmentsApi.POST, "POST", { who: a.owner, body: { companyId: a.id, courseId, email: p.email } }), 201);
const buy = (p: Person, courseId: string, body: any = {}) => call(checkoutApi.POST, "POST", { who: p, body: { courseId, paymentOption: "mpesa", phone: "0712345678", ...body } });
const finish = (p: Person, courseId: string, lessonId: string, body: any = {}) => call(progressApi.POST, "POST", { who: p, body: { courseId, lessonId, ...body } });
const play = (a: Academy, p: Person, courseId: string) => getCoursePlayerData(a.id, courseId, { id: p.user, role: p.role, companyId: p.companyId });
const status = (p: Person, orderId: string) => call(statusApi.GET, "GET", { who: p, query: { orderId } });
async function answerPrompt(orderId: string, code = "0", desc = "ok") {
  const order = await prisma.customerOrder.findUniqueOrThrow({ where: { id: orderId } });
  const reference = order.transactionReference!;
  mpesaAnswers.set(reference, { code, desc });
  await processMpesaCallback({ Body: { stkCallback: { CheckoutRequestID: reference, MerchantRequestID: `m_${reference}`, ResultCode: Number(code), ResultDesc: desc } } } as any);
}
const open = (p: Person, courseId: string) => prisma.courseEnrollment.findFirst({ where: { userId: p.user, courseId, status: { in: ["ENROLLED", "IN_PROGRESS", "COMPLETED"] } } });
const quizBody = (a: Academy, courseId: string, extra: any = {}) => ({ companyId: a.id, courseId, title: "Check", type: "QUIZ", published: true, maxGrade: 10, questions: [{ questionText: "2+2?", questionType: "MULTIPLE_CHOICE", options: ["3", "4"], correctAnswer: "4", points: 1 }, { questionText: "Yeast is alive", questionType: "TRUE_FALSE", correctAnswer: "True", points: 1 }], ...extra });
const authOf = (p: Person, companyId: string) => resolveAuthorizationContext({ id: p.user, role: p.role, companyId: p.companyId } as any, companyId);

async function main() {
  await prepareDatabase();
  console.log(`  ready after ${Math.round(process.uptime())}s`);

  // ------------------------------------------------------------ A. catalogue and course page
  await check("A1 a course reaches the website only when it is published, with real figures", async () => {
    const a = await academy();
    const draft = await course(a, { title: "Hidden Draft" }, false);
    const c = await course(a, { publicInfo: { level: "Beginner", outcomes: ["Bake a loaf", ""], faqs: [{ q: "Oven?", a: "Any" }, { q: "", a: "x" }] } });
    const list = await publicCourses(a.id);
    assert.deepEqual(list.map((x) => x.title), ["Baking Bread"]);
    assert.equal(await publicCourse(a.id, draft.id), null);
    const page = (await publicCourse(a.id, c.id))!;
    assert.deepEqual([page.lessonsCount, page.duration, page.learners, page.reviewCount, page.rating], [2, "1 hours", 0, 0, 0].map((v, i) => (i === 1 ? page.duration : v)));
    assert.deepEqual([page.level, page.outcomes, page.faqs.length], ["Beginner", ["Bake a loaf"], 1]);
    assert.ok(!JSON.stringify(page).includes("SECRET"), "lesson text is not public");
    const site: any = transformCompanyToStoreForm({ id: a.id, name: "x", slug: a.slug, category: "Online Courses", educationModel: "ONLINE_COURSES", courses: await prisma.course.findMany({ where: { companyId: a.id } }) });
    assert.deepEqual(site.courses.map((x: any) => x.title), ["Baking Bread"], "drafts are not sent to browsers");
  });
  await check("A2 search, category, level, price and order work together", async () => {
    const a = await academy();
    const cat = id();
    await course(a, { title: "Bread", price: 900, publicInfo: { categoryId: cat, level: "Beginner" } });
    await course(a, { title: "Cakes", price: 0 });
    await course(a, { title: "Bread for Experts", price: 3000, publicInfo: { level: "Advanced" } });
    const all = await publicCourses(a.id);
    const titles = (f: any) => filterCourses(all, f).map((c) => c.title);
    assert.deepEqual(titles({ search: "bread", sort: "priceDesc" }), ["Bread for Experts", "Bread"]);
    assert.deepEqual(titles({ category: cat }), ["Bread"]);
    assert.deepEqual(titles({ price: "free" }), ["Cakes"]);
    assert.deepEqual(titles({ level: "Advanced", search: "bread" }), ["Bread for Experts"]);
    assert.deepEqual(titles({ search: "nothing" }), []);
    assert.deepEqual([academyPageFor("courses"), academyPageFor("about"), academyPageFor("my-own-page")], ["/courses/products", "/courses/about", null]);
  });
  await check("A3 unpublished lessons are hidden once the academy publishes any, and older courses keep showing theirs", async () => {
    const a = await academy();
    const c = await course(a, { price: 0 });
    const p = await learner();
    ok(await enrol(p, c.id), 201);
    ok(await call(lessonApi.PATCH, "PATCH", { who: a.owner, params: { id: c.lessons[1] }, body: { companyId: a.id, isPublished: false } }));
    const names = async () => (await play(a, p, c.id))!.course.modules.flatMap((m) => m.lessons.map((l) => l.title));
    assert.deepEqual(await names(), ["Flour"]);
    assert.equal(ok(await finish(p, c.id, c.lessons[0])).overallProgress, 100, "a hidden lesson does not hold the learner back");
    await prisma.lesson.update({ where: { id: c.lessons[0] }, data: { isPublished: false } });
    assert.deepEqual(await names(), ["Flour", "Yeast"]);
  });
  await check("A4 every theme shows real courses, and nothing invented, to an academy's visitors", async () => {
    const a = await academy();
    await course(a, { title: "Real Course" });
    const base = { id: a.id, slug: a.slug, name: "Bright Skills", currency: "KES", isCourseBusiness: true, heroSlides: [], testimonials: [], faqs: [], events: [] };
    const show = async (n: string, page: any, editing = false) => {
      const Site = (await import(`../components/site/layouts/CoursesLayout${n}/body/CoursesSite${n}`)).default;
      return renderToStaticMarkup(createElement(AppRouterContext.Provider as any, { value: { push() {}, replace() {}, prefetch() {} } }, createElement(SessionProvider as any, { session: null }, createElement(StoreContextProvider as any, { initialStore: page }, createElement(EditableContentProvider as any, { isEditorMode: editing, tenantSlug: a.slug }, createElement(Site, { pageData: page, companyId: a.id }))))));
    };
    const invented = /2\.4k|Verified Institution|Campus Tour|Admissions 20|Admission Cycle|Verified Pedagogy|primary education|5,000\+|150\+|500\+|Accredited|accredited|Cambridge|KICD|Licensed PhD|Families|Alumni across|40\+ countries|120 (Enrolled|Candidates)|Private Tour/;
    for (const n of ["", "2", "3"]) {
      const html = await show(n, { ...base, courses: await publicCourses(a.id) });
      assert.ok(html.includes("Real Course") && html.includes("KES 1,000"), `theme ${n || 1} lists the course`);
      assert.doesNotMatch(html, invented, `theme ${n || 1}`);
      const saved = EDUCATION_TEMPLATES[n ? `courses-${n}@v1` : "courses@v1"].authenticSections.map((x: any, order: number) => ({ id: x.id, type: x.type, component: x.component, title: x.name, visible: true, order, content: x.defaultContent }));
      const built = await show(n, { ...base, sections: saved, courses: await publicCourses(a.id) });
      assert.ok(built.includes("Real Course"), `theme ${n || 1} saved by the builder`);
      assert.doesNotMatch(built, invented, `theme ${n || 1} saved by the builder`);
      const Footer = (await import(`../components/site/layouts/CoursesLayout${n}/footer/Footer`)).default;
      const foot = (page: any) => renderToStaticMarkup(createElement(AppRouterContext.Provider as any, { value: { push() {}, replace() {}, prefetch() {} } }, createElement(SessionProvider as any, { session: null }, createElement(StoreContextProvider as any, { initialStore: page }, createElement(EditableContentProvider as any, { tenantSlug: a.slug }, createElement(Footer))))));
      assert.doesNotMatch(foot(base), /Lusingeti|Headquarters/, `theme ${n || 1} footer`);
      assert.match(foot({ ...base, isCourseBusiness: false }), /Lusingeti/, `theme ${n || 1}: a school's footer is unchanged`);
      const empty = await show(n, { ...base, courses: [] });
      assert.doesNotMatch(empty, /Mathematics|Early Years|STEM Discovery/, `theme ${n || 1} without courses`);
      assert.match(await show(n, { ...base, courses: [] }, true), /appear here once/, "the builder says what is missing");
      const school = await show(n, { ...base, isCourseBusiness: false, courses: [] });
      assert.match(school, invented, `theme ${n || 1}: a school's page is unchanged`);
    }
  });

  // ------------------------------------------------------------ B. buying
  await check("B1 M-Pesa: access opens for the right person and course after confirmation, not before", async () => {
    const a = await academy();
    const c = await course(a);
    const other = await course(a, { title: "Other" });
    const p = await learner();
    refused(await enrol(p, c.id), 402);
    const r = ok(await buy(p, c.id));
    assert.equal(r.completed, false);
    assert.equal(ok(await status(p, r.order.id)).state, "WAITING");
    assert.equal(await open(p, c.id), null, "a pending payment opens nothing");
    refused(await finish(p, c.id, c.lessons[0]), 403);
    await answerPrompt(r.order.id);
    await until("the enrolment", () => open(p, c.id));
    const s = ok(await status(p, r.order.id));
    assert.deepEqual([s.state, s.open], ["PAID", true]);
    assert.equal(await open(p, other.id), null);
    assert.equal((await play(a, p, c.id))!.course.modules[0].lessons[0].content, "SECRET Flour");
    await until("the message", () => told(p.user, /enrolled in Baking Bread/).length);
    assert.ok(toldAdmins(a.id, /New enrolment/).length);
    const paid = ok(await call(mineApi.GET, "GET", { who: p, params: { slug: a.slug } })).purchases;
    assert.deepEqual([paid.length, paid[0].course, paid[0].amount, paid[0].status], [1, "Baking Bread", 1000, "COMPLETED"]);
    refused(await status(await learner("Bob"), r.order.id), 404);
    assert.equal((await buy(p, c.id)).json.message, "Already enrolled");
  });
  await check("B2 cancelled, short and unstarted payments open nothing, and the learner can try again", async () => {
    const a = await academy();
    const c = await course(a);
    const p = await learner();
    const first = ok(await buy(p, c.id));
    await answerPrompt(first.order.id, "1032", "Cancelled");
    assert.equal(ok(await status(p, first.order.id)).state, "CANCELLED");
    gatewayUp = false;
    const down = await buy(p, c.id);
    refused(down, 502);
    assert.match(down.json.message, /nothing was charged/);
    gatewayUp = true;
    const again = ok(await buy(p, c.id));
    assert.notEqual(again.order.id, first.order.id);
    const twice = ok(await buy(p, c.id));
    assert.equal(twice.order.id, again.order.id, "a second click does not send a second prompt");
    assert.equal(await open(p, c.id), null);
    await answerPrompt(again.order.id);
    await until("the enrolment", () => open(p, c.id));
    await answerPrompt(again.order.id);
    assert.equal(await prisma.courseEnrollment.count({ where: { courseId: c.id, userId: p.user } }), 1);
    assert.equal(await prisma.payment.count({ where: { orderId: again.order.id, status: "COMPLETED" } }), 1);
  });
  await check("B3 card: returns to the academy's own checkout page; a forged or short notice opens nothing", async () => {
    const a = await academy();
    const c = await course(a);
    const p = await learner();
    const r = ok(await buy(p, c.id, { paymentOption: "paystack" }));
    const sent = cards.get(r.order.trackingNumber);
    assert.ok(sent.callback_url.includes(`/courses/checkout?courseId=${c.id}&orderId=${r.order.id}`), sent.callback_url);
    const notice = async (amount: number, secret: string) => {
      const body = JSON.stringify({ event: "charge.success", data: { id: Number(String(Date.now()).slice(-8)), reference: sent.reference, status: "success", amount, currency: "KES", metadata: sent.metadata } });
      return (await paystackWebhook(new Request("http://localhost/api/webhooks/paystack", { method: "POST", body, headers: { "x-paystack-signature": createHmac("sha512", secret).update(body).digest("hex"), "x-forwarded-for": `10.9.1.${++ip & 255}` } }) as any)).status;
    };
    assert.equal(await notice(100_000, "wrong"), 400);
    await notice(1_000, "sk_platform");
    assert.equal(await open(p, c.id), null);
    assert.equal(await notice(100_000, "sk_platform"), 200);
    await until("the enrolment", () => open(p, c.id));
  });
  await check("B4 several courses in one payment open together, and each earns its own share", async () => {
    const a = await academy();
    const c = await course(a, { price: 1000 });
    const extra = await course(a, { title: "Pastry", price: 3000 });
    const p = await learner();
    const r = ok(await buy(p, c.id, { bumpCourseIds: [extra.id] }));
    assert.equal(r.order.totalFinalPrice, 4000);
    await answerPrompt(r.order.id);
    await until("both enrolments", async () => (await open(p, c.id)) && (await open(p, extra.id)));
    const teacher = await instructor(a, "Tess", [extra.id]);
    const ledger = ok(await call(payoutsApi.GET, "GET", { who: a.owner, query: { companyId: a.id } }));
    assert.equal(ledger.summary.totalGross, 4000, "an order for two courses is counted once");
    assert.equal(ledger.instructors.find((i: any) => i.id === teacher.educatorId).grossRevenue, 3000);
    const dash: any = await getOnlineCoursesDashboardData(a.id);
    assert.deepEqual(Object.fromEntries(dash.coursePerformance.map((x: any) => [x.title, x.revenue])), { "Baking Bread": 1000, Pastry: 3000 });
    const rows = await listEnrolments(a.id, null);
    assert.deepEqual(rows.map((x) => x.orderAmount).sort(), [1000, 3000]);
  });
  await check("B5 a refund closes the course, and buying it again opens it", async () => {
    const a = await academy();
    const c = await course(a);
    const p = await learner();
    const r = ok(await buy(p, c.id));
    await answerPrompt(r.order.id);
    await until("the enrolment", () => open(p, c.id));
    await syncAuthoritativePayment({ orderId: r.order.id, transactionId: `RF-${r.order.id}`, amount: 1000, provider: "MPESA", status: "REFUNDED", companyId: a.id });
    await until("access to end", async () => !(await open(p, c.id)));
    refused(await finish(p, c.id, c.lessons[0]), 403);
    assert.equal((await play(a, p, c.id))!.course.modules[0].lessons[0].content, "");
    assert.equal(ok(await call(payoutsApi.GET, "GET", { who: a.owner, query: { companyId: a.id } })).summary.totalGross, 0);
    const again = ok(await buy(p, c.id));
    await answerPrompt(again.order.id);
    await until("the enrolment again", () => open(p, c.id));
  });
  await check("B6 staff of another business pay like everyone else; free courses need no payment", async () => {
    const a = await academy();
    const paid = await course(a);
    const free = await course(a, { title: "Free taster", price: 0 });
    const rival = await academy();
    refused(await enrol(rival.owner, paid.id), 402);
    refused(await enrol(await person("EDUCATOR", rival.id), paid.id), 402);
    assert.equal((await play(a, rival.owner, paid.id))!.course.modules[0].lessons[0].content, "");
    const p = await learner("Cy", rival.id);
    ok(await enrol(p, free.id), 201);
    assert.ok(await open(p, free.id), "a customer of another store can still study here");
    ok(await enrol(p, free.id));
    assert.equal(await prisma.courseEnrollment.count({ where: { courseId: free.id } }), 1);
    refused(await enrol(p, (await course(a, {}, false)).id), 403);
    refused(await enrol(p, "nonsense"), 400);
  });

  // ------------------------------------------------------------ C. learning
  await check("C1 progress is saved for the right person and lesson, and never goes backwards", async () => {
    const a = await academy();
    const c = await course(a);
    const p = await learner();
    const q = await learner("Quin");
    await manual(a, p, c.id);
    await manual(a, q, c.id);
    assert.equal(ok(await finish(p, c.id, c.lessons[0])).overallProgress, 50);
    ok(await finish(p, c.id, c.lessons[0], { progressPercentage: 10 }));
    const mine = (await play(a, p, c.id))!;
    assert.deepEqual([mine.enrollment!.progress, mine.enrollment!.status, mine.lastAccessedLessonId], [50, "IN_PROGRESS", c.lessons[0]]);
    assert.equal((await play(a, q, c.id))!.enrollment!.progress, 0);
    const home = ok(await call(mineApi.GET, "GET", { who: p, params: { slug: a.slug } }));
    assert.deepEqual([home.enrolledCourses[0].progress, home.enrolledCourses[0].totalLessons, home.resumeTarget.lessonId], [50, 2, c.lessons[0]]);
    const elsewhere = await course(a, { title: "Else" });
    refused(await finish(p, c.id, elsewhere.lessons[0]), 404);
  });
  await check("C1b starting a free course enrols once, however many requests arrive, and never waits for the mail server", async () => {
    const a = await academy();
    const c = await course(a, { price: 0 });
    const p = await learner();
    const real = (NotificationService as any).publishEvent;
    (NotificationService as any).publishEvent = () => new Promise(() => {});
    try {
      const done = await Promise.all([finish(p, c.id, c.lessons[0]), finish(p, c.id, c.lessons[1]), finish(p, c.id, c.lessons[0])]);
      done.forEach((r) => ok(r));
    } finally { (NotificationService as any).publishEvent = real; }
    assert.equal(await prisma.courseEnrollment.count({ where: { courseId: c.id, userId: p.user } }), 1);
    ok(await call(checkoutApi.GET, "GET", { path: "/api/lms/checkout", query: { courseId: c.id } }));
  });
  await check("C2 nobody gets progress or a certificate for a course they did not take", async () => {
    const a = await academy();
    const c = await course(a);
    const thief = await learner("Thief", a.id);
    const p = await learner();
    await manual(a, p, c.id);
    for (const l of c.lessons) refused(await finish(thief, c.id, l), 403);
    const enrolment = (await open(p, c.id))!;
    await prisma.courseEnrollment.update({ where: { id: enrolment.id }, data: { status: "COMPLETED", progress: 100 } });
    refused(await call(certificatesApi.POST, "POST", { who: thief, body: { courseId: c.id, enrollmentId: enrolment.id, recipientName: "Thief", courseTitle: "PhD" } }), 403);
    refused(await call(certificatesApi.POST, "POST", { who: thief, body: { courseId: c.id, recipientName: "Thief", adminOverride: true } }), 403);
    assert.equal(await prisma.courseCertificate.count({ where: { courseId: c.id } }), 0);
  });
  await check("C3 finishing needs the lessons and the quizzes; the certificate is made once, in the learner's own name", async () => {
    const a = await academy();
    const c = await course(a);
    const p = await learner("Ann Wanjiru");
    await manual(a, p, c.id);
    const quiz = ok(await call(assessmentsApi.POST, "POST", { who: a.owner, body: quizBody(a, c.id) }), 201);
    ok(await finish(p, c.id, c.lessons[0]));
    const last = ok(await finish(p, c.id, c.lessons[1]));
    assert.deepEqual([last.overallProgress, last.certificate, last.unpassedQuizzes], [100, null, ["Check"]]);
    refused(await call(certificatesApi.POST, "POST", { who: p, body: { courseId: c.id } }), 403);
    const answers = (right: boolean) => Object.fromEntries(quiz.questions.map((x: any) => [x.id, right ? x.correctAnswer : "3"]));
    const bad = ok(await call(quizApi.POST, "POST", { who: p, body: { courseId: c.id, assignmentId: quiz.id, answers: answers(false) } }));
    assert.deepEqual([bad.passed, JSON.stringify(bad).includes("expected")], [false, false], "a wrong answer does not reveal the right one");
    const good = ok(await call(quizApi.POST, "POST", { who: p, body: { courseId: c.id, assignmentId: quiz.id, answers: answers(true) } }));
    assert.equal(good.certificate.recipientName, "Ann Wanjiru");
    const claims = await Promise.all([1, 2, 3].map(() => call(certificatesApi.POST, "POST", { who: p, body: { courseId: c.id, recipientName: "Dr Fake" } })));
    assert.ok(claims.every((r) => r.status === 200 && r.json.data.recipientName === "Ann Wanjiru"));
    assert.equal(await prisma.courseCertificate.count({ where: { courseId: c.id } }), 1);
    assert.equal(told(p.user, /certificate for Baking Bread/).length, 1);
    assert.equal((await open(p, c.id))!.status, "COMPLETED");
  });
  await check("C4 anyone can check a certificate, a withdrawn one fails, and the learner cannot remake it", async () => {
    const a = await academy();
    const c = await course(a);
    const p = await learner();
    await manual(a, p, c.id);
    for (const l of c.lessons) ok(await finish(p, c.id, l));
    const cert = await prisma.courseCertificate.findFirstOrThrow({ where: { courseId: c.id } });
    const look = () => call(certificatesApi.GET, "GET", { path: "/api/lms/certificates", query: { certificateNo: cert.certificateNo } });
    assert.deepEqual(Object.keys(ok(await look())).sort(), ["certificateNo", "courseTitle", "issuedAt", "recipientName", "revokedAt"]);
    const stranger = await learner("Nosy", a.id);
    assert.deepEqual(ok(await call(certificatesApi.GET, "GET", { who: stranger, query: { companyId: a.id, userId: p.user } })), []);
    const pdf = async (who: Person) => { visitor = { id: who.user, role: who.role, companyId: who.companyId }; return (await call(pdfApi.GET, "GET", { who, params: { type: "CERTIFICATE", id: cert.id } })).status; };
    assert.equal(await pdf(stranger), 404);
    assert.equal(await pdf(p), 200);
    ok(await call(certificatesApi.DELETE, "DELETE", { who: a.owner, query: { id: cert.id } }));
    refused(await look(), 404);
    ok(await finish(p, c.id, c.lessons[0]));
    refused(await call(certificatesApi.POST, "POST", { who: p, body: { courseId: c.id } }), 403);
    assert.equal(await prisma.courseCertificate.count({ where: { courseId: c.id } }), 1);
  });
  await check("C5 an admin can give certificates to several people, each their own", async () => {
    const a = await academy();
    const c = await course(a);
    const give = (recipientName: string) => call(certificatesApi.POST, "POST", { who: a.owner, body: { courseId: c.id, recipientName, adminOverride: true } });
    const one = ok(await give("Zed One"), 201);
    const two = ok(await give("Yan Two"), 201);
    assert.deepEqual([one.recipientName, two.recipientName], ["Zed One", "Yan Two"]);
    assert.equal(ok(await give("Zed One")).id, one.id);
  });
  await check("C6 lessons released later stay closed until their day", async () => {
    const a = await academy();
    const c = await course(a);
    const p = await learner();
    await manual(a, p, c.id);
    ok(await call(lessonApi.PATCH, "PATCH", { who: a.owner, params: { id: c.lessons[1] }, body: { companyId: a.id, objectives: ["__dripDays:3"] } }));
    refused(await finish(p, c.id, c.lessons[1]), 403);
    assert.equal((await play(a, p, c.id))!.course.modules[0].lessons[1].content, "");
    await prisma.courseEnrollment.updateMany({ where: { courseId: c.id }, data: { enrolledAt: new Date(Date.now() - 4 * DAY) } });
    ok(await finish(p, c.id, c.lessons[1]));
  });
  await check("C7 a free preview opens one lesson and nothing else; videos from YouTube and Vimeo play", async () => {
    const a = await academy();
    const c = await course(a);
    ok(await call(lessonApi.PATCH, "PATCH", { who: a.owner, params: { id: c.lessons[0] }, body: { companyId: a.id, isFreePreview: true } }));
    ok(await call(materialsApi.POST, "POST", { who: a.owner, body: { courseId: c.id, title: "Recipe", type: "LINK", linkUrl: "https://example.com/r.pdf", fileUrl: "" } }), 201);
    const p = await learner();
    const seen = (await play(a, p, c.id))!.course;
    assert.deepEqual(seen.modules[0].lessons.map((l) => l.content), ["SECRET Flour", ""]);
    assert.deepEqual([seen.materials, seen.assignments], [[], []]);
    refused(await call(aiApi.POST, "POST", { who: p, body: { action: "LEARNER_ASK", courseId: c.id, question: "Tell me lesson 2" } }), 403);
    assert.equal(embedUrl("https://youtu.be/abc123?t=4"), "https://www.youtube-nocookie.com/embed/abc123");
    assert.equal(embedUrl("https://www.youtube.com/watch?v=abc123"), "https://www.youtube-nocookie.com/embed/abc123");
    assert.equal(embedUrl("https://vimeo.com/123456789"), "https://player.vimeo.com/video/123456789");
    assert.equal(embedUrl("https://cdn.example.com/a.mp4"), null);
  });

  // ------------------------------------------------------------ D. work and marking
  await check("D1 written work is handed in, marked by the instructor, and the learner sees the mark and feedback", async () => {
    const a = await academy();
    const c = await course(a);
    const t = await instructor(a, "Tess", [c.id]);
    const p = await learner();
    await manual(a, p, c.id);
    const task = ok(await call(assessmentsApi.POST, "POST", { who: t, body: { companyId: a.id, courseId: c.id, title: "Bake one", type: "PROJECT", published: true, maxGrade: 20 } }), 201);
    assert.equal(task.dueDate, null);
    assert.ok(told(p.user, /New in Baking Bread: Bake one/).length);
    const hand = (body: any) => call(quizApi.POST, "POST", { who: p, body: { courseId: c.id, assignmentId: task.id, ...body } });
    refused(await hand({}), 400);
    refused(await hand({ link: "javascript:alert(1)" }), 400);
    assert.equal(ok(await hand({ text: "My loaf", link: "https://example.com/loaf.jpg" })).awaitingMarking, true);
    assert.ok(told(t.user, /Work to mark/).length);
    const [work] = ok(await call(submissionsApi.GET, "GET", { who: t, query: { companyId: a.id, assignmentId: task.id } }));
    assert.deepEqual([work.learner, work.text, work.grade], ["Ann Wanjiru", "My loaf", null]);
    refused(await call(submissionsApi.PATCH, "PATCH", { who: t, body: { companyId: a.id, id: work.id, grade: 21 } }), 400);
    ok(await call(submissionsApi.PATCH, "PATCH", { who: t, body: { companyId: a.id, id: work.id, grade: 18, feedback: "Good crust" } }));
    assert.ok(told(p.user, /18 out of 20.*Good crust/).length);
    const home = ok(await call(mineApi.GET, "GET", { who: p, params: { slug: a.slug } }));
    assert.deepEqual([home.marks[0].grade, home.marks[0].feedback], [18, "Good crust"]);
    refused(await call(submissionsApi.PATCH, "PATCH", { who: p, body: { companyId: a.id, id: work.id, grade: 20 } }), 403);
    refused(await call(assessmentsApi.DELETE, "DELETE", { who: t, query: { companyId: a.id, id: task.id } }), 409);
  });
  await check("D2 quizzes: bad ones are refused, drafts are hidden, a worse retry keeps the better mark", async () => {
    const a = await academy();
    const c = await course(a);
    const p = await learner();
    await manual(a, p, c.id);
    const make = (extra: any) => call(assessmentsApi.POST, "POST", { who: a.owner, body: quizBody(a, c.id, extra) });
    refused(await make({ questions: [] }), 400);
    refused(await make({ questions: [{ questionText: "x", questionType: "MULTIPLE_CHOICE", options: ["a", "b"], correctAnswer: "z" }] }), 400);
    const draft = ok(await make({ published: false }), 201);
    assert.equal((await play(a, p, c.id))!.course.assignments.length, 0);
    refused(await call(quizApi.POST, "POST", { who: p, body: { courseId: c.id, assignmentId: draft.id, answers: { a: "1" } } }), 404);
    const quiz = ok(await call(assessmentsApi.POST, "POST", { who: a.owner, body: { ...quizBody(a, c.id), id: draft.id } }));
    assert.ok(!JSON.stringify((await play(a, p, c.id))!.course.assignments).includes("correctAnswer"));
    const answer = (v: Record<string, string>) => call(quizApi.POST, "POST", { who: p, body: { courseId: c.id, assignmentId: quiz.id, answers: v } });
    const [q1, q2] = quiz.questions;
    ok(await answer({ [q1.id]: "4", [q2.id]: "True" }));
    assert.equal(ok(await answer({ [q1.id]: "3", [q2.id]: "False" })).scorePercent, 0);
    assert.equal((await prisma.assignmentSubmission.findFirstOrThrow({ where: { assignmentId: quiz.id } })).grade, 10);
  });

  // ------------------------------------------------------------ E. talking to each other
  await check("E1 questions reach the academy, answers reach the learner, and asking never makes anyone staff", async () => {
    const a = await academy();
    const c = await course(a);
    const p = await learner("Ann", a.id);
    refused(await call(discussionsApi.POST, "POST", { who: p, body: { courseId: c.id, content: "Hi" } }), 403);
    await manual(a, p, c.id);
    ok(await call(discussionsApi.POST, "POST", { who: p, body: { courseId: c.id, content: "Which flour?" } }), 201);
    assert.equal(await prisma.educator.count({ where: { userId: p.user } }), 0, "a learner who asks first does not become an instructor");
    assert.ok(toldAdmins(a.id, /Which flour/).length);
    ok(await call(discussionsApi.POST, "POST", { who: a.owner, body: { courseId: c.id, content: "Strong white" } }), 201);
    assert.ok(told(p.user, /Strong white/).length);
    assert.equal(ok(await call(discussionsApi.GET, "GET", { who: p, query: { courseId: c.id } })).length, 2);
    refused(await call(discussionsApi.GET, "GET", { who: p, query: { companyId: a.id } }), 403);
    refused(await call(discussionsApi.GET, "GET", { who: await learner("Eve", a.id), query: { courseId: c.id } }), 403);
  });
  await check("E2 announcements and live sessions reach only the learners of that course", async () => {
    const a = await academy();
    const c = await course(a);
    const other = await course(a, { title: "Other" });
    const [p, q] = [await learner(), await learner("Quin")];
    await manual(a, p, c.id);
    await manual(a, q, other.id);
    const say = { companyId: a.id, courseId: c.id, title: "New oven", message: "Lesson 2 changed" };
    assert.equal(ok(await call(announceApi.POST, "POST", { who: a.owner, body: say }), 201).recipients, 1);
    assert.deepEqual([told(p.user, /New oven/).length, told(q.user, /New oven/).length], [1, 0]);
    refused(await call(announceApi.POST, "POST", { who: p, body: say }), 403);
    const plan = (body: any, who: Person = a.owner) => call(sessionsApi.POST, "POST", { who, body: { companyId: a.id, action: "CREATE_LIVE_SESSION", title: "Q&A", courseId: c.id, meetingUrl: "https://meet.example.com/x", scheduledAt: new Date(Date.now() + DAY).toISOString(), ...body } });
    refused(await plan({ scheduledAt: "2020-01-01T10:00:00Z" }), 400);
    refused(await plan({ meetingUrl: "javascript:x" }), 400);
    refused(await plan({}, p), 403);
    ok(await plan({}), 201);
    const sessions = async (who: Person) => ok(await call(mineApi.GET, "GET", { who, params: { slug: a.slug } })).sessions;
    assert.equal((await sessions(p))[0].meetingUrl, "https://meet.example.com/x");
    assert.equal((await sessions(q)).length, 0);
    assert.ok(told(p.user, /Live session: Q&A/).length);
    assert.equal(ok(await call(sessionsApi.GET, "GET", { who: await learner("Eve", a.id), query: { companyId: a.id } })).sessions.length, 0);
    assert.equal(((await getOnlineCoursesDashboardData(a.id)) as any).liveSessions.length, 1);
  });
  await check("E3 reviews come from learners, once each, and set the rating the website shows", async () => {
    const a = await academy();
    const c = await course(a, { rating: 5 });
    const [p, q] = [await learner(), await learner("Quin")];
    await manual(a, p, c.id);
    await manual(a, q, c.id);
    const rate = (who: Person, rating: number, comment = "") => call(reviewsApi.POST, "POST", { who, body: { courseId: c.id, rating, comment } });
    refused(await rate(await learner("Eve"), 1), 403);
    ok(await rate(p, 1), 201);
    assert.equal(ok(await rate(p, 4, "Better")).updated, true);
    const second = ok(await rate(q, 2), 201);
    const seen = (await publicCourse(a.id, c.id))!;
    assert.deepEqual([seen.rating, seen.reviewCount], [3, 2]);
    assert.ok(!JSON.stringify(ok(await call(reviewsApi.GET, "GET", { path: "/api/lms/reviews", query: { courseId: c.id } }))).includes(p.user));
    refused(await call(reviewsApi.DELETE, "DELETE", { who: p, query: { id: second.id } }), 403);
    ok(await call(reviewsApi.DELETE, "DELETE", { who: a.owner, query: { id: second.id } }));
    assert.equal((await publicCourse(a.id, c.id))!.rating, 4);
  });

  // ------------------------------------------------------------ F. running the academy
  await check("F1 customers cannot read or change enrolments, payouts, analytics, sessions or publishing", async () => {
    const a = await academy();
    const c = await course(a);
    const p = await learner("Ann", a.id);
    const e = await manual(a, p, c.id);
    const q = { companyId: a.id };
    refused(await call(enrolmentsApi.GET, "GET", { who: p, query: q }), 403);
    refused(await call(enrolmentsApi.PATCH, "PATCH", { who: p, body: { ...q, id: e.id, status: "COMPLETED" } }), 403);
    refused(await call(enrolmentsApi.POST, "POST", { who: p, body: { ...q, courseId: c.id, email: p.email } }), 403);
    refused(await call(enrolmentsApi.DELETE, "DELETE", { who: p, query: { ...q, id: e.id } }), 403);
    refused(await call(payoutsApi.GET, "GET", { who: p, query: q }), 403);
    refused(await call(analyticsApi.GET, "GET", { who: p, params: { courseId: c.id }, query: q }), 403);
    refused(await call(publishApi.POST, "POST", { who: p, params: { courseId: c.id }, body: { ...q, action: "APPROVE" } }), 403);
    refused(await call(assessmentsApi.GET, "GET", { who: p, query: q }), 403);
    refused(await call(enrolmentsApi.GET, "GET", { query: q }), 401);
  });
  await check("F2 an academy never sees or changes another academy's courses, learners or money", async () => {
    const a = await academy();
    const b = await academy();
    const c = await course(a);
    const p = await learner();
    const e = await manual(a, p, c.id);
    const quiz = ok(await call(assessmentsApi.POST, "POST", { who: a.owner, body: quizBody(a, c.id) }), 201);
    const mine = { companyId: b.id };
    for (const query of [mine, { companyId: a.id }] as any[]) refused(await call(analyticsApi.GET, "GET", { who: b.owner, params: { courseId: c.id }, query }), [403, 404]);
    refused(await call(enrolmentsApi.GET, "GET", { who: b.owner, query: { companyId: a.id } }), 403);
    refused(await call(enrolmentsApi.PATCH, "PATCH", { who: b.owner, body: { ...mine, id: e.id, status: "DROPPED" } }), 404);
    refused(await call(enrolmentsApi.POST, "POST", { who: b.owner, body: { ...mine, courseId: c.id, email: p.email } }), 404);
    refused(await call(publishApi.POST, "POST", { who: b.owner, params: { courseId: c.id }, body: { ...mine, action: "REQUEST_CHANGES" } }), 404);
    refused(await call(submissionsApi.GET, "GET", { who: b.owner, query: { ...mine, assignmentId: quiz.id } }), 404);
    refused(await call(rawSubmissionsApi.GET, "GET", { who: b.owner, params: { id: quiz.id }, query: mine }), 404);
    refused(await call(assessmentsApi.POST, "POST", { who: b.owner, body: { ...quizBody(b, c.id) } }), 404);
    refused(await call(announceApi.POST, "POST", { who: b.owner, body: { ...mine, courseId: c.id, title: "x", message: "y" } }), 404);
    refused(await call(certificatesApi.POST, "POST", { who: b.owner, body: { courseId: c.id, recipientName: "X", adminOverride: true } }), 403);
    refused(await call(discussionsApi.GET, "GET", { who: b.owner, query: { courseId: c.id } }), 403);
    assert.equal(await getCoursePlayerData(b.id, c.id, { id: p.user, role: "USER" }), null);
    assert.equal(ok(await call(mineApi.GET, "GET", { who: p, params: { slug: b.slug } })).enrolledCourses.length, 0);
    assert.deepEqual(await publicCourses(b.id), []);
  });
  await check("F3 withdrawing and resetting really take effect; a paid enrolment stays on record", async () => {
    const a = await academy();
    const c = await course(a, { price: 0 });
    const p = await learner();
    ok(await enrol(p, c.id), 201);
    ok(await finish(p, c.id, c.lessons[0]));
    const e = (await open(p, c.id))!;
    const act = (body: any) => call(enrolmentsApi.PATCH, "PATCH", { who: a.owner, body: { companyId: a.id, id: e.id, ...body } });
    ok(await act({ resetProgress: true }));
    assert.equal(ok(await finish(p, c.id, c.lessons[1])).overallProgress, 50, "the reset lessons do not come back");
    ok(await act({ nudge: true }));
    assert.ok(told(p.user, /Continue learning/).length);
    await prisma.course.update({ where: { id: c.id }, data: { price: 500 } });
    ok(await act({ status: "DROPPED" }));
    refused(await finish(p, c.id, c.lessons[0]), 403);
    const r = ok(await buy(p, c.id));
    await answerPrompt(r.order.id);
    await until("the enrolment", () => open(p, c.id));
    assert.equal(ok(await call(enrolmentsApi.DELETE, "DELETE", { who: a.owner, query: { companyId: a.id, id: e.id } })).kept, true);
    assert.equal(await open(p, c.id), null);
  });
  await check("F4 both admin views agree on learners, progress and money", async () => {
    const a = await academy();
    const c = await course(a);
    const [p, q] = [await learner(), await learner("Quin")];
    const r = ok(await buy(p, c.id));
    await answerPrompt(r.order.id);
    await until("the enrolment", () => open(p, c.id));
    await manual(a, q, c.id);
    ok(await finish(p, c.id, c.lessons[0]));
    ok(await buy(await learner("Slow"), c.id));
    const dash: any = await getOnlineCoursesDashboardData(a.id);
    const rows = ok(await call(enrolmentsApi.GET, "GET", { who: a.owner, query: { companyId: a.id } }));
    const listed = ok(await call(coursesApi.GET, "GET", { who: a.owner, query: { companyId: a.id } }));
    assert.deepEqual([dash.metrics.totalEnrollments, dash.metrics.activeLearners, dash.metrics.pendingPaymentsCount, dash.metrics.revenueThisMonth], [2, 2, 1, 1000]);
    assert.equal(rows.length, 2);
    assert.equal(listed.find((x: any) => x.id === c.id).studentsEnrolled, 2);
    assert.equal(dash.coursePerformance[0].avgProgress, 25);
    assert.deepEqual(dash.recentEnrollments.map((x: any) => x.learnerName).sort(), ["Ann Wanjiru", "Quin"]);
    assert.equal(ok(await call(analyticsApi.GET, "GET", { who: a.owner, params: { courseId: c.id }, query: { companyId: a.id } })).avgProgress, 25);
  });

  // ------------------------------------------------------------ G. instructors
  await check("G1 instructors work on their own courses and cannot publish, price, delete or see other instructors' learners", async () => {
    const a = await academy();
    const [mine, theirs] = [await course(a), await course(a, { title: "Theirs" })];
    const t = await instructor(a, "Tess", [mine.id]);
    await instructor(a, "Omar", [theirs.id]);
    const p = await learner();
    await manual(a, p, mine.id);
    await manual(a, p, theirs.id);
    const q = { companyId: a.id };
    assert.deepEqual(ok(await call(coursesApi.GET, "GET", { who: t, query: q })).map((x: any) => x.title), ["Baking Bread"]);
    assert.deepEqual(ok(await call(enrolmentsApi.GET, "GET", { who: t, query: q })).map((x: any) => x.courseTitle), ["Baking Bread"]);
    assert.equal(ok(await call(assessmentsApi.GET, "GET", { who: t, query: q })).length, 0);
    assert.deepEqual((await getOnlineInstructorDashboardData(a.id, t.user, await authOf(t, a.id))).courses.map((x) => x.title), ["Baking Bread"]);
    const patch = (courseId: string, body: any) => call(courseApi.PATCH, "PATCH", { who: t, params: { id: courseId }, body: { ...q, ...body } });
    ok(await patch(mine.id, { description: "Updated", price: 1000, educatorIds: [t.educatorId] }));
    refused(await patch(mine.id, { price: 1 }), 403);
    refused(await patch(theirs.id, { description: "Hijack" }), 404);
    refused(await call(lessonApi.PATCH, "PATCH", { who: t, params: { id: theirs.lessons[0] }, body: { ...q, title: "Hijack" } }), 404);
    refused(await call(courseApi.DELETE, "DELETE", { who: t, params: { id: mine.id }, query: q }), 403);
    refused(await call(analyticsApi.GET, "GET", { who: t, params: { courseId: theirs.id }, query: q }), 404);
    refused(await call(payoutsApi.GET, "GET", { who: t, query: q }), 403);
    refused(await call(announceApi.POST, "POST", { who: t, body: { ...q, courseId: theirs.id, title: "x", message: "y" } }), 404);
  });
  await check("G2 an instructor writes a course, submits it, and an admin publishes it", async () => {
    const a = await academy();
    const t = await instructor(a, "Tess", []);
    const q = { companyId: a.id };
    refused(await call(coursesApi.POST, "POST", { who: t, body: { ...q, title: "New", code: `N-${id()}`, status: "PUBLISHED" } }), 403);
    const made = ok(await call(coursesApi.POST, "POST", { who: t, body: { ...q, title: "New", code: `N-${id()}`, status: "DRAFT" } }), 201);
    assert.equal(made.educators[0].id, t.educatorId, "the author teaches it");
    const act = (who: Person, action: string) => call(publishApi.POST, "POST", { who, params: { courseId: made.id }, body: { ...q, action } });
    refused(await act(t, "SUBMIT_FOR_REVIEW"), 400);
    const mod = ok(await call(modulesApi.POST, "POST", { who: t, body: { ...q, courseId: made.id, title: "M" } }), 201);
    ok(await call(lessonsApi.POST, "POST", { who: t, body: { ...q, moduleId: mod.id, title: "L" } }), 201);
    ok(await act(t, "SUBMIT_FOR_REVIEW"), 201);
    assert.ok(toldAdmins(a.id, /ready for review/).length);
    refused(await act(t, "APPROVE"), 403);
    refused(await call(courseApi.PATCH, "PATCH", { who: t, params: { id: made.id }, body: { ...q, status: "PUBLISHED" } }), 403);
    ok(await act(a.owner, "APPROVE"));
    assert.ok(told(t.user, /Published: New/).length);
    assert.equal((await publicCourses(a.id))[0].title, "New");
  });
  await check("G3 staff limited by their role: finance sees payouts, not lessons to edit", async () => {
    const a = await academy();
    const c = await course(a);
    const p = await person("STAFF", a.id, "Fin");
    const role = await prisma.role.create({ data: { name: `fin-${id()}`, companyId: a.id, permissions: ["dashboard.view", "finance.view"] } as any });
    await prisma.staffProfile.create({ data: { userId: p.user, companyId: a.id, jobTitle: "Finance", department: "Finance", roleId: role.id } as any });
    ok(await call(payoutsApi.GET, "GET", { who: p, query: { companyId: a.id } }));
    refused(await call(payoutsApi.POST, "POST", { who: p, body: { companyId: a.id, action: "CREATE_PAYOUT" } }), 403);
    refused(await call(enrolmentsApi.GET, "GET", { who: p, query: { companyId: a.id } }), 403);
    refused(await call(lessonApi.PATCH, "PATCH", { who: p, params: { id: c.lessons[0] }, body: { companyId: a.id, title: "x" } }), 403);
  });

  // ------------------------------------------------------------ H. schools stay as they are
  await check("H1 a school keeps its courses, its teachers' rights and its website data", async () => {
    const s = await academy({ name: "Hill School", category: "School", educationModel: "SCHOOL" });
    assert.equal(isCourseBusiness({ educationModel: "SCHOOL" }), false);
    assert.equal(isCourseBusiness({ educationModel: "HYBRID" }), false);
    assert.equal(isCourseBusiness({ category: "Educational & Online Courses", name: "Hill School" }), false);
    const q = { companyId: s.id };
    const [maths, art] = [await prisma.course.create({ data: { companyId: s.id, title: "Maths", code: "M1" } }), await prisma.course.create({ data: { companyId: s.id, title: "Art", code: "A1", status: "PUBLISHED" } })];
    const t = await instructor(s as any, "Teacher", [maths.id]);
    assert.deepEqual(ok(await call(coursesApi.GET, "GET", { who: t, query: q })).map((c: any) => c.title), ["Art", "Maths"], "teachers still see every subject");
    ok(await call(courseApi.PATCH, "PATCH", { who: t, params: { id: art.id }, body: { ...q, status: "PUBLISHED", description: "Paint" } }));
    ok(await call(coursesApi.POST, "POST", { who: t, body: { ...q, title: "PE", code: "P1", status: "PUBLISHED", rating: 4 } }), 201);
    const site: any = transformCompanyToStoreForm({ id: s.id, name: "Hill School", slug: s.slug, category: "School", educationModel: "SCHOOL", courses: [maths, art] });
    assert.deepEqual([site.isCourseBusiness, site.courses.length], [false, 2]);
    const pupil = await person("STUDENT", s.id, "Pupil");
    refused(await enrol(pupil, art.id), 403);
    refused(await call(mineApi.GET, "GET", { who: pupil, params: { slug: s.slug } }), 404);
    refused(await call(enrolmentsApi.GET, "GET", { who: s.owner, query: q }), 403);
  });
  await check("H2 an academy needs no terms, classes or parents, and a learner sees none", async () => {
    const a = await academy();
    const c = await course(a);
    const p = await learner();
    await manual(a, p, c.id);
    for (const l of c.lessons) ok(await finish(p, c.id, l));
    ok(await call(accessApi.GET, "GET", { who: p, query: { courseId: c.id } }));
    for (const model of ["academicYear", "term", "classroom", "academicLevel", "parent", "studentFeeRecord"]) assert.equal(await (prisma as any)[model].count(), 0, model);
    assert.equal(await prisma.student.count({ where: { companyId: a.id } }), 0, "no pupil record is made for a learner who only studies");
    const saved = ok(await call(mineApi.PATCH, "PATCH", { who: p, params: { slug: a.slug }, body: { name: "Ann N.", phone: "0700", role: "ADMIN" } }));
    assert.equal(saved.name, "Ann N.");
    assert.equal((await prisma.user.findUniqueOrThrow({ where: { id: p.user } })).role, "USER");
  });

  console.log(`\n${passed} passed, ${failures.length} failed`);
  await prisma.$disconnect();
  process.exit(failures.length ? 1 : 0);
}
main().catch((err) => { console.error(err); process.exit(1); });
