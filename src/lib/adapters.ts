import type {
  CanonicalWebhookPayload,
  DeliveryStatus,
  DraftEngine,
  LeadDeliveryState,
  LeadDrafts,
  LeadInput,
  LeadRecord,
  RuntimeCapabilities,
} from "./types";
import type { ScoreLeadResult } from "./scoring";

const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX_REQUESTS = 10;
const RATE_LIMIT_MAX_KEYS = 2_000;

const ipRequestLog = new Map<string, number[]>();

export function resetRateLimiterForTests(): void {
  ipRequestLog.clear();
}

export function checkRateLimit(
  key: string,
  nowMs: number = Date.now(),
): { allowed: boolean; retryAfterSeconds: number } {
  const normalizedKey = key.trim() || "local";

  if (ipRequestLog.size >= RATE_LIMIT_MAX_KEYS && !ipRequestLog.has(normalizedKey)) {
    const oldestKey = ipRequestLog.keys().next().value;
    if (oldestKey) ipRequestLog.delete(oldestKey);
  }

  const cutoff = nowMs - RATE_LIMIT_WINDOW_MS;
  const recent = (ipRequestLog.get(normalizedKey) ?? []).filter(
    (timestamp) => timestamp > cutoff,
  );

  if (recent.length >= RATE_LIMIT_MAX_REQUESTS) {
    const oldestAllowed = recent[0] ?? nowMs;
    const retryAfterMs = Math.max(1_000, oldestAllowed + RATE_LIMIT_WINDOW_MS - nowMs);
    ipRequestLog.set(normalizedKey, recent);
    return {
      allowed: false,
      retryAfterSeconds: Math.ceil(retryAfterMs / 1_000),
    };
  }

  recent.push(nowMs);
  ipRequestLog.set(normalizedKey, recent);
  return { allowed: true, retryAfterSeconds: 0 };
}

export function getRuntimeCapabilities(
  env: Record<string, string | undefined> = process.env,
): RuntimeCapabilities {
  const hasAi = Boolean(env.GEMINI_API_KEY?.trim() || env.OPENAI_API_KEY?.trim());
  const hasWebhook = Boolean(env.N8N_WEBHOOK_URL?.trim());
  const hasResend = Boolean(
    env.RESEND_API_KEY?.trim() && env.RESEND_FROM_EMAIL?.trim(),
  );

  const rawToggle = env.ENABLE_DEMO_TOOLS?.trim().toLowerCase();
  let demoToolsEnabled: boolean;
  if (rawToggle === "true") {
    demoToolsEnabled = true;
  } else if (rawToggle === "false") {
    demoToolsEnabled = false;
  } else {
    demoToolsEnabled = !(hasWebhook || hasResend);
  }

  return {
    ai: hasAi ? "live" : "demo",
    email: hasWebhook ? "delegated_to_n8n" : hasResend ? "live" : "demo",
    webhook: hasWebhook ? "live" : "demo",
    demoToolsEnabled,
  };
}

function scrubEmDashes(value: string): string {
  return value.replace(/\s*\u2014\s*/g, ", ").trim();
}

function parseLlmEnrichment(rawText: string): {
  summary: string;
  nextAction: string;
  drafts: LeadDrafts;
} | null {
  try {
    const cleaned = rawText
      .replace(/^```json\s*/i, "")
      .replace(/^```\s*/i, "")
      .replace(/\s*```$/, "")
      .trim();
    const parsed = JSON.parse(cleaned) as Record<string, unknown>;
    if (
      typeof parsed.summary === "string" &&
      parsed.summary.trim().length > 0 &&
      typeof parsed.nextAction === "string" &&
      parsed.nextAction.trim().length > 0 &&
      typeof parsed.clientReplySubject === "string" &&
      parsed.clientReplySubject.trim().length > 0 &&
      typeof parsed.clientReplyBody === "string" &&
      parsed.clientReplyBody.trim().length > 0 &&
      typeof parsed.ownerAlertText === "string" &&
      parsed.ownerAlertText.trim().length > 0
    ) {
      return {
        summary: scrubEmDashes(parsed.summary),
        nextAction: scrubEmDashes(parsed.nextAction),
        drafts: {
          clientReplySubject: scrubEmDashes(parsed.clientReplySubject),
          clientReplyBody: scrubEmDashes(parsed.clientReplyBody),
          ownerAlertText: scrubEmDashes(parsed.ownerAlertText),
        },
      };
    }
    return null;
  } catch {
    return null;
  }
}

export async function enrichDraftsWithLlm(
  input: LeadInput,
  scoreResult: ScoreLeadResult,
  fallback: { summary: string; nextAction: string; drafts: LeadDrafts },
  env: Record<string, string | undefined> = process.env,
  fetchImpl: typeof fetch = fetch,
): Promise<{
  summary: string;
  nextAction: string;
  drafts: LeadDrafts;
  draftEngine: DraftEngine;
}> {
  const geminiKey = env.GEMINI_API_KEY?.trim();
  const openaiKey = env.OPENAI_API_KEY?.trim();

  if (!geminiKey && !openaiKey) {
    return { ...fallback, draftEngine: "template-engine" };
  }

  const prompt = [
    "You are an operations assistant for Alder & Loom, a commercial interior architecture studio.",
    "Do NOT change the deterministic lead score or tier. Do NOT use em dashes or marketing buzzwords.",
    "Return valid JSON only with keys: summary, nextAction, clientReplySubject, clientReplyBody, ownerAlertText.",
    `Lead Data: ${JSON.stringify({
      contact: { fullName: input.fullName, company: input.company },
      project: {
        projectType: input.projectType,
        budgetRange: input.budgetRange,
        timeline: input.timeline,
        squareFootage: input.squareFootage,
        projectBrief: input.projectBrief,
      },
      rubric: {
        score: scoreResult.score,
        tier: scoreResult.tier,
        recommendedSla: scoreResult.recommendedSla,
      },
    })}`,
  ].join("\n");

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8_000);

  try {
    if (geminiKey) {
      const response = await fetchImpl(
        "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent",
        {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "x-goog-api-key": geminiKey,
          },
          signal: controller.signal,
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: { responseMimeType: "application/json" },
          }),
        },
      );

      if (response.ok) {
        const data = (await response.json()) as {
          candidates?: { content?: { parts?: { text?: string }[] } }[];
        };
        const text = data.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
        const enriched = parseLlmEnrichment(text);
        if (enriched) {
          return { ...enriched, draftEngine: "gemini-api" };
        }
      }
    } else if (openaiKey) {
      const response = await fetchImpl(
        "https://api.openai.com/v1/chat/completions",
        {
          method: "POST",
          headers: {
            "content-type": "application/json",
            authorization: `Bearer ${openaiKey}`,
          },
          signal: controller.signal,
          body: JSON.stringify({
            model: "gpt-4o-mini",
            response_format: { type: "json_object" },
            messages: [
              {
                role: "system",
                content:
                  "Write clear, concise B2B commercial studio follow-ups as JSON without em dashes.",
              },
              { role: "user", content: prompt },
            ],
          }),
        },
      );

      if (response.ok) {
        const data = (await response.json()) as {
          choices?: { message?: { content?: string } }[];
        };
        const text = data.choices?.[0]?.message?.content ?? "";
        const enriched = parseLlmEnrichment(text);
        if (enriched) {
          return { ...enriched, draftEngine: "openai-api" };
        }
      }
    }
  } catch {
    // Graceful fallback to deterministic template engine below
  } finally {
    clearTimeout(timeout);
  }

  return { ...fallback, draftEngine: "template-engine" };
}

export async function dispatchLeadIntegrations(
  lead: LeadRecord,
  webhookPayload: CanonicalWebhookPayload,
  env: Record<string, string | undefined> = process.env,
  fetchImpl: typeof fetch = fetch,
): Promise<LeadDeliveryState> {
  const webhookUrl = env.N8N_WEBHOOK_URL?.trim();
  const webhookSecret = env.N8N_WEBHOOK_SECRET?.trim();
  const resendKey = env.RESEND_API_KEY?.trim();
  const resendFrom = env.RESEND_FROM_EMAIL?.trim();
  const ownerNotifyEmail = env.OWNER_NOTIFY_EMAIL?.trim();

  if (webhookUrl) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5_000);
    let webhookDelivery: DeliveryStatus = "failed";

    try {
      const headers: Record<string, string> = {
        "content-type": "application/json",
      };
      if (webhookSecret) {
        headers["X-Webhook-Secret"] = webhookSecret;
      }

      const response = await fetchImpl(webhookUrl, {
        method: "POST",
        headers,
        signal: controller.signal,
        body: JSON.stringify(webhookPayload),
      });

      webhookDelivery = response.ok ? "sent" : "failed";
    } catch {
      webhookDelivery = "failed";
    } finally {
      clearTimeout(timeout);
    }

    return {
      webhookDelivery,
      emailDelivery: "delegated_to_n8n",
      deliveryNote:
        webhookDelivery === "sent"
          ? "Forwarded to n8n webhook (email and owner alert handled by n8n workflow)."
          : "n8n webhook request failed or timed out; lead preserved locally in CRM.",
    };
  }

  if (resendKey && resendFrom) {
    const isSafeDemoAddress =
      lead.isDemoPreset || lead.contact.email.toLowerCase().endsWith(".example");

    if (isSafeDemoAddress) {
      return {
        webhookDelivery: "simulated",
        emailDelivery: "skipped_demo_preset",
        deliveryNote:
          "Skipped live Resend delivery because this submission uses a demo preset or reserved .example address.",
      };
    }

    const clientController = new AbortController();
    const clientTimeout = setTimeout(() => clientController.abort(), 5_000);
    let emailDelivery: DeliveryStatus = "failed";

    try {
      const clientRes = await fetchImpl("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${resendKey}`,
        },
        signal: clientController.signal,
        body: JSON.stringify({
          from: resendFrom,
          to: [lead.contact.email],
          subject: lead.drafts.clientReplySubject,
          text: lead.drafts.clientReplyBody,
        }),
      });

      emailDelivery = clientRes.ok ? "sent" : "failed";
    } catch {
      emailDelivery = "failed";
    } finally {
      clearTimeout(clientTimeout);
    }

    let ownerAlertFailed = false;
    if (emailDelivery === "sent" && ownerNotifyEmail) {
      const ownerController = new AbortController();
      const ownerTimeout = setTimeout(() => ownerController.abort(), 5_000);
      try {
        const ownerRes = await fetchImpl("https://api.resend.com/emails", {
          method: "POST",
          headers: {
            "content-type": "application/json",
            authorization: `Bearer ${resendKey}`,
          },
          signal: ownerController.signal,
          body: JSON.stringify({
            from: resendFrom,
            to: [ownerNotifyEmail],
            subject: `[${lead.classification.tier.toUpperCase()} Lead] ${lead.contact.company} (${lead.classification.score}/100)`,
            text: lead.drafts.ownerAlertText,
          }),
        });
        ownerAlertFailed = !ownerRes.ok;
      } catch {
        ownerAlertFailed = true;
      } finally {
        clearTimeout(ownerTimeout);
      }
    }

    return {
      webhookDelivery: "simulated",
      emailDelivery,
      deliveryNote:
        emailDelivery === "sent"
          ? ownerAlertFailed
            ? "Sent live client auto-reply via Resend API (optional owner notification failed; review owner alert in CRM)."
            : "Sent live client auto-reply via Resend API."
          : "Resend API request failed; email preview preserved in CRM.",
    };
  }

  return {
    webhookDelivery: "simulated",
    emailDelivery: "simulated",
    deliveryNote:
      "Simulation mode active. Previews generated locally; add .env keys to enable live email or n8n webhook delivery.",
  };
}
