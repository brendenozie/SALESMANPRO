import React from "react";
import { findCompanyCached } from "@/lib/company-fetcher";
import { isCourseBusiness } from "@/lib/lms/courseBusiness";
import { publicCourses } from "@/lib/lms/publicCourses";
import CategoriesClient from "./CategoriesClient";

export const revalidate = 60;

export default async function CategoriesPage({ params }: { params: Promise<{ slug: string }> }) {
  const company = await findCompanyCached((await params).slug, "lean");
  const counts: Record<string, number> | undefined = company && isCourseBusiness(company) ? {} : undefined;
  if (counts) for (const c of await publicCourses(company!.id, 1000)) if (c.categoryId) counts[c.categoryId] = (counts[c.categoryId] || 0) + 1;
  return <CategoriesClient counts={counts} />;
}
