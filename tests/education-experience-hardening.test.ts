import assert from "node:assert/strict";
import { GET as getStudents, POST as postStudents } from "../app/api/admin/students/route";
import { GET as getAttendance, POST as postAttendance } from "../app/api/admin/attendance/route";
import { POST as submitAssignment } from "../app/api/school/assignments/submit/route";
import { GET as getTimetable } from "../app/api/school/timetable/route";
import { POST as enrollLms } from "../app/api/lms/enroll/route";
import { POST as lmsAi } from "../app/api/lms/ai/route";
import { GET as getDiscussions, POST as postDiscussions } from "../app/api/lms/discussions/route";
import { POST as reviewCourse } from "../app/api/lms/courses/[courseId]/review/route";
import { POST as submitQuiz } from "../app/api/lms/quizzes/submit/route";
import { GET as getCourseAnalytics } from "../app/api/lms/courses/[courseId]/analytics/route";
import { GET as getLessonPlans } from "../app/api/school/lesson-plans/route";
import { GET as getWelfare } from "../app/api/school/welfare/route";
import { GET as getParentMessages } from "../app/api/school/parent-messages/route";
import { POST as postCourseReview } from "../app/api/lms/reviews/route";
import { GET as getTrainingCohorts } from "../app/api/training/cohorts/route";
import { GET as getSessionsPaths } from "../app/api/lms/sessions-paths/route";
import { getCategoryMenus } from "../constant/CATEGORY_MENUS";

async function main() {
  console.log("=== EDUCATION EXPERIENCE HARDENING & SEPARATION TESTS ===");

  // 1. Verify all newly hardened / added endpoints reject unauthenticated requests with 401
  const unauthChecks: Array<{ name: string; fn: () => Promise<Response> }> = [
    {
      name: "GET /api/admin/students",
      fn: () => getStudents(new Request("http://localhost/api/admin/students")),
    },
    {
      name: "POST /api/admin/students",
      fn: () =>
        postStudents(
          new Request("http://localhost/api/admin/students", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ firstName: "Test", lastName: "User" }),
          })
        ),
    },
    {
      name: "GET /api/admin/attendance",
      fn: () => getAttendance(new Request("http://localhost/api/admin/attendance?companyId=123")),
    },
    {
      name: "POST /api/admin/attendance",
      fn: () =>
        postAttendance(
          new Request("http://localhost/api/admin/attendance", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ companyId: "123", records: [] }),
          })
        ),
    },
    {
      name: "POST /api/school/assignments/submit",
      fn: () =>
        submitAssignment(
          new Request("http://localhost/api/school/assignments/submit", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ studentId: "s1", assignmentId: "a1", courseId: "c1" }),
          })
        ),
    },
    {
      name: "GET /api/school/timetable",
      fn: () => getTimetable(new Request("http://localhost/api/school/timetable?companyId=123")),
    },
    {
      name: "POST /api/lms/enroll",
      fn: () =>
        enrollLms(
          new Request("http://localhost/api/lms/enroll", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ companyId: "123", courseId: "456" }),
          })
        ),
    },
    {
      name: "POST /api/lms/ai",
      fn: () =>
        lmsAi(
          new Request("http://localhost/api/lms/ai", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ companyId: "123", action: "LEARNER_ASK" }),
          })
        ),
    },
    {
      name: "GET /api/lms/discussions",
      fn: () => getDiscussions(new Request("http://localhost/api/lms/discussions?companyId=123&courseId=456")),
    },
    {
      name: "POST /api/lms/discussions",
      fn: () =>
        postDiscussions(
          new Request("http://localhost/api/lms/discussions", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ companyId: "123", courseId: "456", content: "Hello" }),
          })
        ),
    },
    {
      name: "POST /api/lms/courses/[courseId]/review",
      fn: () =>
        reviewCourse(
          new Request("http://localhost/api/lms/courses/456/review", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ companyId: "123", action: "APPROVE" }),
          }),
          { params: { courseId: "456" } }
        ),
    },
    {
      name: "POST /api/lms/quizzes/submit",
      fn: () =>
        submitQuiz(
          new Request("http://localhost/api/lms/quizzes/submit", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ companyId: "123", courseId: "456", assignmentId: "789", answers: {} }),
          })
        ),
    },
    {
      name: "GET /api/lms/courses/[courseId]/analytics",
      fn: () =>
        getCourseAnalytics(
          new Request("http://localhost/api/lms/courses/456/analytics?companyId=123"),
          { params: { courseId: "456" } }
        ),
    },
    {
      name: "GET /api/school/lesson-plans",
      fn: () => getLessonPlans(new Request("http://localhost/api/school/lesson-plans?companyId=123") as any),
    },
    {
      name: "GET /api/school/welfare",
      fn: () => getWelfare(new Request("http://localhost/api/school/welfare?companyId=123") as any),
    },
    {
      name: "GET /api/school/parent-messages",
      fn: () => getParentMessages(new Request("http://localhost/api/school/parent-messages?companyId=123&studentId=s1") as any),
    },
    {
      name: "POST /api/lms/reviews",
      fn: () =>
        postCourseReview(
          new Request("http://localhost/api/lms/reviews", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ companyId: "123", courseId: "456", rating: 5 }),
          })
        ),
    },
    {
      name: "GET /api/training/cohorts",
      fn: () => getTrainingCohorts(new Request("http://localhost/api/training/cohorts?companyId=123")),
    },
    {
      name: "GET /api/lms/sessions-paths",
      fn: () => getSessionsPaths(new Request("http://localhost/api/lms/sessions-paths?companyId=123")),
    },
  ];

  for (const check of unauthChecks) {
    const res = await check.fn();
    assert.equal(res.status, 401, `${check.name} must return 401 when unauthenticated, got ${res.status}`);
    console.log(`[PASS] ${check.name} -> 401 Unauthorized`);
  }

  // 2. Verify CATEGORY_MENUS separation for School vs Online Courses roles
  const menus = getCategoryMenus("demo-academy");
  assert.ok(Array.isArray(menus.OnlineLearner) && menus.OnlineLearner.length > 0, "OnlineLearner menu must exist");
  assert.ok(Array.isArray(menus.OnlineInstructor) && menus.OnlineInstructor.length > 0, "OnlineInstructor menu must exist");
  assert.ok(Array.isArray(menus.Student) && menus.Student.length > 0, "School Student menu must exist");
  assert.ok(Array.isArray(menus.Teacher) && menus.Teacher.length > 0, "School Teacher menu must exist");

  const onlineLearnerLabels = menus.OnlineLearner.map((m: any) => m.label);
  assert.equal(onlineLearnerLabels.includes("CBC & AI Learning Portal"), false, "OnlineLearner must NOT have K-12 CBC Portal");
  assert.equal(onlineLearnerLabels.includes("Certificates"), true, "OnlineLearner must have Certificates");

  const onlineCoursesItems = JSON.stringify(menus["Online Courses"]);
  assert.equal(onlineCoursesItems.includes("/grading-report-card"), false, "Online Courses menu must NOT link to K-12 grading-report-card");
  assert.equal(onlineCoursesItems.includes("/certificates"), true, "Online Courses menu must link to /certificates");

  console.log("[PASS] CATEGORY_MENUS role & education-model separation verified");
  console.log("ALL EDUCATION HARDENING TESTS PASSED (20/20)");
  process.exit(0);
}

main().catch((err) => {
  console.error("HARDENING TEST FAILED:", err);
  process.exit(1);
});
