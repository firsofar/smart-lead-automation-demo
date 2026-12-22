export type ProjectType =
  | "office_fitout"
  | "retail_renovation"
  | "hospitality_space"
  | "workspace_refresh"
  | "advisory_only";

export type BudgetRange =
  | "under_15k"
  | "15k_50k"
  | "50k_150k"
  | "over_150k"
  | "undecided";

export type TimelineOption =
  | "immediate_30d"
  | "quarter_1_3m"
  | "half_year_3_6m"
  | "exploring";

export type LeadTier = "Hot" | "Warm" | "Cold";

export type CrmStatus = "new" | "contacted" | "proposal_sent" | "archived";

export type ScoringEngine = "deterministic-rubric";

export type DraftEngine = "template-engine" | "gemini-api" | "openai-api";

export type DeliveryStatus =
  | "simulated"
  | "sent"
  | "failed"
  | "skipped_demo_preset"
  | "delegated_to_n8n";

export interface LeadInput {
  fullName: string;
  email: string;
  company: string;
  projectType: ProjectType;
  budgetRange: BudgetRange;
  timeline: TimelineOption;
  squareFootage: string;
  projectBrief: string;
  isDemoPreset?: boolean;
  websiteUrl?: string;
}

export interface ScoreFactor {
  id: "budget" | "timeline" | "scope" | "domain";
  label: string;
  points: number;
  maxPoints: number;
  reason: string;
}

export interface LeadClassification {
  score: number;
  tier: LeadTier;
  summary: string;
  nextAction: string;
  recommendedSla: string;
  scoringEngine: ScoringEngine;
  draftEngine: DraftEngine;
  factors: ScoreFactor[];
}

export interface LeadDrafts {
  clientReplySubject: string;
  clientReplyBody: string;
  ownerAlertText: string;
}

export interface LeadDeliveryState {
  emailDelivery: DeliveryStatus;
  webhookDelivery: DeliveryStatus;
  deliveryNote: string;
}

export interface LeadRecord {
  id: string;
  submittedAt: string;
  isDemoPreset: boolean;
  crmStatus: CrmStatus;
  contact: {
    fullName: string;
    email: string;
    company: string;
  };
  project: {
    projectType: ProjectType;
    budgetRange: BudgetRange;
    timeline: TimelineOption;
    squareFootage: string;
    projectBrief: string;
  };
  classification: LeadClassification;
  drafts: LeadDrafts;
  delivery: LeadDeliveryState;
}

export interface CanonicalWebhookPayload {
  event: "lead.captured";
  leadId: string;
  submittedAt: string;
  isDemoPreset: boolean;
  contact: {
    fullName: string;
    email: string;
    company: string;
  };
  project: {
    projectType: ProjectType;
    budgetRange: BudgetRange;
    timeline: TimelineOption;
    squareFootage: string;
    projectBrief: string;
  };
  classification: {
    score: number;
    tier: LeadTier;
    summary: string;
    recommendedSla: string;
    scoringEngine: ScoringEngine;
    draftEngine: DraftEngine;
  };
  drafts: LeadDrafts;
}

export interface PipelineStepTrace {
  step: "01" | "02" | "03" | "04";
  title: string;
  status: "completed" | "failed";
  durationMs: number;
  detail: string;
  modeLabel: string;
}

export interface RuntimeCapabilities {
  ai: "demo" | "live";
  email: "demo" | "live" | "delegated_to_n8n";
  webhook: "demo" | "live";
  demoToolsEnabled: boolean;
}

export interface DemoPreset {
  id: "hot" | "warm" | "cold";
  buttonLabel: string;
  expectedTier: LeadTier;
  summaryLabel: string;
  payload: Omit<LeadInput, "websiteUrl">;
}

export interface LeadApiSuccessResponse {
  lead: LeadRecord;
  webhookPayload: CanonicalWebhookPayload;
  trace: PipelineStepTrace[];
}

export interface ApiErrorResponse {
  error:
    | "invalid_json"
    | "payload_too_large"
    | "validation_error"
    | "spam_detected"
    | "rate_limit_exceeded"
    | "upstream_unavailable";
  message: string;
  fieldErrors?: Record<string, string>;
}
