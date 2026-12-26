/**
 * tests/school-management-business.test.ts
 *
 * A school's work through the real API routes and a real database: applications, registers, marks, report cards, fees,
 * notices, family messages, who may see what, and keeping schools apart from each other and from online academies.
 * Needs a disposable local MongoDB replica set:
 *
 *   TEST_DATABASE_URL="mongodb://127.0.0.1:27017/school_test?replicaSet=rs0" npm run test:school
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
Object.assign(process.env, { WHATSAPP_API_URL: "", SMS_API_KEY: "", CRON_SECRET: "" });

import assert from "node:assert/strict";
import { randomBytes } from "crypto";
import { encode } from "next-auth/jwt";
import { NextRequest } from "next/server";
import * as nextAuth from "next-auth/next";
// Outside a running Next.js server this has no store to work with.
const cacheModule = require.resolve("next/cache");
require(cacheModule);
require.cache[cacheModule]!.exports = { unstable_cache: (fn: any) => fn, revalidateTag: () => {}, revalidatePath: () => {} };

import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
(globalThis as any).React = React;
import prisma from "../server/db/prismadb";
import { NotificationService } from "../lib/notifications/notificationService";
import { processMpesaC2bCallback } from "../lib/whatsapp/payments/mpesaCallbackHandler";
import { getParentPortalData, getStudentPortalData } from "../lib/school/portalData";
import { getStudentDashboardData } from "../lib/multi-vertical-dashboard-service";
import StudentDashboard from "../components/admin/StudentDashboard";
import { getSchoolReports } from "../lib/school/schoolReports";
import { getSchoolDashboardStats, generateReportCard } from "../lib/school/schoolService";
import { getTeacherHomework, getTeacherPupils, getTeachingMaterials } from "../lib/school/teacherPages";
import { openApplication } from "../lib/school/admissions";
import { isCourseBusiness, isSchoolBusiness, schoolPageFor } from "../lib/lms/courseBusiness";
import { resolveVerticalTaxonomy } from "../lib/vertical-dashboard-resolver";
import { resolveAuthorizationContext } from "../lib/rbac";
import { transformCompanyToStoreForm } from "../utils/transformPrismaToStoreForm";
import * as inquiriesApi from "../app/api/admin/inquiries/route";
import * as studentsApi from "../app/api/admin/students/route";
import * as studentApi from "../app/api/admin/students/[id]/route";
import * as parentsApi from "../app/api/admin/parents/route";
import * as attendanceApi from "../app/api/admin/attendance/route";
import * as teacherAttendanceApi from "../app/api/teacher/academic-levels/[academicLevelId]/attendance/route";
import * as gradesApi from "../app/api/admin/grades/route";
import * as bulkGradesApi from "../app/api/school/grades/bulk/route";
import * as teacherWorkApi from "../app/api/teacher/courses/[courseId]/assignments/route";
import * as teacherReportApi from "../app/api/teacher/courses/[courseId]/reports/route";
import * as submitApi from "../app/api/school/assignments/submit/route";
import * as markWorkApi from "../app/api/admin/assignment-submissions/[id]/route";
import * as markExamApi from "../app/api/admin/exam-submissions/[id]/route";
import * as studentAiApi from "../app/api/school/[slug]/student-ai/route";
import * as studentPortalApi from "../app/api/school/[slug]/student-portal/route";
import * as parentPortalApi from "../app/api/school/[slug]/parent-portal/route";
import * as studentGradesApi from "../app/api/student/grades/route";
import * as parentAttendanceApi from "../app/api/parent/student-attendance/route";
import * as termApi from "../app/api/school/term-closing/route";
import * as announcementsApi from "../app/api/admin/announcements/route";
import * as messagesApi from "../app/api/school/parent-messages/route";
import * as feesApi from "../app/api/admin/fees/route";
import * as feePaymentApi from "../app/api/admin/student-fee-records/[id]/payments/route";
import * as financeSummaryApi from "../app/api/admin/school-finance/summary/route";
import * as reportsApi from "../app/api/admin/school-reports/route";
import * as broadsheetApi from "../app/api/admin/cbc/broadsheet/route";
import * as reportCardApi from "../app/api/admin/students/[id]/report-card/route";
import * as pdfApi from "../app/api/documents/[type]/[id]/pdf/route";
import * as zipApi from "../app/api/school/reports/bulk-zip/route";

const notices: any[] = [];
(NotificationService as any).publishEvent = async (e: any) => (notices.push(e), { success: true });
const told = (userId: string, text: RegExp) => notices.some((n) => n.recipientPolicy?.userIds?.includes(userId) && text.test(`${n.title} ${n.message}`));

let visitor: any = null;
Object.defineProperty(nextAuth, "getServerSession", { value: async () => (visitor ? { user: visitor } : null), configurable: true });
globalThis.fetch = (async (input: any) => { throw new Error(`network blocked in tests: ${String(input?.url || input)}`); }) as any;

const id = () => randomBytes(12).toString("hex");
const code = () => randomBytes(5).toString("hex").toUpperCase();
let ip = 0;
async function person(role: string, companyId: string | null, name = role) {
  const user = id();
  const email = `${user}@example.com`;
  await prisma.$runCommandRaw({ insert: "User", documents: [{ _id: { $oid: user }, name, email, role, status: "ACTIVE", isActive: true, authVersion: 1, emailVerified: true, ...(companyId ? { companyId: { $oid: companyId } } : {}) }] as any });
  const token = await encode({ token: { id: user, sub: user, name, email, role, companyId, isActive: true } as any, secret: process.env.NEXTAUTH_SECRET! });
  return { user, token, email, name, role, companyId, session: { id: user, name, email, role, companyId, isActive: true } };
}
type Person = Awaited<ReturnType<typeof person>>;
interface Call { who?: Person | null; params?: any; query?: Record<string, string>; body?: any }
async function call(handler: any, method: string, { who, params, query, body }: Call = {}) {
  const target = new URL("http://localhost/api/x");
  for (const [k, v] of Object.entries(query || {})) target.searchParams.set(k, v);
  visitor = who?.session || null;
  const req = new NextRequest(target, {
    method,
    headers: { origin: "http://localhost:3000", "x-forwarded-for": `10.1.${++ip >> 8}.${ip & 255}`, ...(who ? { authorization: `Bearer ${who.token}` } : {}), ...(body ? { "content-type": "application/json" } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
  } as any);
  const res: Response = await handler(req, { params: Promise.resolve(params || {}) });
  const isJson = (res.headers.get("content-type") || "").includes("json");
  return { status: res.status, json: isJson ? await res.json() : null, text: isJson ? null : await res.text() };
}
const ok = (r: any, status = 200) => { assert.equal(r.status, status, JSON.stringify(r.json)); return r.json?.data ?? r.json; };
const refused = (r: any, ...statuses: number[]) => assert.ok((statuses.length ? statuses : [401, 403, 404]).includes(r.status), `expected a refusal, got ${r.status} ${JSON.stringify(r.json)?.slice(0, 300)}`);
async function until(what: string, probe: () => any) {
  for (let i = 0; i < 150; i++) { const v = await probe(); if (v) return v; await new Promise((r) => setTimeout(r, 40)); }
  throw new Error(`Timed out waiting for ${what}`);
}

const only = process.argv[2] ? new RegExp(process.argv[2]) : null;
let passed = 0;
const failures: string[] = [];
async function check(name: string, fn: () => Promise<void>) {
  if (only && !only.test(name)) return;
  try { await fn(); passed++; console.log(`  PASS ${name}`); }
  catch (err: any) { failures.push(name); console.error(`  FAIL ${name}\n       ${err?.stack?.split("\n").slice(0, 4).join("\n       ") || err}`); }
}

async function prepareDatabase() {
  // A collection cannot be made inside a transaction that races another.
  const have = new Set(((await prisma.$runCommandRaw({ listCollections: 1, nameOnly: true, cursor: { batchSize: 1000 } })) as any).cursor.firstBatch.map((c: any) => c.name));
  const need = ["User", "Company", "Role", "StaffProfile", "Student", "Parent", "Educator", "HeadTeacher", "AcademicYear", "Term", "AcademicLevel", "Classroom", "StudentAcademicLevel", "Course", "Module", "Lesson", "CourseEnrollment", "CourseMaterial",
    "CourseEducatorAssignment", "EducatorAcademicLevelAssignment", "CourseAssignment", "CourseAssignmentQuestion", "AssignmentSubmission", "Exam", "ExamQuestion", "ExamSubmission", "Grade", "GradeAmendment", "ReportCardSnapshot", "AttendanceRecord",
    "FeeItem", "StudentFeeRecord", "SchoolFeePaymentLink", "Announcement", "Event", "Conversation", "ConversationParticipant", "Message", "Inquiry", "Payment", "AuditLog", "AIAgentMemory"];
  for (const name of need) if (!have.has(name)) await prisma.$runCommandRaw({ create: name });
}

const day = (offset = 0) => new Date(Date.now() + offset * 86400000);
/** A school with two classes, a teacher for each, and three pupils in two families. */
async function school(over: any = {}) {
  const slug = `hill-${id()}`;
  const owner = await person("ADMIN", null, "Owner");
  const company = await prisma.company.create({ data: { name: "Hill School", slug, category: "School Management", educationModel: "SCHOOL", contactEmail: "office@example.com", userId: owner.user, currency: "KES", ...over } as any });
  await prisma.user.update({ where: { id: owner.user }, data: { companyId: company.id } });
  Object.assign(owner, await tokenFor(owner, company.id));
  const c = company.id;
  const year = await prisma.academicYear.create({ data: { companyId: c, name: "2026", startDate: day(-60), endDate: day(200), isActive: true } });
  const term = await prisma.term.create({ data: { companyId: c, academicYearId: year.id, name: "Term 1", startDate: day(-60), endDate: day(30), termNumber: 1, isActive: true } });
  const level = await prisma.academicLevel.create({ data: { companyId: c, name: "Grade 4" } });
  const [red, blue] = [await prisma.classroom.create({ data: { companyId: c, name: "4 Red", academicLevelId: level.id } }), await prisma.classroom.create({ data: { companyId: c, name: "4 Blue", academicLevelId: level.id } })];
  const [maths, art] = [await prisma.course.create({ data: { companyId: c, title: "Maths", code: "MA" } }), await prisma.course.create({ data: { companyId: c, title: "Art", code: "AR" } })];
  const teacher = async (name: string, courseId: string, classRoomId: string) => {
    const p = await person("EDUCATOR", c, name);
    const educator = await prisma.educator.create({ data: { userId: p.user, companyId: c, loginCode: code() } as any });
    await prisma.courseEducatorAssignment.create({ data: { educatorId: educator.id, courseId, classRoomId } as any });
    await prisma.educatorAcademicLevelAssignment.create({ data: { educatorId: educator.id, academicLevelId: level.id, classRoomId, companyId: c } as any });
    return { ...p, educator: educator.id };
  };
  const family = async (name: string) => { const p = await person("PARENT", c, name); return { ...p, parent: (await prisma.parent.create({ data: { userId: p.user, companyId: c, loginCode: code(), phone: "0712000000" } })).id }; };
  const pupil = async (firstName: string, parentId: string, room: any, courseId: string) => {
    const p = await person("STUDENT", c, firstName);
    const s = await prisma.student.create({ data: { userId: p.user, companyId: c, firstName, lastName: "Pupil", loginCode: code(), admissionNumber: `ADM${code()}`, parentId, currentClass: room.name } as any });
    await prisma.studentAcademicLevel.create({ data: { studentId: s.id, academicLevelId: level.id, classRoomId: room.id, year: "2026", term: "Term 1" } as any });
    await prisma.courseEnrollment.create({ data: { studentId: s.id, courseId } as any });
    return { ...p, id: s.id, admissionNumber: s.admissionNumber };
  };
  const [tRed, tBlue] = [await teacher("Tina Red", maths.id, red.id), await teacher("Bob Blue", art.id, blue.id)];
  const [mum, dad] = [await family("Mum One"), await family("Dad Two")];
  const amy = await pupil("Amy", mum.parent, red, maths.id);
  const ben = await pupil("Ben", mum.parent, blue, art.id);
  const cat = await pupil("Cat", dad.parent, red, maths.id);
  return { id: c, slug, company, owner, year, term, level, red, blue, maths, art, tRed, tBlue, mum, dad, amy, ben, cat };
}
async function tokenFor(p: Person, companyId: string) {
  const token = await encode({ token: { id: p.user, sub: p.user, name: p.name, email: p.email, role: p.role, companyId, isActive: true } as any, secret: process.env.NEXTAUTH_SECRET! });
  return { token, companyId, session: { ...p.session, companyId } };
}
type School = Awaited<ReturnType<typeof school>>;
const examFor = (s: School, over: any = {}) => prisma.exam.create({ data: { title: "Mid term", courseId: s.maths.id, companyId: s.id, date: day(-1), totalPoints: 50, createdByEducatorId: s.tRed.educator, academicLevelId: s.level.id, termId: s.term.id, academicYearId: s.year.id, ...over } as any });
const mark = (s: School, who: Person, studentId: string, score: number, over: any = {}) => call(gradesApi.POST, "POST", { who, body: { companyId: s.id, courseId: s.maths.id, studentId, score, ...over } });

async function main() {
  await prepareDatabase();
  console.log("\nSCHOOL MANAGEMENT\n");

  // ------------------------------------------------------------ A. admissions
  await check("A1 a website application reaches the office, which enrols the child with its parent", async () => {
    const s = await school();
    const apply = (application: any, over: any = {}) => call(inquiriesApi.POST, "POST", { body: { companyId: s.id, kind: "ADMISSION", clientName: "Pat Guardian", clientEmail: "pat@example.com", clientPhone: "0700111222", message: "Hello", application, ...over } });
    const receipt = ok(await apply({ childFirstName: "Dan", childLastName: "New", level: "Grade 4", dateOfBirth: "2016-04-02" }), 201);
    assert.deepEqual(Object.keys(receipt).sort(), ["id", "propertyName", "status"], "a visitor gets a receipt, not the office's record");
    ok(await apply({ childFirstName: "Dan", childLastName: "New", level: "Grade 4" }));
    ok(await apply({ childFirstName: "Eve", childLastName: "New", level: "Grade 4" }), 201);
    assert.equal(await prisma.inquiry.count({ where: { companyId: s.id } }), 2, "sent twice counts once; a second child is a second application");
    refused(await apply(undefined), 400);
    assert.ok(notices.some((n) => n.companyId === s.id && /Application for a place/.test(n.title) && n.actionUrl === `/admin/${s.slug}/inquiries`));

    const open = await openApplication(s.id, receipt.id);
    assert.equal(open?.childFirstName, "Dan");
    const made = ok(await call(studentsApi.POST, "POST", { who: s.owner, body: { companyId: s.id, firstName: "Dan", lastName: "New", academicLevelId: s.level.id, classRoomId: s.red.id, applicationId: receipt.id } }), 201);
    const pupil = await prisma.student.findUniqueOrThrow({ where: { id: made.id }, include: { parent: { include: { user: true } } } });
    assert.deepEqual([pupil.companyId, pupil.currentClass, pupil.parent?.user?.email, pupil.parent?.user?.role, pupil.parent?.companyId], [s.id, "4 Red", "pat@example.com", "PARENT", s.id]);
    assert.equal((await prisma.inquiry.findUniqueOrThrow({ where: { id: receipt.id } })).status, "Responded");
    assert.equal(await openApplication(s.id, receipt.id), null);
    refused(await call(studentsApi.POST, "POST", { who: s.owner, body: { companyId: s.id, firstName: "Dan", lastName: "New", applicationId: receipt.id } }), 409);
    const second = await prisma.inquiry.findFirstOrThrow({ where: { companyId: s.id, status: "New" } });
    ok(await call(studentsApi.POST, "POST", { who: s.owner, body: { companyId: s.id, firstName: "Eve", lastName: "New", applicationId: second.id } }), 201);
    assert.equal(await prisma.parent.count({ where: { companyId: s.id, user: { email: "pat@example.com" } } }), 1, "one parent for both children");
  });
  await check("A2 other businesses take no applications, and no school enrols from another's", async () => {
    const [s, other] = [await school(), await school()];
    const academy = await prisma.company.create({ data: { name: "Net Academy", slug: `net-${id()}`, category: "Online Courses", educationModel: "ONLINE_COURSES", contactEmail: "a@example.com", userId: s.owner.user } as any });
    const body = { kind: "ADMISSION", clientName: "P", clientEmail: "p@example.com", message: "x", application: { childFirstName: "A", childLastName: "B", level: "1" } };
    refused(await call(inquiriesApi.POST, "POST", { body: { ...body, companyId: academy.id } }), 400);
    const made = ok(await call(inquiriesApi.POST, "POST", { body: { ...body, companyId: other.id } }), 201);
    refused(await call(studentsApi.POST, "POST", { who: s.owner, body: { companyId: s.id, firstName: "A", lastName: "B", applicationId: made.id } }), 409);
    assert.equal(await prisma.student.count({ where: { companyId: s.id } }), 3);
    ok(await call(inquiriesApi.POST, "POST", { body: { companyId: academy.id, clientName: "P", clientEmail: "p@example.com", message: "A question" } }), 201);
  });
  await check("A3 adding a pupil or parent never takes over someone else's account", async () => {
    const [s, other] = [await school(), await school()];
    const add = (email: string) => call(studentsApi.POST, "POST", { who: s.owner, body: { companyId: s.id, firstName: "X", lastName: "Y", email } });
    for (const p of [s.tRed, other.owner, other.amy]) refused(await add(p.email), 409);
    assert.equal((await prisma.user.findUniqueOrThrow({ where: { id: s.tRed.user } })).role, "EDUCATOR");
    ok(await call(parentsApi.POST, "POST", { who: s.owner, body: { companyId: s.id, name: "New Parent", email: `${id()}@example.com`, phone: "07" } }), 201);
    ok(await add(`${id()}@example.com`), 201);
  });

  // ------------------------------------------------------------ B. attendance
  await check("B1 a register is saved once a day, seen by the parent, and an absence is told", async () => {
    const s = await school();
    const today = day().toISOString().slice(0, 10);
    const take = (statuses: any) => call(teacherAttendanceApi.POST, "POST", { who: s.tRed, params: { academicLevelId: s.level.id }, query: { classId: s.red.id }, body: { date: today, classId: s.red.id, attendanceRecords: statuses } });
    ok(await take({ [s.amy.id]: { status: "PRESENT" }, [s.cat.id]: { status: "PRESENT" } }));
    ok(await take({ [s.amy.id]: { status: "ABSENT", reason: "Unwell" }, [s.cat.id]: { status: "PRESENT" } }));
    ok(await call(attendanceApi.POST, "POST", { who: s.owner, body: { companyId: s.id, date: today, records: [{ studentId: s.cat.id, status: "TARDY" }] } }));
    const rows = await prisma.attendanceRecord.findMany({ where: { studentId: { in: [s.amy.id, s.cat.id] } } });
    assert.equal(rows.length, 2, "teacher and office correct the same entry");
    assert.ok(rows.every((r) => r.companyId === s.id));
    await until("the absence notice", () => told(s.mum.user, /Amy/));
    assert.ok(!told(s.dad.user, /Amy/));
    const seen = ok(await call(attendanceApi.GET, "GET", { who: s.owner, query: { companyId: s.id, date: today } }));
    assert.deepEqual([seen.stats.absent, seen.stats.tardy, seen.stats.unmarked], [1, 1, 1]);
    const portal: any = await getParentPortalData(s.company as any, await prisma.parent.findUniqueOrThrow({ where: { id: s.mum.parent } }));
    const [amy, ben] = ["Amy", "Ben"].map((n) => portal.children.find((c: any) => c.firstName === n));
    assert.deepEqual([amy.attendance.rate, amy.attendance.absent, ben.attendance.rate], [0, 1, null], "no register is not a perfect record");
  });
  await check("B2 a teacher's register covers their own class only", async () => {
    const s = await school();
    const r = await call(teacherAttendanceApi.POST, "POST", { who: s.tRed, params: { academicLevelId: s.level.id }, query: { classId: s.blue.id }, body: { date: "2026-02-02", classId: s.blue.id, attendanceRecords: { [s.ben.id]: { status: "ABSENT" } } } });
    refused(r, 403);
    const list = ok(await call(attendanceApi.GET, "GET", { who: s.tRed, query: { companyId: s.id } }));
    assert.deepEqual(list.students.map((x: any) => x.id).sort(), [s.amy.id, s.cat.id].sort());
    for (const who of [s.mum, s.amy]) refused(await call(attendanceApi.POST, "POST", { who, body: { companyId: s.id, records: [{ studentId: s.amy.id, status: "PRESENT" }] } }));
  });

  // ------------------------------------------------------------ C. assessment
  await check("C1 an exam mark stays with staff until the term is published, then reaches family and report card", async () => {
    const s = await school();
    const exam = await examFor(s);
    const saved = ok(await mark(s, s.tRed, s.amy.id, 40, { assessmentId: exam.id, assessmentType: "EXAM" }), 201);
    assert.deepEqual([saved.maxScore, saved.termId, saved.isPublished], [50, s.term.id, false]);
    refused(await mark(s, s.tRed, s.amy.id, 51, { assessmentId: exam.id, assessmentType: "EXAM" }), 400);
    ok(await mark(s, s.tRed, s.amy.id, 45, { assessmentId: exam.id, assessmentType: "EXAM" }), 201);
    assert.equal(await prisma.grade.count({ where: { studentId: s.amy.id } }), 1, "a corrected mark replaces the first");

    const family = async () => (await getParentPortalData(s.company as any, await prisma.parent.findUniqueOrThrow({ where: { id: s.mum.parent } })) as any).children.find((c: any) => c.firstName === "Amy").grades;
    const own = async () => (await getStudentPortalData(s.company as any, await prisma.student.findUniqueOrThrow({ where: { id: s.amy.id } })) as any).grades;
    assert.deepEqual([(await family()).length, (await own()).length], [0, 0]);
    assert.equal(ok(await call(studentGradesApi.GET, "GET", { who: s.amy })).detailedGrades.length, 0);
    refused(await call(termApi.POST, "POST", { who: s.tRed, body: { companyId: s.id, termId: s.term.id, action: "PUBLISH", forceClose: true } }), 403);
    ok(await call(termApi.POST, "POST", { who: s.owner, body: { companyId: s.id, termId: s.term.id, action: "PUBLISH", forceClose: true } }));
    assert.equal((await family())[0].numericScore, 90);
    assert.equal((await own())[0].score, 90);
    const card: any = await generateReportCard(s.amy.id, s.term.id, s.id);
    assert.ok(JSON.stringify(card).includes("90") && !JSON.stringify(card).includes("45,"), JSON.stringify(card));
    assert.ok(await prisma.reportCardSnapshot.count({ where: { studentId: s.amy.id, termId: s.term.id } }) === 1);
    ok(await mark(s, s.tRed, s.amy.id, 44, { assessmentId: exam.id, assessmentType: "EXAM" }), 201);
    assert.equal(await prisma.gradeAmendment.count({ where: { studentId: s.amy.id } }), 1, "a change after release is kept on record");
  });
  await check("C2 homework: set, handed in, marked, and seen by the pupil and parent", async () => {
    const s = await school();
    const work = ok(await call(teacherWorkApi.POST, "POST", { who: s.tRed, params: { courseId: s.maths.id }, body: { title: "Fractions", courseId: s.maths.id, educatorId: s.tRed.user, status: "HOMEWORK", dueDate: day(2).toISOString(), maxGrade: 20, isPublished: true } }), 201);
    const draft = ok(await call(teacherWorkApi.POST, "POST", { who: s.tRed, params: { courseId: s.maths.id }, body: { title: "Draft", courseId: s.maths.id, educatorId: s.tRed.user, status: "HOMEWORK", dueDate: day(2).toISOString(), maxGrade: 20, isPublished: false } }), 201);
    const shown = async () => (await getStudentPortalData(s.company as any, await prisma.student.findUniqueOrThrow({ where: { id: s.amy.id } })) as any).courses.find((c: any) => c.title === "Maths").assignments;
    assert.deepEqual((await shown()).map((a: any) => a.title), ["Fractions"]);
    const hand = (who: Person, studentId: string, assignmentId = work.id) => call(submitApi.POST, "POST", { who, body: { studentId, assignmentId, courseId: s.maths.id, submissionContent: "1/2" } });
    refused(await hand(s.cat, s.amy.id));
    refused(await hand(s.dad, s.amy.id));
    refused(await hand(s.amy, s.amy.id, draft.id));
    const sub = ok(await hand(s.amy, s.amy.id));
    refused(await call(markWorkApi.PATCH, "PATCH", { who: s.tBlue, params: { id: sub.id }, body: { companyId: s.id, grade: 18 } }), 403);
    refused(await call(markWorkApi.PATCH, "PATCH", { who: s.amy, params: { id: sub.id }, body: { companyId: s.id, grade: 20 } }));
    ok(await call(markWorkApi.PATCH, "PATCH", { who: s.tRed, params: { id: sub.id }, body: { companyId: s.id, grade: 18, comments: "Good" } }));
    const mine = (await shown())[0];
    assert.deepEqual([mine.submitted, mine.grade, mine.feedback], [true, 18, "Good"]);
    const portal: any = await getParentPortalData(s.company as any, await prisma.parent.findUniqueOrThrow({ where: { id: s.mum.parent } }));
    assert.equal(portal.children.find((c: any) => c.firstName === "Amy").grades[0].numericScore, 90);
    const teacherList = await getTeacherHomework(s.tRed.session, s.id);
    assert.deepEqual(teacherList.homework.map((h) => [h.title, h.status, h.toMark]).sort(), [["Draft", "Draft", 0], ["Fractions", "Open", 0]]);
  });
  await check("C3 an online exam sends no answers, is marked by the server and is taken once", async () => {
    const s = await school();
    const exam = await examFor(s, { isOnline: true, isPublished: true, autoGrade: true, date: day(-0.01) });
    const q = await prisma.examQuestion.create({ data: { examId: exam.id, questionText: "2+2?", questionType: "MULTIPLE_CHOICE", options: ["3", "4"], correctAnswer: "4", points: 5, order: 1 } as any });
    const portal = await call(studentPortalApi.GET, "GET", { who: s.amy, params: { slug: s.slug } });
    const raw = JSON.stringify(portal.json);
    assert.ok(raw.includes("2+2?") && !raw.includes("correctAnswer"), "the paper is sent without its answers");
    const take = (answer: string) => call(studentAiApi.POST, "POST", { who: s.amy, params: { slug: s.slug }, body: { action: "COMPLETE_ASSESSMENT", studentId: s.amy.id, assessmentType: "EXAM", examId: exam.id, courseId: s.maths.id, subject: "Maths", topic: "Mid term", questions: [{ id: q.id, questionText: "2+2?", correctAnswer: "3", options: ["3", "4"], points: 5 }], studentAnswers: { [q.id]: answer } } });
    const wrong = await take("3");
    assert.equal(wrong.status, 200, JSON.stringify(wrong.json));
    assert.equal(wrong.json.percentage, 0, "the browser's own answer key counts for nothing");
    const again = await take("4");
    assert.ok(again.json?.success === false || again.status >= 400, "an exam is taken once");
    assert.equal((await prisma.grade.findFirstOrThrow({ where: { studentId: s.amy.id, examId: exam.id } })).score, 0);
  });
  await check("C4 exam marking reaches the mark book; broadsheet and course report use percentages and real ranks", async () => {
    const s = await school();
    const exam = await examFor(s);
    const sub = await prisma.examSubmission.create({ data: { examId: exam.id, studentId: s.amy.id } as any });
    refused(await call(markExamApi.PATCH, "PATCH", { who: s.tBlue, params: { id: sub.id }, body: { companyId: s.id, score: 30 } }), 403);
    ok(await call(markExamApi.PATCH, "PATCH", { who: s.tRed, params: { id: sub.id }, body: { companyId: s.id, score: 25, feedback: "Try" } }));
    ok(await mark(s, s.tRed, s.cat.id, 50, { assessmentId: exam.id, assessmentType: "EXAM" }), 201);
    const sheet = ok(await call(broadsheetApi.GET, "GET", { who: s.owner, query: { companyId: s.id } }));
    assert.deepEqual(sheet.broadsheet.map((r: any) => [r.name.split(" ")[0], r.rank, r.meanScore]), [["Cat", 1, 100], ["Amy", 2, 50], ["Ben", null, null]]);
    assert.equal(sheet.term, "Term 1");
    const report = ok(await call(teacherReportApi.GET, "GET", { who: s.tRed, params: { courseId: s.maths.id } }));
    assert.deepEqual([report.summary.average, report.summary.attendance, report.studentReports.map((r: any) => r.average)], [75, null, [50, 100]]);
    refused(await call(teacherReportApi.GET, "GET", { who: s.tBlue, params: { courseId: s.maths.id } }), 403);
    assert.equal(ok(await call(reportCardApi.GET, "GET", { who: s.owner, params: { id: s.amy.id }, query: { companyId: s.id } }))[0].average, 50);
  });
  await check("C5 marks entered in bulk belong to the class, the term and the paper, once", async () => {
    const s = await school();
    const send = (who: Person, entries: any[]) => call(bulkGradesApi.POST, "POST", { who, body: { companyId: s.id, courseId: s.maths.id, entries } });
    ok(await send(s.tRed, [{ studentId: s.amy.id, score: 60 }, { studentId: s.cat.id, score: 70 }]));
    ok(await send(s.tRed, [{ studentId: s.amy.id, score: 65 }]));
    assert.deepEqual((await prisma.grade.findMany({ where: { studentId: s.amy.id } })).map((g) => [g.score, g.termId]), [[65, s.term.id]]);
    refused(await send(s.tRed, [{ studentId: s.amy.id, score: 101 }]), 400);
    const other = await school();
    refused(await send(s.tRed, [{ studentId: other.amy.id, score: 5 }]), 403);
    refused(await send(s.tBlue, [{ studentId: s.amy.id, score: 5 }]), 403);
  });

  // ------------------------------------------------------------ D. fees
  await check("D1 fees: invoice, part payment, balance for the parent, and hidden from teachers", async () => {
    const s = await school();
    const item = await prisma.feeItem.create({ data: { companyId: s.id, name: "Tuition", defaultAmount: 10000, currency: "KES", applicableTo: "ALL" } as any });
    ok(await call(feesApi.POST, "POST", { who: s.owner, body: { companyId: s.id, studentIds: [s.amy.id], academicYear: "2026", term: "Term 1", feeItemIds: [item.id] } }), 201);
    const record = await prisma.studentFeeRecord.findFirstOrThrow({ where: { studentId: s.amy.id } });
    ok(await call(feePaymentApi.POST, "POST", { who: s.owner, params: { id: record.id }, query: { companyId: s.id }, body: { amount: 4000, date: "2026-02-01", method: "Cash" } }));
    const portal = ok(await call(parentPortalApi.GET, "GET", { who: s.mum, params: { slug: s.slug } }));
    const fee = portal.children.find((c: any) => c.firstName === "Amy").feeSummary;
    assert.deepEqual([fee.totalDue, fee.amountPaid, fee.balance, fee.paymentHistory.length], [10000, 4000, 6000, 1]);
    for (const who of [s.tRed, s.mum, s.amy]) {
      refused(await call(feesApi.GET, "GET", { who, query: { companyId: s.id } }));
      refused(await call(financeSummaryApi.GET, "GET", { who, query: { companyId: s.id } }));
      refused(await call(feePaymentApi.POST, "POST", { who, params: { id: record.id }, body: { companyId: s.id, amount: 1, date: "2026-02-01", method: "Cash" } }));
    }
  });
  await check("D2 a paybill payment credits the pupil once, tells the parent, and is never guessed between schools", async () => {
    const [s, other] = [await school(), await school()];
    const record = (studentId: string) => prisma.studentFeeRecord.create({ data: { studentId, academicYear: "2026", term: "Term 1", paymentStatus: "Unpaid", appliedFeeItems: [{ name: "Tuition", amount: 5000 }] } as any });
    const r = await record(s.amy.id);
    const TransID = code();
    const pay = (BillRefNumber: string, t = TransID) => processMpesaC2bCallback({ TransID: t, BillRefNumber, TransAmount: "2000", MSISDN: "254700000000" });
    assert.equal((await pay(s.amy.admissionNumber)).success, true);
    await pay(s.amy.admissionNumber);
    assert.equal((await prisma.studentFeeRecord.findUniqueOrThrow({ where: { id: r.id } })).amountPaid, 2000);
    await until("the parent's receipt", () => told(s.mum.user, /Received KES/));
    assert.ok(notices.some((n) => n.companyId === s.id && n.actionUrl === `/admin/${s.slug}/fee`));
    // An older number differing only by its prefix: two schools now answer to it.
    await prisma.student.update({ where: { id: s.cat.id }, data: { admissionNumber: `7${TransID}` } });
    await prisma.student.update({ where: { id: other.cat.id }, data: { admissionNumber: `ADM-7${TransID}` } });
    const [r1, r2] = [await record(s.cat.id), await record(other.cat.id)];
    assert.equal((await pay(`ADM-7${TransID}`, code())).success, false);
    for (const x of [r1, r2]) assert.equal((await prisma.studentFeeRecord.findUniqueOrThrow({ where: { id: x.id } })).amountPaid, 0);
  });

  // ------------------------------------------------------------ E. communication
  await check("E1 a notice reaches its audience only", async () => {
    const s = await school();
    const send = (over: any) => call(announcementsApi.POST, "POST", { who: s.owner, body: { companyId: s.id, title: "T", content: "C", status: "PUBLISHED", type: "GENERAL", publishedAt: day(-0.01).toISOString(), ...over } });
    ok(await send({ title: "For all", audience: "ALL" }), 201);
    ok(await send({ title: "Staff only", audience: "EDUCATOR" }), 201);
    ok(await send({ title: "For Dad", audience: "PARENT", targetParentIds: [s.dad.parent] }), 201);
    ok(await send({ title: "Not yet", audience: "ALL", status: "PENDING" }), 201);
    ok(await send({ title: "Later", audience: "ALL", publishedAt: day(3).toISOString() }), 201);
    const titles = async (p: any) => (await getParentPortalData(s.company as any, await prisma.parent.findUniqueOrThrow({ where: { id: p.parent } })) as any).announcements.map((a: any) => a.title).sort();
    assert.deepEqual([await titles(s.mum), await titles(s.dad)], [["For all"], ["For Dad", "For all"]]);
    const pupil: any = await getStudentPortalData(s.company as any, await prisma.student.findUniqueOrThrow({ where: { id: s.amy.id } }));
    assert.deepEqual(pupil.announcements.map((a: any) => a.title), ["For all"]);
    await until("the notice", () => told(s.mum.user, /For all/));
    assert.ok(!told(s.mum.user, /Staff only|For Dad|Not yet/));
    refused(await call(announcementsApi.POST, "POST", { who: s.mum, body: { companyId: s.id, title: "x", publishedAt: day().toISOString() } }));
  });
  await check("E2 a parent and the child's teacher write to each other; other families and teachers do not see it", async () => {
    const s = await school();
    const write = (who: Person, studentId: string, message: string) => call(messagesApi.POST, "POST", { who, body: { studentId, message } });
    ok(await write(s.mum, s.amy.id, "She is unwell"), 201);
    await until("the teacher's notice", () => told(s.tRed.user, /Amy/));
    assert.ok(!told(s.tBlue.user, /Amy/));
    ok(await write(s.tRed, s.amy.id, "Get well soon"), 201);
    const thread = ok(await call(messagesApi.GET, "GET", { who: s.mum, query: { studentId: s.amy.id } }));
    assert.deepEqual(thread.map((m: any) => [m.senderRole, m.message]), [["SCHOOL", "Get well soon"], ["PARENT", "She is unwell"]]);
    assert.equal(await prisma.conversation.count({ where: { companyId: s.id } }), 1, "one conversation for each child");
    for (const who of [s.dad, s.tBlue, s.amy]) { refused(await call(messagesApi.GET, "GET", { who, query: { studentId: s.amy.id } })); refused(await write(who, s.amy.id, "x")); }
  });

  // ------------------------------------------------------------ F. who sees what
  await check("F1 a parent sees each of their children and nobody else's", async () => {
    const [s, other] = [await school(), await school()];
    const portal = ok(await call(parentPortalApi.GET, "GET", { who: s.mum, params: { slug: s.slug } }));
    assert.deepEqual(portal.children.map((c: any) => c.firstName), ["Amy", "Ben"]);
    refused(await call(parentPortalApi.GET, "GET", { who: s.mum, params: { slug: other.slug } }));
    refused(await call(parentPortalApi.GET, "GET", { params: { slug: s.slug } }), 401);
    ok(await call(parentAttendanceApi.GET, "GET", { who: s.mum, query: { studentId: s.ben.id } }));
    for (const child of [s.cat, other.amy]) {
      refused(await call(parentAttendanceApi.GET, "GET", { who: s.mum, query: { studentId: child.id } }));
      refused(await call(studentGradesApi.GET, "GET", { who: s.mum, query: { studentId: child.id } }));
      refused(await call(pdfApi.GET, "GET", { who: s.mum, params: { type: "report-card", id: child.id } }));
    }
  });
  await check("F2 a pupil sees their own records and changes nothing of the school's", async () => {
    const s = await school();
    refused(await call(studentGradesApi.GET, "GET", { who: s.amy, query: { studentId: s.cat.id } }));
    refused(await mark(s, s.amy, s.amy.id, 100));
    refused(await call(studentsApi.GET, "GET", { who: s.amy, query: { companyId: s.id } }));
    refused(await call(studentApi.PATCH, "PATCH", { who: s.amy, params: { id: s.amy.id }, body: { companyId: s.id, firstName: "Z" } }));
    for (const who of [s.amy, s.mum]) refused(await call(zipApi.GET, "GET", { who, query: { companyId: s.id, classroomId: s.red.id, termId: s.term.id } }));
  });
  await check("F5 a pupil with badges from the study coach can open their dashboard", async () => {
    const s = await school();
    const quiz = { action: "COMPLETE_ASSESSMENT", studentId: s.amy.id, assessmentType: "LESSON_TOPIC_QUIZ", courseId: s.maths.id, subject: "Maths", topic: "Counting", questions: [{ questionText: "1+1?", options: ["2", "3"], correctAnswer: "2", points: 5 }], studentAnswers: { "0": "2" } };
    const done = await call(studentAiApi.POST, "POST", { who: s.amy, params: { slug: s.slug }, body: quiz });
    assert.equal(done.status, 200, JSON.stringify(done.json));
    const saved: any = (await prisma.aIAgentMemory.findFirstOrThrow({ where: { key: `student_companion_profile:${s.amy.id}` } })).metadata;
    assert.ok(saved.badges.length > 0 && saved.badges.every((b: any) => b.name && b.earnedAt), "the coach saves badges as records");
    const data: any = await getStudentDashboardData(s.id, s.amy.user);
    const draw = (d: any) => renderToStaticMarkup(React.createElement(StudentDashboard as any, { ...d, adminSlug: s.slug, companyId: s.id, currentUserId: s.amy.user }));
    assert.throws(() => draw({ ...data, learningAchievements: { ...data.learningAchievements, badges: saved.badges } }), /Objects are not valid as a React child/, "the crash this guards against");
    assert.deepEqual(data.learningAchievements.badges, saved.badges.map((b: any) => b.name));
    assert.ok(draw(data).includes(saved.badges[0].name));
  });
  await check("F3 a teacher reaches their own class, subject and materials; one without classes reaches none", async () => {
    const s = await school();
    const names = async (p: any, only = {}) => (await getTeacherPupils(p.session, s.id, only)).map((x) => x.name.split(" ")[0]);
    assert.deepEqual([await names(s.tRed), await names(s.tBlue), await names(s.owner)], [["Amy", "Cat"], ["Ben"], ["Amy", "Ben", "Cat"]]);
    assert.deepEqual(await names(s.tRed, { classroomId: s.blue.id }), [], "naming another class widens nothing");
    const fresh = await person("EDUCATOR", s.id, "New Teacher");
    await prisma.educator.create({ data: { userId: fresh.user, companyId: s.id, loginCode: code() } as any });
    assert.deepEqual(await names(fresh), []);
    refused(await mark(s, s.tBlue, s.amy.id, 10), 403);
    refused(await mark(s, fresh, s.amy.id, 10), 403);
    await prisma.courseMaterial.create({ data: { courseId: s.maths.id, title: "Notes", type: "LINK", linkUrl: "https://example.com" } as any });
    assert.deepEqual([(await getTeachingMaterials(s.tRed.session, s.id)).materials.length, (await getTeachingMaterials(s.tBlue.session, s.id)).materials.length], [1, 0]);
  });
  await check("F4 one school never reads or changes another's records", async () => {
    const [s, other] = [await school(), await school()];
    const today = day().toISOString().slice(0, 10);
    for (const who of [other.owner, other.tRed]) {
      refused(await call(studentsApi.GET, "GET", { who, query: { companyId: s.id } }));
      refused(await call(studentApi.GET, "GET", { who, params: { id: s.amy.id } }));
      refused(await call(attendanceApi.POST, "POST", { who, body: { date: today, records: [{ studentId: s.amy.id, status: "ABSENT" }] } }));
      refused(await mark(s, who, s.amy.id, 5));
      refused(await call(messagesApi.GET, "GET", { who, query: { studentId: s.amy.id } }));
      refused(await call(reportCardApi.GET, "GET", { who, params: { id: s.amy.id } }));
      refused(await call(reportsApi.GET, "GET", { who, query: { companyId: s.id } }));
    }
    refused(await call(termApi.POST, "POST", { who: other.owner, body: { companyId: s.id, termId: s.term.id, action: "CLOSE", forceClose: true } }));
    assert.equal(await prisma.attendanceRecord.count({ where: { studentId: s.amy.id } }), 0);
    assert.equal((await prisma.term.findUniqueOrThrow({ where: { id: s.term.id } })).lifecycleStatus, "OPEN");
  });

  // ------------------------------------------------------------ G. figures
  await check("G1 dashboard and reports show what is recorded, and nothing for an empty school", async () => {
    const s = await school();
    const stats: any = await getSchoolDashboardStats(s.id);
    assert.equal(stats.totalStudents, 3);
    const before = await getSchoolReports(s.id);
    assert.equal(before.overallStats.averageAttendance, "Not taken");
    assert.ok(before.studentPerformanceData.attendanceTrend.data.every((v) => v === null) && before.studentPerformanceData.gradeDistribution.every((g) => g.value === 0));
    assert.deepEqual([before.studentPerformanceData.topPerformingGrades, before.upcomingEventsSummary], [[], []]);
    const exam = await examFor(s);
    ok(await mark(s, s.tRed, s.amy.id, 20, { assessmentId: exam.id, assessmentType: "EXAM" }), 201);
    ok(await call(attendanceApi.POST, "POST", { who: s.owner, body: { companyId: s.id, records: [{ studentId: s.amy.id, status: "PRESENT" }, { studentId: s.cat.id, status: "ABSENT" }] } }));
    const after = ok(await call(reportsApi.GET, "GET", { who: s.owner, query: { companyId: s.id } }));
    assert.equal(after.overallStats.averageAttendance, "50%");
    assert.deepEqual(after.studentPerformanceData.lowPerformingStudents.map((x: any) => x.name), ["Amy Pupil"], "20 out of 50 is 40%");
    assert.equal(after.overallStats.totalClasses, "2");
  });

  // ------------------------------------------------------------ H. education models
  await check("H1 each education model is told apart by its setting, not its address", async () => {
    const models = { SCHOOL: [true, false], ONLINE_COURSES: [false, true], TRAINING_INSTITUTE: [false, true], HYBRID: [false, false] } as const;
    for (const [educationModel, expected] of Object.entries(models)) {
      for (const slug of ["educational-online-courses", "hill-school", "net-academy"]) {
        const c = { educationModel, slug, name: "X", category: "Educational & Online Courses" };
        assert.deepEqual([isSchoolBusiness(c), isCourseBusiness(c)], expected as any, `${educationModel} at ${slug}`);
        assert.equal((transformCompanyToStoreForm({ id: id(), ...c, courses: [] }) as any).isSchool, expected[0]);
      }
    }
    // Mount Moriah International School: a school whose address says "online courses".
    assert.equal(resolveVerticalTaxonomy({ name: "Mount Moriah International School", slug: "educational-online-courses", category: "Educational & Online Courses" } as any, "educational-online-courses").educationModel, "SCHOOL");
    assert.equal(isSchoolBusiness({ category: "Fashion", slug: "shop", name: "Shop" }), false);
    assert.deepEqual([schoolPageFor("contact"), schoolPageFor("apply"), schoolPageFor("products")], ["/courses/contact", "/courses/contact?apply=1", null]);
  });
  await check("H2 a teacher's rights are the same everywhere, and finance is not one of them", async () => {
    const s = await school();
    const auth = await resolveAuthorizationContext(s.tRed.session as any, s.id);
    assert.ok(auth.permissions.includes("school.view" as any) && !auth.permissions.some((p) => String(p).startsWith("finance.")));
  });

  console.log(`\n${passed} passed, ${failures.length} failed`);
  await prisma.$disconnect();
  process.exit(failures.length ? 1 : 0);
}
main().catch((err) => { console.error(err); process.exit(1); });
