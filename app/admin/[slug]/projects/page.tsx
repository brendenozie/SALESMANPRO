import React from "react";
import ProjectsClient from "./ProjectsClient";
import { getAuthSession } from "@/lib/auth";
import { findCompanyCached } from "@/lib/company-fetcher";
import { requireAdminPage } from "@/lib/rbac/adminPageGuard";
import prisma from "@/server/db/prismadb";

export interface ProjectMilestoneItem {
  id: string;
  projectId: string;
  title: string;
  description: string | null;
  dueDate: string | null;
  completedAt: string | null;
  progress: number;
  status: string;
  createdAt: string;
  updatedAt: string;
}

export type Project = {
  id: string;
  name: string;
  description: string | null;
  objectives?: string | null;
  category?: string | null;
  location?: string | null;
  clientName?: string | null;
  deliverables?: string | null;
  outcomes?: string | null;
  documentUrls?: string | null;
  seoTitle?: string | null;
  seoDescription?: string | null;
  isPublic?: boolean;
  isFeatured?: boolean;
  startDate: string | null;
  endDate: string | null;
  status: "PLANNING" | "ONGOING" | "COMPLETED" | "ARCHIVED" | "CANCELLED";
  budget: number | null;
  companyId: string | null;
  mediaUrls?: string | null;
  milestones?: ProjectMilestoneItem[];
  createdAt: string;
  updatedAt: string;
};

interface PageProps {
  params: Promise<{ slug: string }>;
}

export default async function ProjectsPage({ params }: PageProps) {
  const { slug } = await params;
  const session = await getAuthSession();

  const identifier = slug || session?.user?.id || "";
  const company = await findCompanyCached(identifier, "page");

  if (!company) {
    return (
      <div className="p-8 text-center text-slate-600 dark:text-slate-400">
        Company not found
      </div>
    );
  }
  await requireAdminPage(company, "projects");

  const companyId = company.id;

  const rawProjects = await prisma.project.findMany({
    where: { companyId },
    take: 200,
    include: {
      milestones: { orderBy: { dueDate: "asc" } },
    },
    orderBy: { updatedAt: "desc" },
  });

  const projectsData: Project[] = rawProjects.map((p: any) => ({
    id: p.id,
    name: p.name,
    description: p.description ?? null,
    objectives: p.objectives ?? null,
    category: p.category ?? null,
    location: p.location ?? null,
    clientName: p.clientName ?? null,
    deliverables: p.deliverables ?? null,
    outcomes: p.outcomes ?? null,
    documentUrls: p.documentUrls ?? null,
    seoTitle: p.seoTitle ?? null,
    seoDescription: p.seoDescription ?? null,
    isPublic: Boolean(p.isPublic),
    isFeatured: Boolean(p.isFeatured),
    startDate: p.startDate ? p.startDate.toISOString() : null,
    endDate: p.endDate ? p.endDate.toISOString() : null,
    status: p.status,
    budget: p.budget ?? null,
    companyId: p.companyId ?? null,
    mediaUrls: p.mediaUrls ?? null,
    milestones: (p.milestones || []).map((m: any) => ({
      id: m.id,
      projectId: m.projectId,
      title: m.title,
      description: m.description ?? null,
      dueDate: m.dueDate ? m.dueDate.toISOString() : null,
      completedAt: m.completedAt ? m.completedAt.toISOString() : null,
      progress: m.progress,
      status: m.status,
      createdAt: m.createdAt.toISOString(),
      updatedAt: m.updatedAt.toISOString(),
    })),
    createdAt: p.createdAt.toISOString(),
    updatedAt: p.updatedAt.toISOString(),
  }));

  return (
    <ProjectsClient
      projectsData={projectsData}
      companyId={companyId}
      slug={company.slug || slug}
    />
  );
}
