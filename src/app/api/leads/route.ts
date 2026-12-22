import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import {
  checkRateLimit,
  dispatchLeadIntegrations,
  enrichDraftsWithLlm,
  getRuntimeCapabilities,
} from "@/lib/adapters";
import {
  buildDeterministicDrafts,
  buildWebhookPayload,
  scoreLead,
} from "@/lib/scoring";
import type {
  ApiErrorResponse,
  LeadApiSuccessResponse,
  LeadRecord,
  PipelineStepTrace,
} from "@/lib/types";
import { validateLeadInput } from "@/lib/validation";

function getClientIp(request: NextRequest): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    return forwarded.split(",")[0]?.trim() || "local";
  }
  return request.headers.get("x-real-ip")?.trim() || "local";
}

function createLeadId(): string {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  const randomPart = crypto.randomBytes(4).toString("hex");
  return `ld_${datePart}_${randomPart}`;
}

const MAX_PAYLOAD_BYTES = 16_384;

export async function GET(): Promise<NextResponse> {
  const mode = getRuntimeCapabilities();
  return NextResponse.json(
    { mode },
    { status: 200, headers: { "Cache-Control": "no-store" } },
  );
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  const rate = checkRateLimit(getClientIp(request));
  if (!rate.allowed) {
    const body: ApiErrorResponse = {
      error: "rate_limit_exceeded",
      message: `Too many submissions from this IP. Wait ${rate.retryAfterSeconds} seconds and try again.`,
    };
    return NextResponse.json(body, {
      status: 429,
      headers: { "Retry-After": String(rate.retryAfterSeconds) },
    });
  }

  const declaredLength = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(declaredLength) && declaredLength > MAX_PAYLOAD_BYTES) {
    const body: ApiErrorResponse = {
      error: "payload_too_large",
      message: "Request body exceeds the 16 KB limit.",
    };
    return NextResponse.json(body, { status: 413 });
  }

  let rawText: string;
  try {
    rawText = await request.text();
  } catch {
    const body: ApiErrorResponse = {
      error: "invalid_json",
      message: "Unable to read request body.",
    };
    return NextResponse.json(body, { status: 400 });
  }

  if (Buffer.byteLength(rawText, "utf8") > MAX_PAYLOAD_BYTES) {
    const body: ApiErrorResponse = {
      error: "payload_too_large",
      message: "Request body exceeds the 16 KB limit.",
    };
    return NextResponse.json(body, { status: 413 });
  }

  let parsedBody: unknown;
  try {
    parsedBody = JSON.parse(rawText);
  } catch {
    const body: ApiErrorResponse = {
      error: "invalid_json",
      message: "Request body must be valid JSON.",
    };
    return NextResponse.json(body, { status: 400 });
  }

  if (!parsedBody || typeof parsedBody !== "object" || Array.isArray(parsedBody)) {
    const body: ApiErrorResponse = {
      error: "invalid_json",
      message: "Request body must be a JSON object.",
    };
    return NextResponse.json(body, { status: 400 });
  }

  const step1Start = performance.now();
  const validation = validateLeadInput(parsedBody);
  const step1Ms = Math.max(1, Math.round(performance.now() - step1Start));

  if (!validation.ok) {
    if (validation.code === "spam_detected") {
      const body: ApiErrorResponse = {
        error: "spam_detected",
        message: "Submission blocked by automated spam filter.",
      };
      return NextResponse.json(body, { status: 400 });
    }

    const body: ApiErrorResponse = {
      error: "validation_error",
      message: "Please fix the highlighted fields before submitting.",
      fieldErrors: validation.fieldErrors,
    };
    return NextResponse.json(body, { status: 400 });
  }

  const caps = getRuntimeCapabilities();
  const simulateFailureRequested =
    (parsedBody as Record<string, unknown>).simulateFailure === true;
  if (caps.demoToolsEnabled && simulateFailureRequested) {
    const body: ApiErrorResponse = {
      error: "upstream_unavailable",
      message:
        "Simulated downstream automation timeout. Turn off Simulate Error or retry to complete capture.",
    };
    return NextResponse.json(body, { status: 503 });
  }

  const input = validation.data;

  const step2Start = performance.now();
  const scoreResult = scoreLead(input);
  const step2Ms = Math.max(1, Math.round(performance.now() - step2Start));

  const step3Start = performance.now();
  const deterministicDrafts = buildDeterministicDrafts(input, scoreResult);
  const enriched = await enrichDraftsWithLlm(
    input,
    scoreResult,
    deterministicDrafts,
  );
  const step3Ms = Math.max(1, Math.round(performance.now() - step3Start));

  const lead: LeadRecord = {
    id: createLeadId(),
    submittedAt: new Date().toISOString(),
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
      score: scoreResult.score,
      tier: scoreResult.tier,
      summary: enriched.summary,
      nextAction: enriched.nextAction,
      recommendedSla: scoreResult.recommendedSla,
      scoringEngine: "deterministic-rubric",
      draftEngine: enriched.draftEngine,
      factors: scoreResult.factors,
    },
    drafts: enriched.drafts,
    delivery: {
      emailDelivery: "simulated",
      webhookDelivery: "simulated",
      deliveryNote: "",
    },
  };

  const webhookPayload = buildWebhookPayload(lead);

  const step4Start = performance.now();
  const delivery = await dispatchLeadIntegrations(lead, webhookPayload);
  const step4Ms = Math.max(1, Math.round(performance.now() - step4Start));
  lead.delivery = delivery;

  const draftModeLabel =
    enriched.draftEngine === "gemini-api"
      ? "Gemini API"
      : enriched.draftEngine === "openai-api"
        ? "OpenAI API"
        : "Template Engine";

  const syncModeLabel =
    delivery.webhookDelivery === "sent"
      ? "n8n Webhook Live"
      : delivery.emailDelivery === "sent"
        ? "Resend Live"
        : delivery.emailDelivery === "skipped_demo_preset"
          ? "Preset Guard"
          : "Local Preview";

  const trace: PipelineStepTrace[] = [
    {
      step: "01",
      title: "Validate & Capture",
      status: "completed",
      durationMs: step1Ms,
      detail: `Sanitized payload for ${lead.contact.company} (ID ${lead.id}).`,
      modeLabel: "Server Validation",
    },
    {
      step: "02",
      title: "Score & Classify",
      status: "completed",
      durationMs: step2Ms,
      detail: `Assigned ${lead.classification.tier} priority (${lead.classification.score}/100) via 4-factor rubric.`,
      modeLabel: "Rubric Engine",
    },
    {
      step: "03",
      title: "Draft Follow-Up & Alert",
      status: "completed",
      durationMs: step3Ms,
      detail: `Generated client reply and owner summary (${lead.classification.recommendedSla}).`,
      modeLabel: draftModeLabel,
    },
    {
      step: "04",
      title: "Sync CRM & Webhook",
      status:
        delivery.webhookDelivery === "failed" || delivery.emailDelivery === "failed"
          ? "failed"
          : "completed",
      durationMs: step4Ms,
      detail: delivery.deliveryNote,
      modeLabel: syncModeLabel,
    },
  ];

  const responsePayload: LeadApiSuccessResponse = {
    lead,
    webhookPayload,
    trace,
  };

  return NextResponse.json(responsePayload, { status: 201 });
}
