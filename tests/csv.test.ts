import { describe, expect, it } from "vitest";
import { serializeLeadsToCsv } from "@/lib/csv";
import type { LeadRecord } from "@/lib/types";

function makeRecord(overrides: Partial<LeadRecord["contact"]> = {}): LeadRecord {
  return {
    id: "ld_csv_1",
    submittedAt: "2026-12-22T07:00:00.000Z",
    isDemoPreset: false,
    crmStatus: "new",
    contact: {
      fullName: overrides.fullName ?? "Maya Patel",
      email: overrides.email ?? "maya@studio-example.example",
      company: overrides.company ?? "Signal Works",
    },
    project: {
      projectType: "office_fitout",
      budgetRange: "50k_150k",
      timeline: "immediate_30d",
      squareFootage: "1,500 - 5,000 sq ft",
      projectBrief: 'Need "quiet" rooms, wood panels,\nand fast handover.',
    },
    classification: {
      score: 92,
      tier: "Hot",
      summary: "High-intent commercial office fit-out.",
      nextAction: "Schedule site walk.",
      recommendedSla: "Personal response within 2 business hours",
      scoringEngine: "deterministic-rubric",
      draftEngine: "template-engine",
      factors: [],
    },
    drafts: {
      clientReplySubject: "Subject",
      clientReplyBody: "Body",
      ownerAlertText: "Alert",
    },
    delivery: {
      emailDelivery: "simulated",
      webhookDelivery: "simulated",
      deliveryNote: "Demo mode",
    },
  };
}

describe("serializeLeadsToCsv", () => {
  it("outputs header line when list is empty", () => {
    const csv = serializeLeadsToCsv([]);
    const lines = csv.trim().split("\n");
    expect(lines).toHaveLength(1);
    expect(lines[0]).toContain("Lead ID");
    expect(lines[0]).toContain("CRM Status");
  });

  it("neutralizes leading formula-injection characters and quotes RFC 4180 fields", () => {
    const csv = serializeLeadsToCsv([
      makeRecord({
        fullName: "=cmd|' /C calc'!A0",
        company: "+SUM(A1:A5), \"Alpha\"",
      }),
      makeRecord({
        fullName: "-1+1",
        company: "@HYPERLINK(\"http://evil.invalid\")",
      }),
      makeRecord({
        fullName: "\t=2+2",
        company: "\r+3+3",
      }),
      makeRecord({
        fullName: "\n=1+1",
        company: "  =SUM(A1:A2)",
      }),
    ]);

    expect(csv).toContain(`"'=cmd|' /C calc'!A0"`);
    expect(csv).toContain(`"'+SUM(A1:A5), ""Alpha"""`);
    expect(csv).toContain(`"'-1+1"`);
    expect(csv).toContain(`"'@HYPERLINK(""http://evil.invalid"")"`);
    expect(csv).toContain(`"'\t=2+2"`);
    expect(csv).toContain(`"'\r+3+3"`);
    expect(csv).toContain(`"'\n=1+1"`);
    expect(csv).toContain(`"'  =SUM(A1:A2)"`);
    expect(csv).toContain(`"Need ""quiet"" rooms, wood panels,\nand fast handover."`);
  });
});
