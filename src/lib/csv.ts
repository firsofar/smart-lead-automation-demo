import type { LeadRecord } from "./types";
import {
  getBudgetRangeLabel,
  getProjectTypeLabel,
  getTimelineLabel,
} from "./validation";

const FORMULA_TRIGGER_PATTERN = /^[\t\r\n]|^[\s\x00-\x1f]*[=+\-@]/;

export function sanitizeCsvCell(value: string | number | boolean): string {
  const raw = String(value ?? "");
  const neutralized = FORMULA_TRIGGER_PATTERN.test(raw) ? `'${raw}` : raw;
  const escaped = neutralized.replace(/"/g, '""');
  return `"${escaped}"`;
}

const CSV_HEADERS = [
  "Lead ID",
  "Submitted At",
  "CRM Status",
  "Tier",
  "Score",
  "Full Name",
  "Email",
  "Company",
  "Project Type",
  "Budget Range",
  "Timeline",
  "Square Footage",
  "Demo Preset",
  "Recommended SLA",
  "Project Brief",
];

export function serializeLeadsToCsv(leads: LeadRecord[]): string {
  const headerLine = CSV_HEADERS.map((h) => sanitizeCsvCell(h)).join(",");
  if (leads.length === 0) {
    return `${headerLine}\n`;
  }

  const rows = leads.map((lead) =>
    [
      lead.id,
      lead.submittedAt,
      lead.crmStatus,
      lead.classification.tier,
      lead.classification.score,
      lead.contact.fullName,
      lead.contact.email,
      lead.contact.company,
      getProjectTypeLabel(lead.project.projectType),
      getBudgetRangeLabel(lead.project.budgetRange),
      getTimelineLabel(lead.project.timeline),
      lead.project.squareFootage,
      lead.isDemoPreset ? "Yes" : "No",
      lead.classification.recommendedSla,
      lead.project.projectBrief,
    ]
      .map((cell) => sanitizeCsvCell(cell))
      .join(","),
  );

  return `${headerLine}\n${rows.join("\n")}\n`;
}
