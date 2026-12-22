import type {
  BudgetRange,
  DemoPreset,
  LeadInput,
  ProjectType,
  TimelineOption,
} from "./types";

export const PROJECT_TYPE_OPTIONS: { value: ProjectType; label: string }[] = [
  { value: "office_fitout", label: "Commercial Office Fit-Out" },
  { value: "retail_renovation", label: "Retail Storefront Renovation" },
  { value: "hospitality_space", label: "Hospitality & Dining Space" },
  { value: "workspace_refresh", label: "Workspace Refresh & Acoustics" },
  { value: "advisory_only", label: "Early Feasibility Advisory" },
];

export const BUDGET_RANGE_OPTIONS: { value: BudgetRange; label: string }[] = [
  { value: "over_150k", label: "$150,000+" },
  { value: "50k_150k", label: "$50,000 to $150,000" },
  { value: "15k_50k", label: "$15,000 to $50,000" },
  { value: "under_15k", label: "Under $15,000" },
  { value: "undecided", label: "Budget still in review" },
];

export const TIMELINE_OPTIONS: { value: TimelineOption; label: string }[] = [
  { value: "immediate_30d", label: "Immediate (within 30 days)" },
  { value: "quarter_1_3m", label: "Next 1 to 3 months" },
  { value: "half_year_3_6m", label: "3 to 6 months out" },
  { value: "exploring", label: "Exploring options for later" },
];

export const SQUARE_FOOTAGE_OPTIONS: string[] = [
  "Not measured yet",
  "< 1,500 sq ft",
  "1,500 - 5,000 sq ft",
  "5,000+ sq ft",
];

const VALID_PROJECT_TYPES = new Set<string>(
  PROJECT_TYPE_OPTIONS.map((o) => o.value),
);
const VALID_BUDGET_RANGES = new Set<string>(
  BUDGET_RANGE_OPTIONS.map((o) => o.value),
);
const VALID_TIMELINES = new Set<string>(TIMELINE_OPTIONS.map((o) => o.value));

const FREE_WEBMAIL_DOMAINS = new Set<string>([
  "gmail.com",
  "yahoo.com",
  "outlook.com",
  "hotmail.com",
  "icloud.com",
  "proton.me",
  "protonmail.com",
  "aol.com",
  "live.com",
]);

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function isCorporateEmail(email: string): boolean {
  const domain = email.trim().toLowerCase().split("@")[1] ?? "";
  if (!domain) return false;
  return !FREE_WEBMAIL_DOMAINS.has(domain);
}

export function getProjectTypeLabel(value: ProjectType): string {
  return (
    PROJECT_TYPE_OPTIONS.find((o) => o.value === value)?.label ?? value
  );
}

export function getBudgetRangeLabel(value: BudgetRange): string {
  return (
    BUDGET_RANGE_OPTIONS.find((o) => o.value === value)?.label ?? value
  );
}

export function getTimelineLabel(value: TimelineOption): string {
  return TIMELINE_OPTIONS.find((o) => o.value === value)?.label ?? value;
}

export type ValidationResult =
  | { ok: true; data: LeadInput }
  | {
      ok: false;
      code: "spam_detected" | "validation_error";
      fieldErrors: Record<string, string>;
    };

export function validateLeadInput(raw: unknown): ValidationResult {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return {
      ok: false,
      code: "validation_error",
      fieldErrors: { form: "Submission payload must be a valid JSON object." },
    };
  }

  const record = raw as Record<string, unknown>;

  if (
    typeof record.websiteUrl === "string" &&
    record.websiteUrl.trim().length > 0
  ) {
    return {
      ok: false,
      code: "spam_detected",
      fieldErrors: {},
    };
  }

  const fieldErrors: Record<string, string> = {};

  const fullName =
    typeof record.fullName === "string"
      ? record.fullName.replace(/[\r\n]+/g, " ").trim()
      : "";
  if (fullName.length < 2 || fullName.length > 100) {
    fieldErrors.fullName = "Enter your full name (2 to 100 characters).";
  }

  const email =
    typeof record.email === "string" ? record.email.trim().toLowerCase() : "";
  if (!email || email.length > 200 || !EMAIL_PATTERN.test(email)) {
    fieldErrors.email = "Enter a valid work or personal email address.";
  }

  const company =
    typeof record.company === "string"
      ? record.company.replace(/[\r\n]+/g, " ").trim()
      : "";
  if (company.length < 2 || company.length > 120) {
    fieldErrors.company = "Enter your company or property name (2 to 120 characters).";
  }

  const projectType =
    typeof record.projectType === "string" ? record.projectType : "";
  if (!VALID_PROJECT_TYPES.has(projectType)) {
    fieldErrors.projectType = "Select a valid commercial project type.";
  }

  const budgetRange =
    typeof record.budgetRange === "string" ? record.budgetRange : "";
  if (!VALID_BUDGET_RANGES.has(budgetRange)) {
    fieldErrors.budgetRange = "Select an estimated budget range.";
  }

  const timeline = typeof record.timeline === "string" ? record.timeline : "";
  if (!VALID_TIMELINES.has(timeline)) {
    fieldErrors.timeline = "Select your target project timeline.";
  }

  const squareFootage =
    typeof record.squareFootage === "string"
      ? record.squareFootage.trim().slice(0, 80)
      : "Not measured yet";

  const projectBrief =
    typeof record.projectBrief === "string" ? record.projectBrief.trim() : "";
  if (projectBrief.length < 15) {
    fieldErrors.projectBrief =
      "Share at least 15 characters describing your space and goals.";
  } else if (projectBrief.length > 1500) {
    fieldErrors.projectBrief =
      "Keep the project brief under 1,500 characters.";
  }

  if (Object.keys(fieldErrors).length > 0) {
    return {
      ok: false,
      code: "validation_error",
      fieldErrors,
    };
  }

  return {
    ok: true,
    data: {
      fullName,
      email,
      company,
      projectType: projectType as ProjectType,
      budgetRange: budgetRange as BudgetRange,
      timeline: timeline as TimelineOption,
      squareFootage: squareFootage || "Not measured yet",
      projectBrief,
      isDemoPreset: Boolean(record.isDemoPreset),
      websiteUrl: "",
    },
  };
}

export const DEMO_PRESETS: DemoPreset[] = [
  {
    id: "hot",
    buttonLabel: "Load Hot Example",
    expectedTier: "Hot",
    summaryLabel: "Urgent 6,000 sq ft office fit-out ($150k+)",
    payload: {
      fullName: "Claire Donovan",
      email: "claire.donovan@northstar-health.example",
      company: "Northstar Clinical Group",
      projectType: "office_fitout",
      budgetRange: "over_150k",
      timeline: "immediate_30d",
      squareFootage: "5,000+ sq ft",
      projectBrief:
        "Signed a lease for a 6,100 sq ft administrative suite in downtown Austin. Need acoustic consultation rooms, reception joinery, and phased contractor start within three weeks.",
      isDemoPreset: true,
    },
  },
  {
    id: "warm",
    buttonLabel: "Load Warm Example",
    expectedTier: "Warm",
    summaryLabel: "Q2 retail storefront renovation ($15k to $50k)",
    payload: {
      fullName: "Marcus Alvarez",
      email: "m.alvarez@harbor-roasters.example",
      company: "Harbor Roasters & Pantry",
      projectType: "retail_renovation",
      budgetRange: "15k_50k",
      timeline: "quarter_1_3m",
      squareFootage: "1,500 - 5,000 sq ft",
      projectBrief:
        "Planning a light remodel of our 1,900 sq ft corner retail room in Portland. Looking to replace display shelving, improve checkout flow, and upgrade pendant lighting next quarter.",
      isDemoPreset: true,
    },
  },
  {
    id: "cold",
    buttonLabel: "Load Cold Example",
    expectedTier: "Cold",
    summaryLabel: "Early feasibility check (Under $15k, exploring)",
    payload: {
      fullName: "Nadia Okafor",
      email: "nadia@solis-advisory.example",
      company: "Solis Independent Studio",
      projectType: "advisory_only",
      budgetRange: "under_15k",
      timeline: "exploring",
      squareFootage: "< 1,500 sq ft",
      projectBrief:
        "Exploring rough layout options for a small studio late next year.",
      isDemoPreset: true,
    },
  },
];
