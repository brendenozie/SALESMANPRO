import React from "react";
import { notFound } from "next/navigation";
import prisma from "@/server/db/prismadb";
import { getAuthSession } from "@/lib/auth";
import { findCompanyCached } from "@/lib/company-fetcher";
import { requireAdminPage } from "@/lib/rbac/adminPageGuard";
import { resolveAuthorizationContext } from "@/lib/rbac";
import { mayManageTasks } from "@/lib/tasks/taskBoard";
import TaskDashboard, { TaskItem } from "./TaskDashboardClient";

interface PageProps {
  params: Promise<{ slug: string }>;
}

export default async function TasksPage({ params }: PageProps) {
  const { slug } = await params;
  const session = await getAuthSession();
  const identifier = slug || session?.user?.id || "";
  const company = await findCompanyCached(identifier, "page");

  if (!company) {
    notFound();
  }
  await requireAdminPage(company, "tasks");

  const auth = await resolveAuthorizationContext(session?.user as any, company.id);
  if (!auth.authorized || auth.isCustomer) notFound();
  const canManage = mayManageTasks(auth);

  const rawTasks = await prisma.task
    .findMany({
      where: { companyId: company.id, ...(canManage ? {} : { assignedToId: auth.userId }) },
      orderBy: [{ createdAt: "desc" }],
      take: 200,
      select: {
        id: true,
        taskName: true,
        description: true,
        dueDate: true,
        dueTime: true,
        icon: true,
        status: true,
        priority: true,
        assignedToId: true,
        assignedTo: { select: { name: true } },
      },
    })
    .catch(() => []);

  const tasksData: TaskItem[] = rawTasks.map((t) => ({
    id: t.id,
    taskName: t.taskName,
    description: t.description || "",
    dueDate: t.dueDate ? new Date(t.dueDate).toISOString().split("T")[0] : "",
    dueTime: t.dueTime || "09:00",
    icon: t.icon || "",
    status: t.status,
    priority: t.priority,
    assignedToId: t.assignedToId,
    assignedToName: t.assignedTo?.name || null,
  }));

  return <TaskDashboard tasksData={tasksData} companyId={company.id} slug={slug} canManage={canManage} />;
}
