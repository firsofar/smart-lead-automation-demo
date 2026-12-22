"use client";

const N8N_CREDENTIALS = [
  {
    name: "Header Auth",
    slug: "httpHeaderAuth",
    usedBy: "Lead Intake Webhook (X-Webhook-Secret)",
  },
  {
    name: "OpenAI API",
    slug: "openAiApi",
    usedBy: "AI Enrich & Summarize",
  },
  {
    name: "Google Sheets OAuth2",
    slug: "googleSheetsOAuth2Api",
    usedBy: "Append Lead to Google Sheets",
  },
  {
    name: "Gmail OAuth2",
    slug: "gmailOAuth2",
    usedBy: "Send Client Follow-Up Email",
  },
  {
    name: "Slack API",
    slug: "slackApi",
    usedBy: "Notify Business Owner + Alert Ops on Failure",
  },
];

const ASYNC_CHAIN = [
  {
    step: "A1",
    name: "AI Enrich & Summarize",
    detail: "Refines client summary and follow-up copy (retry 3x, 5s wait).",
  },
  {
    step: "A2",
    name: "Append Lead to Google Sheets",
    detail: "Logs contact, budget, score, tier, and ISO timestamp.",
  },
  {
    step: "A3",
    name: "Send Client Follow-Up Email",
    detail:
      "Guarded by Is Real Contact Email? so .example presets never bounce; sends plain-text Gmail with attribution off.",
  },
  {
    step: "A4",
    name: "Notify Business Owner",
    detail:
      "Posts priority tier, score, SLA, and executive summary into #new-leads on Slack.",
  },
];

export function N8nBlueprintSection() {
  return (
    <section
      id="n8n-blueprint"
      aria-labelledby="n8n-heading"
      className="border-t py-12 sm:py-16 lg:py-20"
      style={{
        backgroundColor: "var(--bg-muted)",
        borderColor: "var(--border-subtle)",
      }}
    >
        <div className="mx-auto grid max-w-6xl grid-cols-1 gap-8 px-4 sm:px-6 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:gap-10 lg:px-8">
          <div className="min-w-0">
            <h2
              id="n8n-heading"
              className="section-heading font-medium"
              style={{ color: "var(--text-primary)" }}
            >
              Production n8n Workflow Blueprint
            </h2>
            <p
              className="mt-2 text-sm leading-relaxed"
              style={{ color: "var(--text-secondary)" }}
            >
              Import the bundled JSON directly into n8n Cloud or self-hosted n8n.
              It follows a fast-ack webhook architecture so the web form receives
              HTTP 202 in under 100 ms while slow downstream services run with
              retries and Slack error alerting.
            </p>

            {/* Architectural Node-Flow Schematic */}
            <div
              className="mt-6 rounded-[6px] border p-5"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <p
                className="font-data text-xs font-semibold"
                style={{ color: "var(--text-secondary)" }}
              >
                SYNCHRONOUS GATEWAY (HEADER AUTH + SCHEMA CHECK)
              </p>

              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div
                  className="rounded-[4px] border p-3"
                  style={{
                    backgroundColor: "var(--bg-page)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  <p className="font-data text-xs font-semibold" style={{ color: "var(--accent)" }}>
                    TRIGGER
                  </p>
                  <p className="mt-1 text-sm font-semibold" style={{ color: "var(--text-primary)" }}>
                    Lead Intake Webhook
                  </p>
                  <p className="mt-0.5 text-xs" style={{ color: "var(--text-secondary)" }}>
                    POST /smart-lead-intake
                  </p>
                </div>

                <div
                  className="rounded-[4px] border p-3"
                  style={{
                    backgroundColor: "var(--bg-page)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  <p className="font-data text-xs font-semibold" style={{ color: "var(--accent)" }}>
                    VALIDATE
                  </p>
                  <p className="mt-1 text-sm font-semibold" style={{ color: "var(--text-primary)" }}>
                    Validate Lead Payload
                  </p>
                  <p className="mt-0.5 text-xs" style={{ color: "var(--text-secondary)" }}>
                    Set IIFE + Is Payload Valid?
                  </p>
                </div>

                <div className="flex flex-col gap-2">
                  <div
                    className="rounded-[4px] border px-3 py-2 text-xs font-medium"
                    style={{
                      backgroundColor: "var(--success-bg)",
                      borderColor: "var(--success-border)",
                      color: "var(--success-fg)",
                    }}
                  >
                    Valid -&gt; Respond 202 Accepted
                  </div>
                  <div
                    className="rounded-[4px] border px-3 py-2 text-xs font-medium"
                    style={{
                      backgroundColor: "var(--error-bg)",
                      borderColor: "var(--error-border)",
                      color: "var(--error-fg)",
                    }}
                  >
                    Invalid -&gt; Respond 400 JSON
                  </div>
                </div>
              </div>

              <div
                className="mt-5 border-t pt-5"
                style={{ borderColor: "var(--border-subtle)" }}
              >
                <p
                  className="font-data text-xs font-semibold"
                  style={{ color: "var(--text-secondary)" }}
                >
                  ASYNC DOWNSTREAM CHAIN (RETRY 3X + ERROR OUTPUT WIRED)
                </p>

                <ol className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {ASYNC_CHAIN.map((node) => (
                    <li
                      key={node.step}
                      className="rounded-[4px] border p-3"
                      style={{
                        backgroundColor: "var(--bg-page)",
                        borderColor: "var(--border-subtle)",
                      }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className="font-data text-xs font-semibold"
                          style={{ color: "var(--accent)" }}
                        >
                          {node.step}
                        </span>
                        <span
                          className="font-data text-[11px]"
                          style={{ color: "var(--text-secondary)" }}
                        >
                          onError -&gt; Ops Alert
                        </span>
                      </div>
                      <p
                        className="mt-1 text-sm font-semibold"
                        style={{ color: "var(--text-primary)" }}
                      >
                        {node.name}
                      </p>
                      <p
                        className="mt-0.5 text-xs"
                        style={{ color: "var(--text-secondary)" }}
                      >
                        {node.detail}
                      </p>
                    </li>
                  ))}
                </ol>

                <div
                  className="mt-3 rounded-[4px] border px-3.5 py-2.5 text-xs"
                  style={{
                    backgroundColor: "var(--error-bg)",
                    borderColor: "var(--error-border)",
                    color: "var(--error-fg)",
                  }}
                >
                  <strong>Unified Error Branch:</strong> Every fallible node
                  routes permanent failures (output 1) to{" "}
                  <code className="font-data">Alert Ops on Failure</code> in
                  Slack with execution ID and error text.
                </div>
              </div>
            </div>
          </div>

          {/* Download & Credential Mapping Column */}
          <div
            className="flex min-w-0 flex-col justify-between rounded-[6px] border p-5 sm:p-6"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <div>
              <h3
                className="text-xl font-medium"
                style={{ color: "var(--text-primary)" }}
              >
                Import &amp; Credential Checklist
              </h3>
              <p
                className="mt-1.5 text-sm leading-relaxed"
                style={{ color: "var(--text-secondary)" }}
              >
                Zero secrets are stored inside the exported JSON. Create these
                native n8n credentials after import, then set{" "}
                <code className="font-data text-xs">N8N_WEBHOOK_URL</code> and{" "}
                <code className="font-data text-xs">N8N_WEBHOOK_SECRET</code> in{" "}
                <code className="font-data text-xs">.env</code>.
              </p>

              <ul
                className="mt-4 divide-y border-y text-sm"
                style={{ borderColor: "var(--border-subtle)" }}
              >
                {N8N_CREDENTIALS.map((cred) => (
                  <li
                    key={cred.slug}
                    className="py-2.5"
                    style={{ borderColor: "var(--border-subtle)" }}
                  >
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <span
                        className="font-semibold"
                        style={{ color: "var(--text-primary)" }}
                      >
                        {cred.name}
                      </span>
                      <code
                        className="font-data text-xs"
                        style={{ color: "var(--accent)" }}
                      >
                        {cred.slug}
                      </code>
                    </div>
                    <p
                      className="mt-0.5 text-xs"
                      style={{ color: "var(--text-secondary)" }}
                    >
                      {cred.usedBy}
                    </p>
                  </li>
                ))}
              </ul>
            </div>

            <div className="mt-6 flex flex-col gap-2.5">
              <a
                href="/api/n8n-export"
                download="smart-lead-workflow.json"
                className="btn-primary w-full no-underline"
              >
                Download smart-lead-workflow.json
              </a>
              <p
                className="text-xs"
                style={{ color: "var(--text-secondary)" }}
              >
                Includes embedded sticky notes for credential binding, Google
                Sheet column mapping, and Error Workflow configuration.
              </p>
            </div>
          </div>
        </div>
      </section>
  );
}

export function SiteFooter() {
  return (
    <footer
      className="border-t py-8"
      style={{
        backgroundColor: "var(--bg-page)",
        borderColor: "var(--border-subtle)",
      }}
    >
      <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 sm:px-6 md:flex-row md:items-center md:justify-between lg:px-8">
        <div className="text-sm" style={{ color: "var(--text-secondary)" }}>
          <strong style={{ color: "var(--text-primary)" }}>
            Alder &amp; Loom (Live Interactive Demo)
          </strong>{" "}
          is a self-initiated portfolio case study demonstrating full-stack lead
          capture, transparent scoring, auto-CRM, and n8n automation.
        </div>

        <div className="flex flex-wrap items-center gap-4 text-sm font-medium">
          <a
            href="#consultation"
            className="inline-flex min-h-[44px] items-center rounded-[4px] px-2 underline transition-colors hover:bg-[var(--bg-muted)]"
            style={{ color: "var(--text-primary)" }}
          >
            Consultation Form
          </a>
          <a
            href="#live-crm"
            className="inline-flex min-h-[44px] items-center rounded-[4px] px-2 underline transition-colors hover:bg-[var(--bg-muted)]"
            style={{ color: "var(--text-primary)" }}
          >
            Live CRM
          </a>
          <a
            href="/api/n8n-export"
            download="smart-lead-workflow.json"
            className="inline-flex min-h-[44px] items-center rounded-[4px] px-2 underline transition-colors hover:bg-[var(--bg-muted)]"
            style={{ color: "var(--accent)" }}
          >
            n8n JSON
          </a>
        </div>
      </div>
    </footer>
  );
}
