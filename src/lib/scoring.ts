import type {
  BudgetRange,
  CanonicalWebhookPayload,
  LeadDrafts,
  LeadInput,
  LeadRecord,
  LeadTier,
  ProjectType,
  ScoreFactor,
  TimelineOption,
} from "./types";
import {
  getBudgetRangeLabel,
  getProjectTypeLabel,
  getTimelineLabel,
  isCorporateEmail,
} from "./validation";

const BUDGET_POINTS: Record<BudgetRange, { points: number; reason: string }> = {
  over_150k: {
    points: 40,
    reason: "Capital budget above $150k supports full architectural scope",
  },
  "50k_150k": {
    points: 32,
    reason: "Mid-to-high commercial budget fits full build delivery",
  },
  "15k_50k": {
    points: 20,
    reason: "Focused renovation budget suits targeted interior upgrades",
  },
  undecided: {
    points: 10,
    reason: "Budget not finalized yet; requires scoping call",
  },
  under_15k: {
    points: 8,
    reason: "Small initial budget fits advisory or phased planning",
  },
};

const TIMELINE_POINTS: Record<
  TimelineOption,
  { points: number; reason: string }
> = {
  immediate_30d: {
    points: 30,
    reason: "Immediate 30-day target indicates active lease or handover date",
  },
  quarter_1_3m: {
    points: 22,
    reason: "1 to 3 month window aligns with near-term design scheduling",
  },
  half_year_3_6m: {
    points: 12,
    reason: "3 to 6 month runway leaves time for concept refinement",
  },
  exploring: {
    points: 5,
    reason: "Exploratory timeframe with no committed start date yet",
  },
};

const PROJECT_SCOPE_BASE: Record<ProjectType, number> = {
  office_fitout: 14,
  retail_renovation: 14,
  hospitality_space: 14,
  workspace_refresh: 10,
  advisory_only: 6,
};

export interface ScoreLeadResult {
  score: number;
  tier: LeadTier;
  recommendedSla: string;
  factors: ScoreFactor[];
}

export function scoreLead(input: LeadInput): ScoreLeadResult {
  const budgetEntry = BUDGET_POINTS[input.budgetRange];
  const timelineEntry = TIMELINE_POINTS[input.timeline];

  const baseScope = PROJECT_SCOPE_BASE[input.projectType];
  const detailedBrief = input.projectBrief.trim().length >= 60;
  const briefBonus = detailedBrief ? 6 : 2;
  const scopePoints = baseScope + briefBonus;
  const scopeReason = detailedBrief
    ? `${getProjectTypeLabel(input.projectType)} with concrete brief details (+${briefBonus} brief specificity)`
    : `${getProjectTypeLabel(input.projectType)} with brief overview (+${briefBonus} brief specificity)`;

  const corporate = isCorporateEmail(input.email);
  const domainPoints = corporate ? 10 : 4;
  const domainReason = corporate
    ? "Business email domain signals direct company inquiry"
    : "Personal webmail address requires standard company verification";

  const factors: ScoreFactor[] = [
    {
      id: "budget",
      label: "Budget Fit",
      points: budgetEntry.points,
      maxPoints: 40,
      reason: budgetEntry.reason,
    },
    {
      id: "timeline",
      label: "Timeline Urgency",
      points: timelineEntry.points,
      maxPoints: 30,
      reason: timelineEntry.reason,
    },
    {
      id: "scope",
      label: "Scope & Brief Clarity",
      points: scopePoints,
      maxPoints: 20,
      reason: scopeReason,
    },
    {
      id: "domain",
      label: "Business Domain Signal",
      points: domainPoints,
      maxPoints: 10,
      reason: domainReason,
    },
  ];

  const score = factors.reduce((sum, factor) => sum + factor.points, 0);

  let tier: LeadTier;
  let recommendedSla: string;

  if (score >= 75) {
    tier = "Hot";
    recommendedSla = "Personal response within 2 business hours";
  } else if (score >= 45) {
    tier = "Warm";
    recommendedSla = "Tailored follow-up within 1 business day";
  } else {
    tier = "Cold";
    recommendedSla = "Automated planning guide + nurture follow-up";
  }

  return {
    score,
    tier,
    recommendedSla,
    factors,
  };
}

export function buildDeterministicDrafts(
  input: LeadInput,
  scoreResult: ScoreLeadResult,
): { summary: string; nextAction: string; drafts: LeadDrafts } {
  const projectLabel = getProjectTypeLabel(input.projectType);
  const budgetLabel = getBudgetRangeLabel(input.budgetRange);
  const timelineLabel = getTimelineLabel(input.timeline);
  const firstName = input.fullName.split(/\s+/)[0] || input.fullName;

  const summary = `${input.company} submitted a ${projectLabel.toLowerCase()} inquiry (${budgetLabel}, ${timelineLabel}, ${input.squareFootage}). Scored ${scoreResult.score}/100 (${scoreResult.tier} priority) based on budget fit, urgency, brief clarity, and email domain.`;

  let nextAction: string;
  let clientReplySubject: string;
  let clientReplyBody: string;

  if (scoreResult.tier === "Hot") {
    nextAction =
      "Assign senior project architect today and offer two 20-minute site walk slots within 48 hours.";
    clientReplySubject = `Alder & Loom: Next steps for ${input.company} (${projectLabel})`;
    clientReplyBody = [
      `Hi ${input.fullName},`,
      "",
      `Thank you for sharing the details for ${input.company}'s ${projectLabel.toLowerCase()} project.`,
      "",
      `Because your target window is ${timelineLabel.toLowerCase()} with an estimated range of ${budgetLabel}, our senior studio lead has flagged your brief for priority review. We can confirm initial feasibility and walk through floor-plan constraints on a short call.`,
      "",
      "To prepare for our conversation, please reply with:",
      "1. Any existing floor plan or landlord test-fit PDF (if available).",
      "2. Two time windows over the next 48 hours that work for a 20-minute site or video review.",
      "",
      `Expected response window: ${scoreResult.recommendedSla}.`,
      "",
      "Best regards,",
      "Alder & Loom Commercial Interiors",
      "(Live Interactive Demo Auto-Reply)",
    ].join("\n");
  } else if (scoreResult.tier === "Warm") {
    nextAction =
      "Send commercial scope checklist within 1 business day and confirm floor-plan availability before quoting.";
    clientReplySubject = `Alder & Loom: Consultation received for ${input.company}`;
    clientReplyBody = [
      `Hi ${input.fullName},`,
      "",
      `Thanks for reaching out about ${input.company}'s ${projectLabel.toLowerCase()} inquiry.`,
      "",
      `We logged your project scope (${input.squareFootage}, ${budgetLabel}, ${timelineLabel.toLowerCase()}) and will review fit with our project team within one business day.`,
      "",
      `In the meantime, feel free to reply to this email with a rough layout sketch or two reference spaces you like, ${firstName}. That helps us bring concrete budget benchmarks to our first call.`,
      "",
      "Best regards,",
      "Alder & Loom Commercial Interiors",
      "(Live Interactive Demo Auto-Reply)",
    ].join("\n");
  } else {
    nextAction =
      "Keep in quarterly nurture queue and check back once lease timing or budget range is confirmed.";
    clientReplySubject = `Alder & Loom: Planning notes for your ${projectLabel.toLowerCase()} inquiry`;
    clientReplyBody = [
      `Hi ${input.fullName},`,
      "",
      `Thank you for contacting Alder & Loom regarding ${input.company}.`,
      "",
      `Since you are currently in the early planning stage (${timelineLabel.toLowerCase()}), we have logged your brief so you will not have to repeat it later. When your target move-in window or floor plan firms up, reply directly to this message and we will map out preliminary milestones and cost ranges.`,
      "",
      "Helpful prep items before scheduling a full site walk:",
      "1. Confirmed building address or lease candidate.",
      "2. Target headcount or daily customer capacity.",
      "3. Desired handover quarter.",
      "",
      "Warm regards,",
      "Alder & Loom Commercial Interiors",
      "(Live Interactive Demo Auto-Reply)",
    ].join("\n");
  }

  const ownerAlertText = [
    `[${scoreResult.tier.toUpperCase()} LEAD | ${scoreResult.score}/100] ${input.company}`,
    `Contact: ${input.fullName} <${input.email}>`,
    `Scope: ${projectLabel} | ${input.squareFootage}`,
    `Budget & Timing: ${budgetLabel} | ${timelineLabel}`,
    `SLA: ${scoreResult.recommendedSla}`,
    `Recommended Action: ${nextAction}`,
    `Brief: ${input.projectBrief}`,
  ].join("\n");

  return {
    summary,
    nextAction,
    drafts: {
      clientReplySubject,
      clientReplyBody,
      ownerAlertText,
    },
  };
}

export function buildWebhookPayload(lead: LeadRecord): CanonicalWebhookPayload {
  return {
    event: "lead.captured",
    leadId: lead.id,
    submittedAt: lead.submittedAt,
    isDemoPreset: lead.isDemoPreset,
    contact: {
      fullName: lead.contact.fullName,
      email: lead.contact.email,
      company: lead.contact.company,
    },
    project: {
      projectType: lead.project.projectType,
      budgetRange: lead.project.budgetRange,
      timeline: lead.project.timeline,
      squareFootage: lead.project.squareFootage,
      projectBrief: lead.project.projectBrief,
    },
    classification: {
      score: lead.classification.score,
      tier: lead.classification.tier,
      summary: lead.classification.summary,
      recommendedSla: lead.classification.recommendedSla,
      scoringEngine: lead.classification.scoringEngine,
      draftEngine: lead.classification.draftEngine,
    },
    drafts: {
      clientReplySubject: lead.drafts.clientReplySubject,
      clientReplyBody: lead.drafts.clientReplyBody,
      ownerAlertText: lead.drafts.ownerAlertText,
    },
  };
}
