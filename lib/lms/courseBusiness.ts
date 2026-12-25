/** lib/lms/courseBusiness.ts: tells an online academy from a school. No database, so screens can use it too. */
import { resolveVerticalTaxonomy } from "@/lib/vertical-dashboard-resolver";

/**
 * Whether a company sells courses online, and only that. Schools and hybrid schools use the same website themes, but keep
 * their own wording, sign-in code and pages.
 */
export function isCourseBusiness(company: any): boolean {
  if (!company) return false;
  const model = company.educationModel || resolveVerticalTaxonomy(company, company.slug || "").educationModel;
  return model === "ONLINE_COURSES" || model === "TRAINING_INSTITUTE";
}

/** Whether a company is a school and nothing else. A hybrid school keeps its own pages. */
export function isSchoolBusiness(company: any): boolean {
  if (!company) return false;
  return (company.educationModel || resolveVerticalTaxonomy(company, company.slug || "").educationModel) === "SCHOOL";
}

/** The same for a school's website: the short addresses families type or the builder's menus use. */
export const schoolPageFor = (address: string): string | null =>
  ({ about: "/courses/about", "about-us": "/courses/about", contact: "/courses/contact", "contact-us": "/courses/contact", admissions: "/courses/contact?apply=1", apply: "/courses/contact?apply=1" } as Record<string, string>)[address] || null;

const PAGES: Record<string, string> = {
  courses: "/courses/products", "courses/courses": "/courses/products", products: "/courses/products", shop: "/courses/products", catalog: "/courses/products", programs: "/courses/products",
  categories: "/courses/categories", about: "/courses/about", "about-us": "/courses/about", contact: "/courses/contact", "contact-us": "/courses/contact",
  faqs: "/courses/helpcenter", help: "/courses/helpcenter", cart: "/courses/products", profile: "/courses/profile", account: "/courses/profile", "my-courses": "/courses/profile",
};
/** An academy's real page for an address the builder's menus and buttons use. Without it they showed the home page again. */
export const academyPageFor = (address: string): string | null => PAGES[address] || null;
