"use client";

import { useEffect, useRef, useState } from "react";
import type {
  ApiErrorResponse,
  DemoPreset,
  LeadApiSuccessResponse,
  LeadInput,
  RuntimeCapabilities,
} from "@/lib/types";
import {
  BUDGET_RANGE_OPTIONS,
  DEMO_PRESETS,
  PROJECT_TYPE_OPTIONS,
  SQUARE_FOOTAGE_OPTIONS,
  TIMELINE_OPTIONS,
  validateLeadInput,
} from "@/lib/validation";

interface ConsultationFormProps {
  capabilities: RuntimeCapabilities;
  simulateError: boolean;
  externalPresetRequest: DemoPreset | null;
  onPresetConsumed: () => void;
  onSubmissionStart: () => void;
  onSubmissionSuccess: (response: LeadApiSuccessResponse) => void;
  onSubmissionError: (message: string) => void;
}

const EMPTY_FORM: LeadInput = {
  fullName: "",
  email: "",
  company: "",
  projectType: "office_fitout",
  budgetRange: "50k_150k",
  timeline: "quarter_1_3m",
  squareFootage: "1,500 - 5,000 sq ft",
  projectBrief: "",
  isDemoPreset: false,
  websiteUrl: "",
};

export function ConsultationForm({
  capabilities,
  simulateError,
  externalPresetRequest,
  onPresetConsumed,
  onSubmissionStart,
  onSubmissionSuccess,
  onSubmissionError,
}: ConsultationFormProps) {
  const [form, setForm] = useState<LeadInput>(EMPTY_FORM);
  const [activePresetLabel, setActivePresetLabel] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [lastCapturedSummary, setLastCapturedSummary] = useState<{
    company: string;
    tier: string;
    score: number;
  } | null>(null);

  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (!externalPresetRequest) return;
    applyPreset(externalPresetRequest);
    onPresetConsumed();
  }, [externalPresetRequest, onPresetConsumed]);

  function applyPreset(preset: DemoPreset) {
    setForm({
      ...preset.payload,
      websiteUrl: "",
    });
    setActivePresetLabel(preset.summaryLabel);
    setFieldErrors({});
    setSubmitError(null);
  }

  function updateField<K extends keyof LeadInput>(key: K, value: LeadInput[K]) {
    setForm((prev) => ({
      ...prev,
      [key]: value,
      isDemoPreset: key === "websiteUrl" ? prev.isDemoPreset : false,
    }));
    if (key !== "websiteUrl") {
      setActivePresetLabel(null);
    }
    setFieldErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  }

  function focusFirstInvalidField(errors: Record<string, string>) {
    const order = [
      "fullName",
      "email",
      "company",
      "projectType",
      "budgetRange",
      "timeline",
      "projectBrief",
    ];
    const firstKey = order.find((key) => Boolean(errors[key]));
    if (!firstKey || !formRef.current) return;
    const el = formRef.current.querySelector<HTMLElement>(
      `#field-${firstKey}`,
    );
    el?.focus();
  }

  async function executeSubmit() {
    setSubmitError(null);
    setLastCapturedSummary(null);

    const clientCheck = validateLeadInput(form);
    if (!clientCheck.ok) {
      if (clientCheck.code === "validation_error") {
        setFieldErrors(clientCheck.fieldErrors);
        focusFirstInvalidField(clientCheck.fieldErrors);
        return;
      }
      setSubmitError("Submission blocked by form hygiene check.");
      return;
    }

    setFieldErrors({});
    setIsSubmitting(true);
    onSubmissionStart();

    try {
      const response = await fetch("/api/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          simulateFailure: capabilities.demoToolsEnabled && simulateError,
        }),
      });

      const data = (await response.json()) as
        | LeadApiSuccessResponse
        | ApiErrorResponse;

      if (!response.ok) {
        const err = data as ApiErrorResponse;
        if (err.fieldErrors) {
          setFieldErrors(err.fieldErrors);
          focusFirstInvalidField(err.fieldErrors);
        }
        const message =
          err.message || "Could not process the consultation request.";
        setSubmitError(message);
        onSubmissionError(message);
        return;
      }

      const successData = data as LeadApiSuccessResponse;
      onSubmissionSuccess(successData);
      setLastCapturedSummary({
        company: successData.lead.contact.company,
        tier: successData.lead.classification.tier,
        score: successData.lead.classification.score,
      });
      setForm(EMPTY_FORM);
      setActivePresetLabel(null);
    } catch {
      const message =
        "Network error while contacting /api/leads. Check your connection and retry.";
      setSubmitError(message);
      onSubmissionError(message);
    } finally {
      setIsSubmitting(false);
    }
  }

  function handleFormSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void executeSubmit();
  }

  return (
    <section
      id="consultation"
      aria-labelledby="hero-heading"
      className="py-10 sm:py-14 lg:py-20"
    >
      <div className="mx-auto grid max-w-6xl grid-cols-1 items-start gap-8 px-4 sm:px-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-12 lg:px-8">
        <div className="min-w-0 lg:pt-4">
          <h1
            id="hero-heading"
            className="hero-headline font-medium"
            style={{ color: "var(--text-primary)" }}
          >
            Qualify every commercial inquiry before it sits in an inbox.
          </h1>

          <p
            className="mt-5 text-base leading-relaxed sm:text-lg"
            style={{ color: "var(--text-secondary)" }}
          >
            Alder &amp; Loom plans commercial office fit-outs, retail remodels,
            and workspace acoustics. Submit the consultation form to see how a
            lead moves through server validation, 0 to 100 priority scoring,
            automated email drafting, live CRM logging, and an importable n8n
            workflow.
          </p>

          <dl
            className="mt-8 space-y-3 border-t pt-6 text-sm"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            <div className="flex flex-col gap-0.5 sm:flex-row sm:gap-3">
              <dt
                className="font-semibold sm:w-36 sm:shrink-0"
                style={{ color: "var(--text-primary)" }}
              >
                What runs live
              </dt>
              <dd style={{ color: "var(--text-secondary)" }}>
                Real <code className="font-data text-xs">POST /api/leads</code>{" "}
                validation, transparent 4-factor scoring, client reply + owner
                alert generation, CSV export, and downloadable n8n JSON.
              </dd>
            </div>
            <div className="flex flex-col gap-0.5 sm:flex-row sm:gap-3">
              <dt
                className="font-semibold sm:w-36 sm:shrink-0"
                style={{ color: "var(--text-primary)" }}
              >
                Demo disclosure
              </dt>
              <dd style={{ color: "var(--text-secondary)" }}>
                Self-initiated live case study using a fictional interior studio.
                No API keys are required to test; connect Gemini, OpenAI,
                Resend, or n8n via <code className="font-data text-xs">.env</code>{" "}
                for production delivery.
              </dd>
            </div>
          </dl>

          <div className="mt-7 flex flex-wrap items-center gap-3">
            <a href="#live-crm" className="btn-secondary no-underline">
              Inspect Live CRM
            </a>
            <a href="#n8n-blueprint" className="btn-secondary no-underline">
              View n8n Workflow Blueprint
            </a>
          </div>
        </div>

        <div
          className="min-w-0 rounded-[6px] border p-5 sm:p-7"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-subtle)",
            boxShadow: "var(--hero-card-shadow)",
          }}
        >
          <div
            className="border-b pb-4"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            <h2
              className="text-2xl font-medium"
              style={{ color: "var(--text-primary)" }}
            >
              Commercial Project Consultation
            </h2>
            <p
              className="mt-1 text-sm"
              style={{ color: "var(--text-secondary)" }}
            >
              Fill in your own project details or load one of the three test
              scenarios below to observe Hot, Warm, and Cold routing.
            </p>

            {capabilities.demoToolsEnabled ? (
              <div className="mt-4">
                <p
                  className="mb-2 text-xs font-semibold"
                  style={{ color: "var(--text-secondary)" }}
                >
                  Quick test presets (uses reserved .example addresses):
                </p>
                <div className="flex flex-wrap gap-2">
                  {DEMO_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => applyPreset(preset)}
                      disabled={isSubmitting}
                      className="btn-secondary px-3 text-xs sm:text-sm"
                    >
                      {preset.buttonLabel}
                    </button>
                  ))}
                </div>
                {activePresetLabel ? (
                  <p
                    className="mt-2 text-xs font-medium"
                    style={{ color: "var(--accent)" }}
                  >
                    Preset loaded: {activePresetLabel}. Submit to run the server
                    pipeline.
                  </p>
                ) : null}
              </div>
            ) : null}
          </div>

          <form
            ref={formRef}
            onSubmit={handleFormSubmit}
            noValidate
            className="mt-5 space-y-4"
          >
            {/* Hidden honeypot input for basic automated bot defense */}
            <div className="sr-only" aria-hidden="true">
              <label htmlFor="field-websiteUrl">Leave this field empty</label>
              <input
                id="field-websiteUrl"
                name="websiteUrl"
                type="text"
                tabIndex={-1}
                autoComplete="off"
                value={form.websiteUrl ?? ""}
                onChange={(e) => updateField("websiteUrl", e.target.value)}
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="field-fullName"
                  className="mb-1.5 block text-sm font-medium"
                  style={{ color: "var(--text-primary)" }}
                >
                  Full name <span aria-hidden="true">*</span>
                </label>
                <input
                  id="field-fullName"
                  name="fullName"
                  type="text"
                  autoComplete="name"
                  required
                  placeholder="Your full name"
                  value={form.fullName}
                  onChange={(e) => updateField("fullName", e.target.value)}
                  aria-invalid={Boolean(fieldErrors.fullName)}
                  aria-describedby={
                    fieldErrors.fullName ? "error-fullName" : undefined
                  }
                  className="field-control"
                />
                {fieldErrors.fullName ? (
                  <p
                    id="error-fullName"
                    role="alert"
                    className="mt-1 text-xs font-medium"
                    style={{ color: "var(--error-fg)" }}
                  >
                    {fieldErrors.fullName}
                  </p>
                ) : null}
              </div>

              <div>
                <label
                  htmlFor="field-email"
                  className="mb-1.5 block text-sm font-medium"
                  style={{ color: "var(--text-primary)" }}
                >
                  Email address <span aria-hidden="true">*</span>
                </label>
                <input
                  id="field-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  required
                  placeholder="you@company.com"
                  value={form.email}
                  onChange={(e) => updateField("email", e.target.value)}
                  aria-invalid={Boolean(fieldErrors.email)}
                  aria-describedby={
                    fieldErrors.email ? "error-email" : undefined
                  }
                  className="field-control"
                />
                {fieldErrors.email ? (
                  <p
                    id="error-email"
                    role="alert"
                    className="mt-1 text-xs font-medium"
                    style={{ color: "var(--error-fg)" }}
                  >
                    {fieldErrors.email}
                  </p>
                ) : null}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="field-company"
                  className="mb-1.5 block text-sm font-medium"
                  style={{ color: "var(--text-primary)" }}
                >
                  Company or property <span aria-hidden="true">*</span>
                </label>
                <input
                  id="field-company"
                  name="company"
                  type="text"
                  autoComplete="organization"
                  required
                  placeholder="Company or building name"
                  value={form.company}
                  onChange={(e) => updateField("company", e.target.value)}
                  aria-invalid={Boolean(fieldErrors.company)}
                  aria-describedby={
                    fieldErrors.company ? "error-company" : undefined
                  }
                  className="field-control"
                />
                {fieldErrors.company ? (
                  <p
                    id="error-company"
                    role="alert"
                    className="mt-1 text-xs font-medium"
                    style={{ color: "var(--error-fg)" }}
                  >
                    {fieldErrors.company}
                  </p>
                ) : null}
              </div>

              <div>
                <label
                  htmlFor="field-projectType"
                  className="mb-1.5 block text-sm font-medium"
                  style={{ color: "var(--text-primary)" }}
                >
                  Project type <span aria-hidden="true">*</span>
                </label>
                <select
                  id="field-projectType"
                  name="projectType"
                  value={form.projectType}
                  onChange={(e) =>
                    updateField(
                      "projectType",
                      e.target.value as LeadInput["projectType"],
                    )
                  }
                  aria-invalid={Boolean(fieldErrors.projectType)}
                  aria-describedby={
                    fieldErrors.projectType ? "error-projectType" : undefined
                  }
                  className="field-control"
                >
                  {PROJECT_TYPE_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
                {fieldErrors.projectType ? (
                  <p
                    id="error-projectType"
                    role="alert"
                    className="mt-1 text-xs font-medium"
                    style={{ color: "var(--error-fg)" }}
                  >
                    {fieldErrors.projectType}
                  </p>
                ) : null}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label
                  htmlFor="field-budgetRange"
                  className="mb-1.5 block text-sm font-medium"
                  style={{ color: "var(--text-primary)" }}
                >
                  Budget range <span aria-hidden="true">*</span>
                </label>
                <select
                  id="field-budgetRange"
                  name="budgetRange"
                  value={form.budgetRange}
                  onChange={(e) =>
                    updateField(
                      "budgetRange",
                      e.target.value as LeadInput["budgetRange"],
                    )
                  }
                  aria-invalid={Boolean(fieldErrors.budgetRange)}
                  aria-describedby={
                    fieldErrors.budgetRange ? "error-budgetRange" : undefined
                  }
                  className="field-control"
                >
                  {BUDGET_RANGE_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
                {fieldErrors.budgetRange ? (
                  <p
                    id="error-budgetRange"
                    role="alert"
                    className="mt-1 text-xs font-medium"
                    style={{ color: "var(--error-fg)" }}
                  >
                    {fieldErrors.budgetRange}
                  </p>
                ) : null}
              </div>

              <div>
                <label
                  htmlFor="field-timeline"
                  className="mb-1.5 block text-sm font-medium"
                  style={{ color: "var(--text-primary)" }}
                >
                  Target timeline <span aria-hidden="true">*</span>
                </label>
                <select
                  id="field-timeline"
                  name="timeline"
                  value={form.timeline}
                  onChange={(e) =>
                    updateField(
                      "timeline",
                      e.target.value as LeadInput["timeline"],
                    )
                  }
                  aria-invalid={Boolean(fieldErrors.timeline)}
                  aria-describedby={
                    fieldErrors.timeline ? "error-timeline" : undefined
                  }
                  className="field-control"
                >
                  {TIMELINE_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
                {fieldErrors.timeline ? (
                  <p
                    id="error-timeline"
                    role="alert"
                    className="mt-1 text-xs font-medium"
                    style={{ color: "var(--error-fg)" }}
                  >
                    {fieldErrors.timeline}
                  </p>
                ) : null}
              </div>

              <div>
                <label
                  htmlFor="field-squareFootage"
                  className="mb-1.5 block text-sm font-medium"
                  style={{ color: "var(--text-primary)" }}
                >
                  Estimated size
                </label>
                <select
                  id="field-squareFootage"
                  name="squareFootage"
                  value={form.squareFootage}
                  onChange={(e) => updateField("squareFootage", e.target.value)}
                  className="field-control"
                >
                  {SQUARE_FOOTAGE_OPTIONS.map((size) => (
                    <option key={size} value={size}>
                      {size}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <div className="mb-1.5 flex items-baseline justify-between gap-2">
                <label
                  htmlFor="field-projectBrief"
                  className="block text-sm font-medium"
                  style={{ color: "var(--text-primary)" }}
                >
                  Space &amp; project brief <span aria-hidden="true">*</span>
                </label>
                <span
                  className="font-data text-xs"
                  style={{ color: "var(--text-secondary)" }}
                >
                  {form.projectBrief.length}/1500
                </span>
              </div>
              <textarea
                id="field-projectBrief"
                name="projectBrief"
                rows={4}
                required
                placeholder="Share your space type, city, target move-in window, and goals..."
                value={form.projectBrief}
                onChange={(e) => updateField("projectBrief", e.target.value)}
                aria-invalid={Boolean(fieldErrors.projectBrief)}
                aria-describedby={
                  fieldErrors.projectBrief ? "error-projectBrief" : "hint-brief"
                }
                className="field-control resize-y"
              />
              {fieldErrors.projectBrief ? (
                <p
                  id="error-projectBrief"
                  role="alert"
                  className="mt-1 text-xs font-medium"
                  style={{ color: "var(--error-fg)" }}
                >
                  {fieldErrors.projectBrief}
                </p>
              ) : (
                <p
                  id="hint-brief"
                  className="mt-1 text-xs"
                  style={{ color: "var(--text-secondary)" }}
                >
                  Briefs of 60+ characters with clear location and scope details
                  receive full brief-clarity credit in the scoring rubric.
                </p>
              )}
            </div>

            {submitError ? (
              <div
                role="alert"
                className="flex flex-col gap-3 rounded-[4px] border p-3.5 sm:flex-row sm:items-center sm:justify-between"
                style={{
                  backgroundColor: "var(--error-bg)",
                  borderColor: "var(--error-border)",
                  color: "var(--error-fg)",
                }}
              >
                <p className="text-sm font-medium">{submitError}</p>
                <button
                  type="button"
                  onClick={() => void executeSubmit()}
                  disabled={isSubmitting}
                  className="btn-secondary shrink-0 px-3 text-xs"
                >
                  Retry Submission
                </button>
              </div>
            ) : null}

            {lastCapturedSummary ? (
              <div
                aria-live="polite"
                className="flex flex-col gap-2 rounded-[4px] border p-3.5 sm:flex-row sm:items-center sm:justify-between"
                style={{
                  backgroundColor: "var(--success-bg)",
                  borderColor: "var(--success-border)",
                  color: "var(--success-fg)",
                }}
              >
                <p className="text-sm font-medium">
                  Captured {lastCapturedSummary.company} as{" "}
                  <strong>{lastCapturedSummary.tier.toUpperCase()}</strong> (
                  <span className="font-data">
                    {lastCapturedSummary.score}/100
                  </span>
                  ). Follow-up email and owner alert ready below.
                </p>
                <a
                  href="#live-crm"
                  className="inline-flex min-h-[44px] shrink-0 items-center text-sm font-semibold underline"
                  style={{ color: "var(--success-fg)" }}
                >
                  Open in Live CRM
                </a>
              </div>
            ) : null}

            <div className="flex flex-col gap-3 pt-1 sm:flex-row sm:items-center sm:justify-between">
              <button
                type="submit"
                disabled={isSubmitting}
                className="btn-primary w-full sm:w-auto"
              >
                {isSubmitting
                  ? "Processing lead..."
                  : "Request Project Estimate"}
              </button>

              <p
                aria-live="polite"
                className="text-xs"
                style={{ color: "var(--text-secondary)" }}
              >
                {isSubmitting
                  ? "Validating fields, calculating score, and preparing follow-up drafts..."
                  : simulateError && capabilities.demoToolsEnabled
                    ? "Error test mode is armed: next submit will return HTTP 503."
                    : "Stored only in your browser session unless an n8n webhook is configured."}
              </p>
            </div>
          </form>
        </div>
      </div>
    </section>
  );
}
