import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { GET as getLeads, POST as postLead } from "@/app/api/leads/route";
import {
  dispatchLeadIntegrations,
  enrichDraftsWithLlm,
  getRuntimeCapabilities,
  resetRateLimiterForTests,
} from "@/lib/adapters";
import { buildDeterministicDrafts, buildWebhookPayload, scoreLead } from "@/lib/scoring";
import { DEMO_PRESETS } from "@/lib/validation";
import type { LeadInput, LeadRecord } from "@/lib/types";

const BASE_VALID_BODY: LeadInput = {
  fullName: "Elena Brooks",
  email: "elena@meridian-offices.example",
  company: "Meridian Property Group",
  projectType: "office_fitout",
  budgetRange: "50k_150k",
  timeline: "immediate_30d",
  squareFootage: "1,500 - 5,000 sq ft",
  projectBrief:
    "Refitting a 3,400 sq ft commercial office suite in Seattle with glass meeting rooms and acoustic ceilings within 30 days.",
  isDemoPreset: false,
  websiteUrl: "",
};

function makeJsonRequest(
  body: unknown,
  headers: Record<string, string> = {},
): NextRequest {
  const raw = typeof body === "string" ? body : JSON.stringify(body);
  return new NextRequest("http://localhost:3000/api/leads", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-forwarded-for": "203.0.113.10",
      ...headers,
    },
    body: raw,
  });
}

describe("stateless /api/leads route", () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    resetRateLimiterForTests();
    process.env = { ...originalEnv };
    delete process.env.GEMINI_API_KEY;
    delete process.env.OPENAI_API_KEY;
    delete process.env.RESEND_API_KEY;
    delete process.env.RESEND_FROM_EMAIL;
    delete process.env.OWNER_NOTIFY_EMAIL;
    delete process.env.N8N_WEBHOOK_URL;
    delete process.env.N8N_WEBHOOK_SECRET;
    delete process.env.ENABLE_DEMO_TOOLS;
  });

  afterEach(() => {
    process.env = { ...originalEnv };
    vi.restoreAllMocks();
  });

  it("GET /api/leads returns runtime capabilities only without shared lead PII or secrets", async () => {
    process.env.N8N_WEBHOOK_SECRET = "super-secret-value";
    const res = await getLeads();
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json).toEqual({
      mode: {
        ai: "demo",
        email: "demo",
        webhook: "demo",
        demoToolsEnabled: true,
      },
    });
    expect("leads" in json).toBe(false);
    expect(JSON.stringify(json)).not.toContain("super-secret-value");
  });

  it("returns 400 invalid_json on malformed JSON or JSON array body", async () => {
    const brokenRes = await postLead(makeJsonRequest("{broken-json"));
    const brokenBody = await brokenRes.json();
    expect(brokenRes.status).toBe(400);
    expect(brokenBody.error).toBe("invalid_json");

    const arrayRes = await postLead(makeJsonRequest(["not", "an", "object"]));
    const arrayBody = await arrayRes.json();
    expect(arrayRes.status).toBe(400);
    expect(arrayBody.error).toBe("invalid_json");

    const nullRes = await postLead(makeJsonRequest("null"));
    const nullBody = await nullRes.json();
    expect(nullRes.status).toBe(400);
    expect(nullBody.error).toBe("invalid_json");
  });

  it("rejects oversized request bodies above 16 KB with 413 payload_too_large", async () => {
    const hugeBody = JSON.stringify({
      ...BASE_VALID_BODY,
      projectBrief: "x".repeat(20_000),
    });
    const res = await postLead(makeJsonRequest(hugeBody));
    const body = await res.json();

    expect(res.status).toBe(413);
    expect(body.error).toBe("payload_too_large");
  });

  it("never calls external adapters on 400 validation_error or 400 spam_detected", async () => {
    process.env.N8N_WEBHOOK_URL = "https://n8n.internal.example/webhook/test";
    process.env.GEMINI_API_KEY = "test-gemini-key";
    const fetchSpy = vi.spyOn(globalThis, "fetch");

    const invalidRes = await postLead(
      makeJsonRequest({ ...BASE_VALID_BODY, fullName: "   " }),
    );
    expect(invalidRes.status).toBe(400);

    const spamRes = await postLead(
      makeJsonRequest({ ...BASE_VALID_BODY, websiteUrl: "http://bot.invalid" }),
    );
    expect(spamRes.status).toBe(400);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("returns 400 validation_error with per-field errors for invalid fields", async () => {
    const res = await postLead(
      makeJsonRequest({
        ...BASE_VALID_BODY,
        fullName: "   ",
        email: "bad-email",
      }),
    );
    const body = await res.json();

    expect(res.status).toBe(400);
    expect(body.error).toBe("validation_error");
    expect(body.fieldErrors.fullName).toBeTruthy();
    expect(body.fieldErrors.email).toBeTruthy();
  });

  it("returns 400 spam_detected when honeypot websiteUrl is filled", async () => {
    const res = await postLead(
      makeJsonRequest({
        ...BASE_VALID_BODY,
        websiteUrl: "https://bot-link.invalid",
      }),
    );
    const body = await res.json();

    expect(res.status).toBe(400);
    expect(body.error).toBe("spam_detected");
  });

  it("returns 201 with classified lead, canonical webhookPayload, and 4-step trace in demo mode", async () => {
    const res = await postLead(makeJsonRequest(BASE_VALID_BODY));
    const body = await res.json();

    expect(res.status).toBe(201);
    expect(body.lead.id).toMatch(/^ld_/);
    expect(body.lead.classification.tier).toBe("Hot");
    expect(body.lead.classification.score).toBe(92);
    expect(body.lead.delivery.emailDelivery).toBe("simulated");
    expect(body.lead.delivery.webhookDelivery).toBe("simulated");
    expect(body.webhookPayload.event).toBe("lead.captured");
    expect(body.webhookPayload.leadId).toBe(body.lead.id);
    expect(body.trace).toHaveLength(4);
    expect(body.trace.map((t: { step: string }) => t.step)).toEqual([
      "01",
      "02",
      "03",
      "04",
    ]);
  });

  it("honors simulateFailure only when strictly boolean true and demoToolsEnabled is true", async () => {
    const stringFalseRes = await postLead(
      makeJsonRequest({ ...BASE_VALID_BODY, simulateFailure: "false" }),
    );
    expect(stringFalseRes.status).toBe(201);

    const failRes = await postLead(
      makeJsonRequest({ ...BASE_VALID_BODY, simulateFailure: true }),
    );
    const failBody = await failRes.json();
    expect(failRes.status).toBe(503);
    expect(failBody.error).toBe("upstream_unavailable");

    process.env.ENABLE_DEMO_TOOLS = "false";
    const okRes = await postLead(
      makeJsonRequest({ ...BASE_VALID_BODY, simulateFailure: true }),
    );
    expect(okRes.status).toBe(201);
  });

  it("rate limits after 10 submissions per IP within 60 seconds with 429 and Retry-After", async () => {
    for (let i = 0; i < 10; i++) {
      const res = await postLead(
        makeJsonRequest(BASE_VALID_BODY, { "x-forwarded-for": "198.51.100.42" }),
      );
      expect(res.status).toBe(201);
    }

    const blocked = await postLead(
      makeJsonRequest(BASE_VALID_BODY, { "x-forwarded-for": "198.51.100.42" }),
    );
    const blockedBody = await blocked.json();

    expect(blocked.status).toBe(429);
    expect(blockedBody.error).toBe("rate_limit_exceeded");
    expect(Number(blocked.headers.get("retry-after"))).toBeGreaterThan(0);
  });
});

describe("live adapter ownership and demo-preset guardrails", () => {
  function makeLeadRecord(input: LeadInput): LeadRecord {
    const scored = scoreLead(input);
    const { summary, nextAction, drafts } = buildDeterministicDrafts(
      input,
      scored,
    );
    return {
      id: "ld_guard_1",
      submittedAt: "2026-12-22T07:00:00.000Z",
      isDemoPreset: Boolean(input.isDemoPreset),
      crmStatus: "new",
      contact: {
        fullName: input.fullName,
        email: input.email,
        company: input.company,
      },
      project: {
        projectType: input.projectType,
        budgetRange: input.budgetRange,
        timeline: input.timeline,
        squareFootage: input.squareFootage,
        projectBrief: input.projectBrief,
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
        deliveryNote: "",
      },
    };
  }

  it("skips Resend outbound email when isDemoPreset is true even if RESEND_API_KEY is configured", async () => {
    const fetchMock = vi.fn();
    const presetLead = makeLeadRecord(DEMO_PRESETS[0].payload);
    const payload = buildWebhookPayload(presetLead);

    const delivery = await dispatchLeadIntegrations(
      presetLead,
      payload,
      {
        RESEND_API_KEY: "re_test_key",
        RESEND_FROM_EMAIL: "studio@alderloom.example",
      },
      fetchMock as unknown as typeof fetch,
    );

    expect(fetchMock).not.toHaveBeenCalled();
    expect(delivery.emailDelivery).toBe("skipped_demo_preset");
    expect(delivery.webhookDelivery).toBe("simulated");
  });

  it("delegates email to n8n and sends X-Webhook-Secret when both N8N_WEBHOOK_URL and RESEND_API_KEY exist", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ status: "accepted" }), {
        status: 202,
        headers: { "content-type": "application/json" },
      }),
    );

    const liveLead = makeLeadRecord(BASE_VALID_BODY);
    const payload = buildWebhookPayload(liveLead);

    const env = {
      N8N_WEBHOOK_URL: "https://n8n.internal.example/webhook/smart-lead-intake",
      N8N_WEBHOOK_SECRET: "hdr_secret_123",
      RESEND_API_KEY: "re_test_key",
      RESEND_FROM_EMAIL: "studio@alderloom.example",
    };

    const caps = getRuntimeCapabilities(env);
    expect(caps.webhook).toBe("live");
    expect(caps.email).toBe("delegated_to_n8n");
    expect(caps.demoToolsEnabled).toBe(false);

    const delivery = await dispatchLeadIntegrations(
      liveLead,
      payload,
      env,
      fetchMock as unknown as typeof fetch,
    );

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [calledUrl, calledInit] = fetchMock.mock.calls[0];
    expect(calledUrl).toBe(env.N8N_WEBHOOK_URL);
    expect((calledInit.headers as Record<string, string>)["X-Webhook-Secret"]).toBe(
      "hdr_secret_123",
    );
    expect(delivery.webhookDelivery).toBe("sent");
    expect(delivery.emailDelivery).toBe("delegated_to_n8n");
  });

  it("keeps emailDelivery as sent if optional OWNER_NOTIFY_EMAIL fails after client email succeeded", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ id: "em_client_1" }), { status: 200 }),
      )
      .mockRejectedValueOnce(new Error("Owner alert timeout"));

    const realContactLead = makeLeadRecord({
      ...BASE_VALID_BODY,
      email: "elena@meridian-property.com",
      isDemoPreset: false,
    });
    const payload = buildWebhookPayload(realContactLead);

    const delivery = await dispatchLeadIntegrations(
      realContactLead,
      payload,
      {
        RESEND_API_KEY: "re_test_key",
        RESEND_FROM_EMAIL: "studio@alderloom.com",
        OWNER_NOTIFY_EMAIL: "owner@alderloom.com",
      },
      fetchMock as unknown as typeof fetch,
    );

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(delivery.emailDelivery).toBe("sent");
    expect(delivery.deliveryNote.toLowerCase()).toContain("owner");
  });

  it("sends GEMINI_API_KEY via x-goog-api-key header and falls back when LLM returns blank fields", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      summary: "   ",
                      nextAction: "Call today",
                      clientReplySubject: "Subject",
                      clientReplyBody: "Body",
                      ownerAlertText: "Alert",
                    }),
                  },
                ],
              },
            },
          ],
        }),
        { status: 200 },
      ),
    );

    const scored = scoreLead(BASE_VALID_BODY);
    const fallback = buildDeterministicDrafts(BASE_VALID_BODY, scored);
    const enriched = await enrichDraftsWithLlm(
      BASE_VALID_BODY,
      scored,
      fallback,
      { GEMINI_API_KEY: "secret-gemini-key" },
      fetchMock as unknown as typeof fetch,
    );

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [calledUrl, calledInit] = fetchMock.mock.calls[0];
    expect(String(calledUrl)).not.toContain("secret-gemini-key");
    expect((calledInit.headers as Record<string, string>)["x-goog-api-key"]).toBe(
      "secret-gemini-key",
    );
    expect(enriched.draftEngine).toBe("template-engine");
    expect(enriched.summary).toBe(fallback.summary);
  });
});
