export type NonprofitModuleKey =
  | "donations"
  | "campaigns"
  | "grants"
  | "projects"
  | "beneficiaries"
  | "volunteers"
  | "members"
  | "communityGroups"
  | "events"
  | "impact"
  | "governance";

export type EnabledModulesMap = Record<NonprofitModuleKey, boolean>;

export const DEFAULT_ENABLED_MODULES: EnabledModulesMap = {
  donations: true,
  campaigns: true,
  grants: true,
  projects: true,
  beneficiaries: true,
  volunteers: true,
  members: true,
  communityGroups: true,
  events: true,
  impact: true,
  governance: true,
};

export const ORGANIZATION_PRESETS: Record<
  string,
  { label: string; description: string; organizationType: string; modules: EnabledModulesMap }
> = {
  FOUNDATION: {
    label: "Charitable Foundation",
    description: "Prioritizes donors, grants, fundraising campaigns, and beneficiary assistance.",
    organizationType: "FOUNDATION",
    modules: {
      donations: true,
      campaigns: true,
      grants: true,
      projects: true,
      beneficiaries: true,
      volunteers: false,
      members: false,
      communityGroups: false,
      events: true,
      impact: true,
      governance: true,
    },
  },
  NGO: {
    label: "NGO / Development Organization",
    description: "Prioritizes programs, projects, beneficiaries, grants, M&E impact, and governance.",
    organizationType: "NGO",
    modules: {
      donations: true,
      campaigns: true,
      grants: true,
      projects: true,
      beneficiaries: true,
      volunteers: true,
      members: true,
      communityGroups: true,
      events: true,
      impact: true,
      governance: true,
    },
  },
  NEIGHBORHOOD_ASSOCIATION: {
    label: "Neighborhood / Community Association",
    description: "Prioritizes memberships, community groups, local announcements, meetings, and events.",
    organizationType: "COMMUNITY_GROUP",
    modules: {
      donations: true,
      campaigns: false,
      grants: false,
      projects: true,
      beneficiaries: false,
      volunteers: true,
      members: true,
      communityGroups: true,
      events: true,
      impact: false,
      governance: true,
    },
  },
  YOUTH_ORG: {
    label: "Youth & Volunteer Organization",
    description: "Prioritizes memberships, events, volunteering, community groups, and impact.",
    organizationType: "VOLUNTEER_ORG",
    modules: {
      donations: true,
      campaigns: true,
      grants: false,
      projects: true,
      beneficiaries: false,
      volunteers: true,
      members: true,
      communityGroups: true,
      events: true,
      impact: true,
      governance: false,
    },
  },
};
