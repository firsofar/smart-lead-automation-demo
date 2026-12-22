"use client";

import type { PipelineStepTrace } from "@/lib/types";

interface PipelineStripProps {
  trace: PipelineStepTrace[] | null;
  isProcessing: boolean;
  lastError: string | null;
}

const DEFAULT_STAGES: Array<{
  step: "01" | "02" | "03" | "04";
  title: string;
  idleDetail: string;
  idleMode: string;
}> = [
  {
    step: "01",
    title: "Validate & Capture",
    idleDetail:
      "Server checks required fields, email format, rate limits, and honeypot hygiene.",
    idleMode: "Ready",
  },
  {
    step: "02",
    title: "Score & Classify",
    idleDetail:
      "Transparent 4-factor rubric assigns 0 to 100 points and Hot, Warm, or Cold tier.",
    idleMode: "Ready",
  },
  {
    step: "03",
    title: "Draft Follow-Up & Alert",
    idleDetail:
      "Writes tailored client auto-reply and owner priority digest (template or live LLM).",
    idleMode: "Ready",
  },
  {
    step: "04",
    title: "Sync CRM & Webhook",
    idleDetail:
      "Updates session CRM workbench and posts canonical JSON to optional n8n webhook.",
    idleMode: "Ready",
  },
];

export function PipelineStrip({
  trace,
  isProcessing,
  lastError,
}: PipelineStripProps) {
  return (
    <section
      id="pipeline"
      aria-labelledby="pipeline-heading"
      className="border-y py-10 sm:py-14"
      style={{
        backgroundColor: "var(--bg-muted)",
        borderColor: "var(--border-subtle)",
      }}
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="mb-6 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2
              id="pipeline-heading"
              className="section-heading font-medium"
              style={{ color: "var(--text-primary)" }}
            >
              Live Automation Pipeline Trace
            </h2>
            <p className="mt-1 text-sm" style={{ color: "var(--text-secondary)" }}>
              Submit the consultation form above to watch each server stage record its real execution time and active adapter.
            </p>
          </div>

          <div
            aria-live="polite"
            className="font-data text-xs font-medium"
            style={{
              color: lastError
                ? "var(--error-fg)"
                : isProcessing
                  ? "var(--accent)"
                  : "var(--text-secondary)",
            }}
          >
            {isProcessing
              ? "Running POST /api/leads..."
              : lastError
                ? "Last run halted with error"
                : trace
                  ? `Last run completed (${trace.reduce((acc, s) => acc + s.durationMs, 0)} ms total)`
                  : "Waiting for first submission"}
          </div>
        </div>

        <ol className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {DEFAULT_STAGES.map((stage) => {
            const executed = trace?.find((item) => item.step === stage.step);
            const failed = executed?.status === "failed";
            const done = executed?.status === "completed";

            return (
              <li
                key={stage.step}
                className="flex min-w-0 flex-col justify-between rounded-[6px] border p-4"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: failed
                    ? "var(--error-border)"
                    : done
                      ? "var(--accent)"
                      : "var(--border-subtle)",
                }}
              >
                <div>
                  <div className="mb-3 flex items-center justify-between gap-2">
                    <span
                      className="font-data text-xs font-semibold"
                      style={{
                        color: done ? "var(--accent)" : "var(--text-secondary)",
                      }}
                    >
                      STEP {stage.step}
                    </span>

                    <span
                      className="font-data rounded-[2px] border px-2 py-0.5 text-xs"
                      style={{
                        backgroundColor: failed
                          ? "var(--error-bg)"
                          : done
                            ? "var(--success-bg)"
                            : "var(--bg-muted)",
                        color: failed
                          ? "var(--error-fg)"
                          : done
                            ? "var(--success-fg)"
                            : "var(--text-secondary)",
                        borderColor: failed
                          ? "var(--error-border)"
                          : done
                            ? "var(--success-border)"
                            : "var(--border-subtle)",
                      }}
                    >
                      {isProcessing
                        ? "Working"
                        : executed
                          ? `${executed.durationMs} ms`
                          : "Idle"}
                    </span>
                  </div>

                  <h3
                    className="text-lg font-medium"
                    style={{ color: "var(--text-primary)" }}
                  >
                    {stage.title}
                  </h3>
                  <p
                    className="mt-1.5 text-sm leading-relaxed"
                    style={{ color: "var(--text-secondary)" }}
                  >
                    {executed ? executed.detail : stage.idleDetail}
                  </p>
                </div>

                <div
                  className="mt-4 border-t pt-2.5 text-xs font-medium"
                  style={{
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-secondary)",
                  }}
                >
                  Mode: {executed ? executed.modeLabel : stage.idleMode}
                </div>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}
