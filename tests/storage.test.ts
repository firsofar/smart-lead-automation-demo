import { describe, expect, it } from "vitest";
import {
  clearSessionLeads,
  loadSessionLeads,
  saveSessionLeads,
  SESSION_STORAGE_KEY,
} from "@/lib/storage";
import type { LeadRecord } from "@/lib/types";

class MemoryStorage implements Storage {
  private store = new Map<string, string>();
  get length(): number {
    return this.store.size;
  }
  clear(): void {
    this.store.clear();
  }
  getItem(key: string): string | null {
    return this.store.get(key) ?? null;
  }
  key(index: number): string | null {
    return Array.from(this.store.keys())[index] ?? null;
  }
  removeItem(key: string): void {
    this.store.delete(key);
  }
  setItem(key: string, value: string): void {
    this.store.set(key, value);
  }
}

const SAMPLE_RECORD: LeadRecord = {
  id: "ld_storage_1",
  submittedAt: "2026-12-22T07:00:00.000Z",
  isDemoPreset: true,
  crmStatus: "new",
  contact: {
    fullName: "Claire Donovan",
    email: "claire@northstar-health.example",
    company: "Northstar Clinical Group",
  },
  project: {
    projectType: "office_fitout",
    budgetRange: "over_150k",
    timeline: "immediate_30d",
    squareFootage: "5,000+ sq ft",
    projectBrief: "Commercial office fit-out brief with detailed timeline.",
  },
  classification: {
    score: 100,
    tier: "Hot",
    summary: "Priority inquiry.",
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

describe("browser localStorage lead persistence", () => {
  it("recovers cleanly to empty array on missing, malformed, or non-array JSON", () => {
    const storage = new MemoryStorage();
    expect(loadSessionLeads(storage)).toEqual([]);

    storage.setItem(SESSION_STORAGE_KEY, "{broken-json");
    expect(loadSessionLeads(storage)).toEqual([]);

    storage.setItem(SESSION_STORAGE_KEY, JSON.stringify({ not: "an array" }));
    expect(loadSessionLeads(storage)).toEqual([]);

    storage.setItem(
      SESSION_STORAGE_KEY,
      JSON.stringify([
        { invalid: "shape" },
        {
          id: "ld_partial",
          submittedAt: "2026-12-22T07:00:00.000Z",
          crmStatus: "new",
          contact: {},
          project: {},
          classification: {},
          drafts: {},
          delivery: {},
        },
        {
          ...SAMPLE_RECORD,
          id: "ld_bad_status",
          crmStatus: "unknown_status",
        },
        SAMPLE_RECORD,
      ]),
    );
    expect(loadSessionLeads(storage)).toEqual([SAMPLE_RECORD]);
  });

  it("saves, loads, and clears valid LeadRecord arrays cleanly", () => {
    const storage = new MemoryStorage();
    saveSessionLeads([SAMPLE_RECORD], storage);
    expect(loadSessionLeads(storage)).toEqual([SAMPLE_RECORD]);

    clearSessionLeads(storage);
    expect(loadSessionLeads(storage)).toEqual([]);
  });
});
