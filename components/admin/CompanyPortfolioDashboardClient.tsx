"use client";

import Link from "next/link";
import {
  ArrowTopRightOnSquareIcon,
  BuildingOffice2Icon,
  CheckCircleIcon,
  ClockIcon,
  Cog6ToothIcon,
  FolderOpenIcon,
  GlobeAltIcon,
  PhotoIcon,
  PlusIcon,
  TagIcon,
  TrophyIcon,
  UserGroupIcon,
  WrenchScrewdriverIcon,
} from "@heroicons/react/24/outline";

type ProjectStatus = "PLANNING" | "ONGOING" | "COMPLETED" | "ARCHIVED" | "CANCELLED";

interface RecentProject {
  id: string;
  name: string;
  status: ProjectStatus;
  category?: string | null;
  isPublic?: boolean;
  milestoneCount?: number;
  updatedAt: string;
}

interface RecentInquiry {
  id: string;
  clientName: string;
  clientEmail: string;
  subject?: string | null;
  status: string;
  receivedAt: string;
}

interface RecentMilestone {
  id: string;
  projectId: string;
  projectName: string;
  title: string;
  status: string;
  progress: number;
  dueDate: string | null;
  updatedAt: string;
}

interface WebsiteStatusInfo {
  status: "PUBLISHED" | "DRAFT";
  publishedAt: string | null;
  updatedAt: string;
}

interface Props {
  slug: string;
  companyName?: string;
  companyTagline?: string | null;
  metrics?: {
    projects: number;
    planningProjects?: number;
    ongoingProjects: number;
    completedProjects: number;
    archivedProjects?: number;
    publicProjects?: number;
    milestones: number;
    completedMilestones?: number;
    galleries: number;
    galleryItems?: number;
    servicesCount?: number;
    categoriesCount?: number;
    totalInquiries?: number;
    newInquiries?: number;
  };
  websiteStatus?: WebsiteStatusInfo | null;
  recentProjects?: RecentProject[];
  recentMilestones?: RecentMilestone[];
  recentInquiries?: RecentInquiry[];
  loadError?: string;
}

const statusStyles: Record<ProjectStatus, string> = {
  PLANNING: "bg-sky-50 text-sky-700 dark:bg-sky-950/50 dark:text-sky-300",
  ONGOING: "bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300",
  COMPLETED: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300",
  ARCHIVED: "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300",
  CANCELLED: "bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300",
};

const statusLabels: Record<ProjectStatus, string> = {
  PLANNING: "Planning",
  ONGOING: "Active",
  COMPLETED: "Completed",
  ARCHIVED: "Archived",
  CANCELLED: "Cancelled",
};

const milestoneStatusStyles: Record<string, string> = {
  PENDING: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
  IN_PROGRESS: "bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300",
  COMPLETED: "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300",
  DELAYED: "bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300",
};

export default function CompanyPortfolioDashboardClient({
  slug,
  companyName,
  companyTagline,
  metrics,
  websiteStatus,
  recentProjects = [],
  recentMilestones = [],
  recentInquiries = [],
  loadError,
}: Props) {
  const isPublished = websiteStatus?.status === "PUBLISHED";

  const sections = [
    {
      title: "Company profile",
      description: "Company identity, branding, and website content",
      href: `/admin/${slug}/website-builder`,
      icon: BuildingOffice2Icon,
      meta: websiteStatus ? (isPublished ? "Published" : "Draft") : "Not configured",
    },
    {
      title: "Projects and achievements",
      description: "Portfolio projects, milestones, and completion progress",
      href: `/admin/${slug}/projects`,
      icon: TrophyIcon,
      meta: metrics ? `${metrics.projects} total` : undefined,
    },
    {
      title: "Media and gallery",
      description: "Images, videos, and supporting showcase assets",
      href: `/admin/${slug}/gallery`,
      icon: PhotoIcon,
      meta: metrics ? `${metrics.galleries} galleries · ${metrics.galleryItems ?? 0} items` : undefined,
    },
    {
      title: "Leadership, awards & SEO",
      description: "Executive team profiles, awards, and search metadata",
      href: `/admin/${slug}/portfolio-profile`,
      icon: UserGroupIcon,
      meta: "Public profile",
    },
    {
      title: "Services and capabilities",
      description: "Active service offerings displayed on your portfolio",
      href: `/admin/${slug}/services`,
      icon: WrenchScrewdriverIcon,
      meta: metrics?.servicesCount !== undefined ? `${metrics.servicesCount} active` : undefined,
    },
    {
      title: "Portfolio categories",
      description: "Organize services and portfolio classifications",
      href: `/admin/${slug}/categories`,
      icon: TagIcon,
      meta: metrics?.categoriesCount !== undefined ? `${metrics.categoriesCount} categories` : undefined,
    },
    {
      title: "Company settings",
      description: "Contact details, logo, and public domain preferences",
      href: `/admin/${slug}/settings`,
      icon: Cog6ToothIcon,
      meta: "Configuration",
    },
  ];

  const cards = metrics
    ? [
        {
          label: "Total projects",
          value: metrics.projects,
          subtext: `${metrics.publicProjects ?? 0} public · ${metrics.archivedProjects ?? 0} archived`,
          icon: FolderOpenIcon,
        },
        {
          label: "Active projects",
          value: metrics.ongoingProjects,
          subtext: "Currently in progress",
          icon: ClockIcon,
        },
        {
          label: "Completed",
          value: metrics.completedProjects,
          subtext: "Delivered projects",
          icon: CheckCircleIcon,
        },
        {
          label: "Milestones",
          value: metrics.milestones,
          subtext: `${metrics.completedMilestones ?? 0} completed`,
          icon: TrophyIcon,
        },
        {
          label: "Galleries & media",
          value: metrics.galleries,
          subtext: `${metrics.galleryItems ?? 0} media items`,
          icon: PhotoIcon,
        },
      ]
    : [];

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-6 text-slate-900 dark:bg-slate-950 dark:text-slate-100 sm:px-6 sm:py-8 lg:px-8">
      <div className="mx-auto max-w-7xl space-y-6">
        <header className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:flex-row sm:items-center sm:justify-between sm:p-7">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <p className="text-sm font-semibold text-indigo-600 dark:text-indigo-400">Company Portfolio</p>
              {websiteStatus && (
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                    isPublished
                      ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300"
                      : "bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300"
                  }`}
                >
                  <GlobeAltIcon className="h-3.5 w-3.5" />
                  {isPublished ? "Published" : "Draft"}
                </span>
              )}
            </div>
            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
              {companyName || "Portfolio overview"}
            </h1>
            <p className="max-w-2xl text-sm text-slate-600 dark:text-slate-400">
              {companyTagline || "Manage company profiles, projects, achievements, and media."}
            </p>
            {websiteStatus?.publishedAt && (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Last published {new Date(websiteStatus.publishedAt).toLocaleDateString()}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              href={`/admin/${slug}/projects`}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <PlusIcon className="h-4 w-4" />
              New project
            </Link>
            <Link
              href={`/admin/${slug}/website-builder`}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              Edit profile
            </Link>
            <Link
              href={`/site/${slug}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-indigo-700"
            >
              Preview website
              <ArrowTopRightOnSquareIcon className="h-4 w-4" />
            </Link>
          </div>
        </header>

        {loadError ? (
          <div
            role="alert"
            className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200"
          >
            {loadError}
          </div>
        ) : metrics ? (
          <section aria-label="Portfolio summary" className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-5">
            {cards.map(({ label, value, subtext, icon: Icon }) => (
              <div
                key={label}
                className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-5"
              >
                <div className="flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400">
                  <Icon className="h-4 w-4 shrink-0 text-indigo-600 dark:text-indigo-400" />
                  <span className="truncate">{label}</span>
                </div>
                <p className="mt-3 text-2xl font-bold">{value.toLocaleString()}</p>
                <p className="mt-1 truncate text-xs text-slate-500 dark:text-slate-400">{subtext}</p>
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
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {sections.map(({ title, description, href, icon: Icon, meta }) => (
              <Link
                key={title}
                href={href}
                className="group flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition-colors hover:border-indigo-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-indigo-700"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <Icon className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
                    {meta && (
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                        {meta}
                      </span>
                    )}
                  </div>
                  <h3 className="mt-4 font-semibold group-hover:text-indigo-700 dark:group-hover:text-indigo-300">
                    {title}
                  </h3>
                  <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{description}</p>
                </div>
                <span className="mt-4 inline-block text-sm font-semibold text-indigo-600 dark:text-indigo-400">
                  View
                </span>
              </Link>
            ))}
          </div>
        </section>

        {!loadError && metrics && (
          <div className="space-y-6">
          <div className="grid gap-6 lg:grid-cols-2">
            <section className="rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <div className="flex flex-col gap-1 border-b border-slate-200 px-5 py-4 dark:border-slate-800 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h2 className="font-bold">Recently updated projects</h2>
                  <p className="text-sm text-slate-500 dark:text-slate-400">Live records from this company</p>
                </div>
                <Link
                  href={`/admin/${slug}/projects`}
                  className="text-sm font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
                >
                  Manage projects
                </Link>
              </div>
              {recentProjects.length > 0 ? (
                <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                  {recentProjects.map((project) => (
                    <li key={project.id}>
                      <Link
                        href={`/admin/${slug}/projects?projectId=${project.id}`}
                        className="flex flex-col gap-2 px-5 py-4 transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/50 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-medium">{project.name}</p>
                          {(project.category || (project.milestoneCount ?? 0) > 0) && (
                            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                              {[
                                project.category,
                                project.milestoneCount !== undefined
                                  ? `${project.milestoneCount} milestone${project.milestoneCount === 1 ? "" : "s"}`
                                  : null,
                              ]
                                .filter(Boolean)
                                .join(" · ")}
                            </p>
                          )}
                        </div>
                        <span className="flex shrink-0 items-center gap-3 text-sm text-slate-500 dark:text-slate-400">
                          <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${statusStyles[project.status]}`}>
                            {statusLabels[project.status] || project.status}
                          </span>
                          <time dateTime={project.updatedAt}>
                            {new Date(project.updatedAt).toLocaleDateString()}
                          </time>
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="px-5 py-8 text-center">
                  <p className="font-medium">No projects yet</p>
                  <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                    Add a project to start presenting your company&apos;s work.
                  </p>
                  <Link
                    href={`/admin/${slug}/projects`}
                    className="mt-3 inline-block text-sm font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
                  >
                    Go to projects
                  </Link>
                </div>
              )}
            </section>

            <section className="rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <div className="flex flex-col gap-1 border-b border-slate-200 px-5 py-4 dark:border-slate-800 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h2 className="font-bold">Milestones and achievements</h2>
                  <p className="text-sm text-slate-500 dark:text-slate-400">Recent project progress updates</p>
                </div>
                <Link
                  href={`/admin/${slug}/projects`}
                  className="text-sm font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
                >
                  View all
                </Link>
              </div>
              {recentMilestones.length > 0 ? (
                <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                  {recentMilestones.map((milestone) => (
                    <li key={milestone.id}>
                      <Link
                        href={`/admin/${slug}/projects?projectId=${milestone.projectId}`}
                        className="flex flex-col gap-2 px-5 py-4 transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/50 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-medium">{milestone.title}</p>
                          <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
                            {milestone.projectName}
                            {milestone.dueDate ? ` · Due ${new Date(milestone.dueDate).toLocaleDateString()}` : ""}
                          </p>
                        </div>
                        <div className="flex shrink-0 items-center gap-3">
                          <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                            {milestone.progress}%
                          </span>
                          <span
                            className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                              milestoneStatusStyles[milestone.status] || milestoneStatusStyles.PENDING
                            }`}
                          >
                            {milestone.status.toLowerCase().replace("_", " ")}
                          </span>
                        </div>
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="px-5 py-8 text-center">
                  <p className="font-medium">No milestones recorded yet</p>
                  <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                    Add milestones to your projects to track deliverables and achievements.
                  </p>
                  <Link
                    href={`/admin/${slug}/projects`}
                    className="mt-3 inline-block text-sm font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
                  >
                    Manage project milestones
                  </Link>
                </div>
              )}
            </section>
          </div>

          <section className="rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="flex flex-col gap-1 border-b border-slate-200 px-5 py-4 dark:border-slate-800 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="font-bold">Visitor inquiries &amp; engagement</h2>
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  {metrics.totalInquiries ?? 0} total inquiries · {metrics.newInquiries ?? 0} new
                </p>
              </div>
              <Link
                href={`/admin/${slug}/inquiries`}
                className="text-sm font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
              >
                Manage inquiries
              </Link>
            </div>
            {recentInquiries.length > 0 ? (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {recentInquiries.map((inq) => (
                  <li key={inq.id} className="flex flex-col gap-2 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0">
                      <p className="truncate font-medium">{inq.clientName}</p>
                      <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
                        {inq.clientEmail}
                        {inq.subject ? ` · ${inq.subject}` : ""}
                      </p>
                    </div>
                    <span className="flex shrink-0 items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
                      <span className="rounded-full bg-slate-100 px-2.5 py-1 font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                        {inq.status}
                      </span>
                      <time dateTime={inq.receivedAt}>
                        {new Date(inq.receivedAt).toLocaleDateString()}
                      </time>
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="px-5 py-8 text-center">
                <p className="font-medium">No inquiries received yet</p>
                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                  Visitor inquiries submitted through your public portfolio will appear here.
                </p>
              </div>
            )}
          </section>
          </div>
        )}
      </div>
    </main>
  );
}
