// app/[slug]/products/[productId]/page.tsx

import React from "react";
import { notFound } from "next/navigation";

import prisma from "@/server/db/prismadb";
import { extractListingId } from "@/lib/ghuba-slug";
import { findCompanyCached } from "@/lib/company-fetcher";

import FitnessWellnessView from "./FitnessWellnessView";

export const revalidate = 60;

interface PageParams {
  slug: string;
  id: string;
}

interface PageProps {
  params: Promise<PageParams> | PageParams;
}

export default async function ProductPage({
  params,
}: PageProps) {
  const resolved =
    params instanceof Promise
      ? await params
      : params;

  const { slug, id } = resolved;

  if (!id || !slug) {
    notFound();
  }

  const company = await findCompanyCached(slug, "lean");
  if (!company) {
    notFound();
  }

  const realId = extractListingId(id);

  // =========================================
  // FETCH FITNESS PROGRAM / COURSE (TENANT-ISOLATED)
  // =========================================

  const program = await prisma.course.findFirst({
    where: {
      id: realId,
      companyId: company.id,
    },

    include: {
      company: true,

      CourseEducatorAssignment: {
        include: {
          educator: {
            include: {
              user: true,
            },
          },
        },
      },

      modules: {
        include: {
          lessons: {
            include: {
              materials: true,
            },

            orderBy: {
              order: "asc",
            },
          },
        },

        orderBy: {
          order: "asc",
        },
      },
    },
  });

  if (!program) {
    notFound();
  }

  // =========================================
  // PROGRAM STATS
  // =========================================

  const totalModules =
    program.modules?.length || 0;

  const totalLessons =
    program.modules.reduce(
      (acc, module) =>
        acc + module.lessons.length,
      0,
    ) || 0;

  const totalDuration =
    program.modules.reduce(
      (acc, module) =>
        acc +
        module.lessons.reduce(
          (lessonAcc, lesson) =>
            lessonAcc +
            (lesson.duration || 0),
          0,
        ),
      0,
    ) || 0;

  return (
    <div className="bg-white dark:bg-black">
      <FitnessWellnessView
        program={program}
        totalModules={totalModules}
        totalLessons={totalLessons}
        totalDuration={totalDuration}
        slug={resolved.slug} 
        student={undefined}     
      />
    </div>
  );
}