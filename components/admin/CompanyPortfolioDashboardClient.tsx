"use client";

import Link from "next/link";
import {
  ArrowTopRightOnSquareIcon,
  BuildingOffice2Icon,
  CheckCircleIcon,
  ClockIcon,
  FolderOpenIcon,
  PhotoIcon,
  TrophyIcon,
} from "@heroicons/react/24/outline";

type ProjectStatus = "PLANNING" | "ONGOING" | "COMPLETED" | "ARCHIVED" | "CANCELLED";

interface RecentProject {
  id: string;
  name: string;
  status: ProjectStatus;
  updatedAt: string;
}

interface Props {
  slug: string;
  companyName?: string;
  companyTagline?: string | null;
  metrics?: {
    projects: number;
    ongoingProjects: number;
    completedProjects: number;
    milestones: number;
    galleries: number;
  };
  recentProjects?: RecentProject[];
  loadError?: string;
}

const statusStyles: Record<ProjectStatus, string> = {
  PLANNING: "bg-sky-50 text-sky-700 dark:bg-sky-950/50 dark:text-sky-300",
  ONGOING: "bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300",
  COMPLETED: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300",
  ARCHIVED: "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300",
  CANCELLED: "bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300",
};

export default function CompanyPortfolioDashboardClient({
  slug,
  companyName,
  companyTagline,
  metrics,
  recentProjects = [],
  loadError,
}: Props) {
  const sections = [
    {
      title: "Company profile",
      description: "Company identity, branding, and website content",
      href: `/admin/${slug}/website-builder`,
      icon: BuildingOffice2Icon,
    },
    {
      title: "Projects and achievements",
      description: "Portfolio content and project progress",
      href: `/admin/${slug}/projects`,
      icon: TrophyIcon,
    },
    {
      title: "Media and gallery",
      description: "Images and supporting materials",
      href: `/admin/${slug}/gallery`,
      icon: PhotoIcon,
    },
  ];

  const cards = metrics
    ? [
        { label: "Projects", value: metrics.projects, icon: FolderOpenIcon },
        { label: "In progress", value: metrics.ongoingProjects, icon: ClockIcon },
        { label: "Completed", value: metrics.completedProjects, icon: CheckCircleIcon },
        { label: "Milestones", value: metrics.milestones, icon: TrophyIcon },
        { label: "Galleries", value: metrics.galleries, icon: PhotoIcon },
      ]
    : [];

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-6 text-slate-900 dark:bg-slate-950 dark:text-slate-100 sm:px-6 sm:py-8 lg:px-8">
      <div className="mx-auto max-w-7xl space-y-6">
        <header className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:flex-row sm:items-center sm:justify-between sm:p-7">
          <div>
            <p className="text-sm font-semibold text-indigo-600 dark:text-indigo-400">Company Portfolio</p>
            <h1 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">
              {companyName || "Portfolio overview"}
            </h1>
            <p className="mt-2 max-w-2xl text-sm text-slate-600 dark:text-slate-400">
              {companyTagline || "Manage your company profile, projects, achievements, and media."}
            </p>
          </div>
          <Link
            href={`/site/${slug}`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-indigo-700"
          >
            Preview website
            <ArrowTopRightOnSquareIcon className="h-4 w-4" />
          </Link>
        </header>

        {loadError ? (
          <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200">
            {loadError}
          </div>
        ) : metrics ? (
          <section aria-label="Portfolio summary" className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-5">
            {cards.map(({ label, value, icon: Icon }) => (
              <div key={label} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-5">
                <div className="flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400">
                  <Icon className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                  {label}
                </div>
                <p className="mt-3 text-2xl font-bold">{value.toLocaleString()}</p>
              </div>
            ))}
          </section>
        ) : null}

        <section>
          <div className="mb-3">
            <h2 className="text-lg font-bold">Portfolio management</h2>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Update the information and work shown on your company website.
            </p>
          </div>
          <div className="grid gap-3 md:grid-cols-3">
            {sections.map(({ title, description, href, icon: Icon }) => (
              <Link
                key={title}
                href={href}
                className="group rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition-colors hover:border-indigo-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-indigo-700"
              >
                <Icon className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
                <h3 className="mt-4 font-semibold group-hover:text-indigo-700 dark:group-hover:text-indigo-300">{title}</h3>
                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{description}</p>
                <span className="mt-4 inline-block text-sm font-semibold text-indigo-600 dark:text-indigo-400">View</span>
              </Link>
            ))}
          </div>
        </section>

        {!loadError && metrics && (
          <section className="rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="flex flex-col gap-1 border-b border-slate-200 px-5 py-4 dark:border-slate-800 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="font-bold">Recently updated projects</h2>
                <p className="text-sm text-slate-500 dark:text-slate-400">Live records from this company</p>
              </div>
              <Link href={`/admin/${slug}/projects`} className="text-sm font-semibold text-indigo-600 hover:underline dark:text-indigo-400">
                Manage projects
              </Link>
            </div>
            {recentProjects.length > 0 ? (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {recentProjects.map((project) => (
                  <li key={project.id} className="flex flex-col gap-2 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                    <span className="font-medium">{project.name}</span>
                    <span className="flex items-center gap-3 text-sm text-slate-500 dark:text-slate-400">
                      <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${statusStyles[project.status]}`}>
                        {project.status.toLowerCase().replace("_", " ")}
                      </span>
                      <time dateTime={project.updatedAt}>
                        {new Date(project.updatedAt).toLocaleDateString()}
                      </time>
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="px-5 py-8 text-center">
                <p className="font-medium">No projects yet</p>
                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Add a project to start presenting your company's work.</p>
                <Link href={`/admin/${slug}/projects`} className="mt-3 inline-block text-sm font-semibold text-indigo-600 hover:underline dark:text-indigo-400">
                  Go to projects
                </Link>
              </div>
            )}
          </section>
        )}
      </div>
    </main>
  );
}
