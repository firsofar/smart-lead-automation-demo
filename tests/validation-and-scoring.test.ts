import { describe, expect, it } from "vitest";
import { DEMO_PRESETS, validateLeadInput } from "@/lib/validation";
import {
  buildDeterministicDrafts,
  buildWebhookPayload,
  scoreLead,
} from "@/lib/scoring";
import type { LeadInput, LeadRecord } from "@/lib/types";

const VALID_HOT_INPUT: LeadInput = {
  fullName: "Hannah Lindholm",
  email: "hannah@northharborfreight.example",
  company: "North Harbor Logistics",
  projectType: "office_fitout",
  budgetRange: "over_150k",
  timeline: "immediate_30d",
  squareFootage: "5,000+ sq ft",
  projectBrief:
    "Relocating our 42-person operations team into a 6,200 sq ft shell in Chicago West Loop. Need acoustic meeting rooms, reception millwork, and phased move-in within four weeks.",
  isDemoPreset: false,
  websiteUrl: "",
};

describe("validateLeadInput", () => {
  it("accepts and trims valid commercial lead input", () => {
    const result = validateLeadInput({
      ...VALID_HOT_INPUT,
      fullName: "  Hannah Lindholm  ",
      email: "  HANNAH@northharborfreight.example ",
      company: " North Harbor Logistics ",
    });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.fullName).toBe("Hannah Lindholm");
      expect(result.data.email).toBe("hannah@northharborfreight.example");
      expect(result.data.company).toBe("North Harbor Logistics");
    }
  });

  it("rejects whitespace-only required fields and invalid email with per-field errors", () => {
    const result = validateLeadInput({
      fullName: "   ",
      email: "not-an-email",
      company: " ",
      projectType: "invalid_type",
      budgetRange: "unknown",
      timeline: "yesterday",
      squareFootage: "",
      projectBrief: "   too short ",
    });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.code).toBe("validation_error");
      expect(result.fieldErrors.fullName).toBeTruthy();
      expect(result.fieldErrors.email).toBeTruthy();
      expect(result.fieldErrors.company).toBeTruthy();
      expect(result.fieldErrors.projectType).toBeTruthy();
      expect(result.fieldErrors.budgetRange).toBeTruthy();
      expect(result.fieldErrors.timeline).toBeTruthy();
      expect(result.fieldErrors.projectBrief).toBeTruthy();
    }
  });

  it("rejects projectBrief longer than 1500 characters", () => {
    const result = validateLeadInput({
      ...VALID_HOT_INPUT,
      projectBrief: "a".repeat(1501),
    });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.code).toBe("validation_error");
      expect(result.fieldErrors.projectBrief).toBeTruthy();
    }
  });

  it("strips CR/LF characters from fullName and company to prevent subject header injection", () => {
    const result = validateLeadInput({
      ...VALID_HOT_INPUT,
      fullName: "Hannah\r\nBcc: evil@attacker.example",
      company: "North Harbor\nInjected",
    });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.fullName).not.toMatch(/[\r\n]/);
      expect(result.data.company).not.toMatch(/[\r\n]/);
    }
  });

  it("detects non-empty honeypot websiteUrl as spam", () => {
    const result = validateLeadInput({
      ...VALID_HOT_INPUT,
      websiteUrl: "https://spam.invalid",
    });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.code).toBe("spam_detected");
    }
  });
});

describe("scoreLead deterministic 4-factor rubric", () => {
  it("scores maximum Hot lead at 100 with matching factor sum", () => {
    const scored = scoreLead(VALID_HOT_INPUT);
    const factorSum = scored.factors.reduce((acc, f) => acc + f.points, 0);

    expect(scored.score).toBe(100);
    expect(factorSum).toBe(100);
    expect(scored.tier).toBe("Hot");
    expect(scored.factors).toHaveLength(4);
  });

  it("scores Warm lead accurately with free webmail and medium timeline", () => {
    const warmInput: LeadInput = {
      fullName: "Devon Morales",
      email: "devon.morales@gmail.com",
      company: "Cedar Street Bakery",
      projectType: "workspace_refresh",
      budgetRange: "15k_50k",
      timeline: "quarter_1_3m",
      squareFootage: "1,500 - 5,000 sq ft",
      projectBrief: "Updating back office desks and lighting.",
      isDemoPreset: false,
    };

    const scored = scoreLead(warmInput);
    const factorSum = scored.factors.reduce((acc, f) => acc + f.points, 0);

    expect(scored.score).toBe(58);
    expect(factorSum).toBe(58);
    expect(scored.tier).toBe("Warm");
  });

  it("scores Cold lead accurately when budget is small and exploring", () => {
    const coldInput: LeadInput = {
      fullName: "Tessa Cho",
      email: "tessa.cho@gmail.com",
      company: "Independent Consultant",
      projectType: "advisory_only",
      budgetRange: "under_15k",
      timeline: "exploring",
      squareFootage: "< 1,500 sq ft",
      projectBrief: "Just gathering rough ideas for next year.",
      isDemoPreset: false,
    };

    const scored = scoreLead(coldInput);
    const factorSum = scored.factors.reduce((acc, f) => acc + f.points, 0);

    expect(scored.score).toBe(25);
    expect(factorSum).toBe(25);
    expect(scored.tier).toBe("Cold");
  });
});

describe("DEMO_PRESETS and deterministic drafts", () => {
  it("ships 3 valid RFC 2606 .example presets covering Hot, Warm, and Cold tiers", () => {
    expect(DEMO_PRESETS).toHaveLength(3);

    const tiers = DEMO_PRESETS.map((preset) => {
      const validated = validateLeadInput(preset.payload);
      expect(validated.ok).toBe(true);
      expect(preset.payload.isDemoPreset).toBe(true);
      expect(preset.payload.email.endsWith(".example")).toBe(true);

      const scored = scoreLead(preset.payload);
      expect(scored.tier).toBe(preset.expectedTier);
      return scored.tier;
    });

    expect(tiers).toEqual(["Hot", "Warm", "Cold"]);
  });

  it("builds natural drafts with zero em dashes and builds canonical webhook payload", () => {
    const scored = scoreLead(VALID_HOT_INPUT);
    const { summary, nextAction, drafts } = buildDeterministicDrafts(
      VALID_HOT_INPUT,
      scored,
    );

    const combinedText = [
      summary,
      nextAction,
      drafts.clientReplySubject,
      drafts.clientReplyBody,
      drafts.ownerAlertText,
    ].join("\n");

    expect(combinedText).not.toContain("\u2014");
    expect(drafts.clientReplyBody).toContain(VALID_HOT_INPUT.fullName);
    expect(drafts.ownerAlertText).toContain(VALID_HOT_INPUT.company);

    const record: LeadRecord = {
      id: "ld_test_1",
      submittedAt: "2026-12-22T07:00:00.000Z",
      isDemoPreset: false,
      crmStatus: "new",
      contact: {
        fullName: VALID_HOT_INPUT.fullName,
        email: VALID_HOT_INPUT.email,
        company: VALID_HOT_INPUT.company,
      },
      project: {
        projectType: VALID_HOT_INPUT.projectType,
        budgetRange: VALID_HOT_INPUT.budgetRange,
        timeline: VALID_HOT_INPUT.timeline,
        squareFootage: VALID_HOT_INPUT.squareFootage,
        projectBrief: VALID_HOT_INPUT.projectBrief,
      },
      classification: {
        score: scored.score,
        tier: scored.tier,
        summary,
        nextAction,
        recommendedSla: scored.recommendedSla,
        scoringEngine: "deterministic-rubric",
        draftEngine: "template-engine",
        factors: scored.factors,
      },
      drafts,
      delivery: {
        emailDelivery: "simulated",
        webhookDelivery: "simulated",
        deliveryNote: "Simulated in demo mode",
      },
    };

    const webhook = buildWebhookPayload(record);
    expect(webhook.event).toBe("lead.captured");
    expect(webhook.leadId).toBe("ld_test_1");
    expect(webhook.contact.email).toBe(VALID_HOT_INPUT.email);
    expect(webhook.classification.tier).toBe("Hot");
    expect(webhook.drafts.clientReplySubject).toBe(drafts.clientReplySubject);
  });
});
