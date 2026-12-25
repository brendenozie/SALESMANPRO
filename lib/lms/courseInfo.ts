/** lib/lms/courseInfo.ts: what the website says about a course. Kept in `Course.publicInfo`; safe to import in the browser. */
export const COURSE_LEVELS = ["Beginner", "Intermediate", "Advanced", "All levels"] as const;

export interface CourseInfo {
  level: string;
  audience: string;
  categoryId: string;
  outcomes: string[];
  requirements: string[];
  faqs: Array<{ q: string; a: string }>;
}

const text = (value: unknown, max: number) => String(value ?? "").trim().slice(0, max);
const lines = (value: unknown) => (Array.isArray(value) ? value : String(value ?? "").split("\n")).map((v) => text(v, 200)).filter(Boolean).slice(0, 20);

export function cleanCourseInfo(raw: unknown): CourseInfo {
  const o = (raw && typeof raw === "object" ? raw : {}) as any;
  return {
    level: (COURSE_LEVELS as readonly string[]).includes(o.level) ? o.level : "",
    audience: text(o.audience, 300),
    categoryId: /^[0-9a-f]{24}$/i.test(String(o.categoryId || "")) ? String(o.categoryId) : "",
    outcomes: lines(o.outcomes),
    requirements: lines(o.requirements),
    faqs: (Array.isArray(o.faqs) ? o.faqs : []).map((f: any) => ({ q: text(f?.q, 200), a: text(f?.a, 1000) })).filter((f: any) => f.q && f.a).slice(0, 20),
  };
}
