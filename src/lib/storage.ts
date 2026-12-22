import type { LeadRecord } from "./types";

export const SESSION_STORAGE_KEY = "alder-loom-crm-leads-v1";
export const THEME_STORAGE_KEY = "alder-loom-theme";

const VALID_CRM_STATUSES = new Set([
  "new",
  "contacted",
  "proposal_sent",
  "archived",
]);
const VALID_TIERS = new Set(["Hot", "Warm", "Cold"]);

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.length > 0;
}

function isValidLeadRecord(value: unknown): value is LeadRecord {
  if (!isPlainObject(value)) return false;

  if (
    !isNonEmptyString(value.id) ||
    !isNonEmptyString(value.submittedAt) ||
    typeof value.crmStatus !== "string" ||
    !VALID_CRM_STATUSES.has(value.crmStatus)
  ) {
    return false;
  }

  if (
    !isPlainObject(value.contact) ||
    !isPlainObject(value.project) ||
    !isPlainObject(value.classification) ||
    !isPlainObject(value.drafts) ||
    !isPlainObject(value.delivery)
  ) {
    return false;
  }

  const { contact, project, classification, drafts, delivery } = value;

  return (
    typeof contact.fullName === "string" &&
    typeof contact.email === "string" &&
    typeof contact.company === "string" &&
    typeof project.projectType === "string" &&
    typeof project.budgetRange === "string" &&
    typeof project.timeline === "string" &&
    typeof project.squareFootage === "string" &&
    typeof project.projectBrief === "string" &&
    typeof classification.score === "number" &&
    typeof classification.tier === "string" &&
    VALID_TIERS.has(classification.tier) &&
    typeof classification.summary === "string" &&
    typeof classification.nextAction === "string" &&
    typeof classification.recommendedSla === "string" &&
    Array.isArray(classification.factors) &&
    typeof drafts.clientReplySubject === "string" &&
    typeof drafts.clientReplyBody === "string" &&
    typeof drafts.ownerAlertText === "string" &&
    typeof delivery.emailDelivery === "string" &&
    typeof delivery.webhookDelivery === "string" &&
    typeof delivery.deliveryNote === "string"
  );
}

function resolveStorage(explicit?: Storage): Storage | null {
  if (explicit) return explicit;
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function loadSessionLeads(explicit?: Storage): LeadRecord[] {
  const storage = resolveStorage(explicit);
  if (!storage) return [];

  try {
    const raw = storage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isValidLeadRecord);
  } catch {
    return [];
  }
}

export function saveSessionLeads(
  leads: LeadRecord[],
  explicit?: Storage,
): void {
  const storage = resolveStorage(explicit);
  if (!storage) return;

  try {
    storage.setItem(SESSION_STORAGE_KEY, JSON.stringify(leads));
  } catch {
    // Ignore storage quota errors in restricted browsing modes
  }
}

export function clearSessionLeads(explicit?: Storage): void {
  const storage = resolveStorage(explicit);
  if (!storage) return;

  try {
    storage.removeItem(SESSION_STORAGE_KEY);
  } catch {
    // Ignore storage access errors
  }
}
