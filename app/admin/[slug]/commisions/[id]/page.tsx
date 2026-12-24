import { requireAdminPage } from "@/lib/rbac/adminPageGuard";
import { findCompanyCached } from "@/lib/company-fetcher";
import { notFound, redirect } from "next/navigation";
import TaskDetailsClient from "./TaskDetailsClient";

type Task = {
  id: string;
  taskName: string;
  dueDate: string;
  dueTime: string;
  description: string;
  icon: string;
  status: "pending" | "completed" | "ongoing";
};

async function fetchTask(id: string): Promise<Task | null> {
  const url = process.env.NEXT_PUBLIC_API_URL || "/api";
  try {
    const res = await fetch(`${url}/admin/get-tasks/${id}`, {
      next: { revalidate: 10 },
    });
    if (!res.ok) return null;
    return res.json();
  } catch {
    return null;
  }
}

interface TaskPageProps {
  params: Promise<{
    slug: string;
    id: string;
  }>;
}

export default async function TaskPage({ params }: TaskPageProps) {
  const { slug, id } = await params;
  const company = await findCompanyCached(slug, "page");
  if (!company) notFound();
  await requireAdminPage(company, "commisions/[id]");

  const task = await fetchTask(id);
  if (!task) return notFound();

  return <TaskDetailsClient task={task} />;
}
