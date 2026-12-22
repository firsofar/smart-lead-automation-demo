"use client";

import { useMemo, useRef, useState } from "react";
import { serializeLeadsToCsv } from "@/lib/csv";
import { buildWebhookPayload } from "@/lib/scoring";
import type {
  CrmStatus,
  DeliveryStatus,
  DemoPreset,
  LeadRecord,
  LeadTier,
  RuntimeCapabilities,
} from "@/lib/types";
import {
  DEMO_PRESETS,
  getBudgetRangeLabel,
  getProjectTypeLabel,
  getTimelineLabel,
} from "@/lib/validation";

interface LiveCrmWorkbenchProps {
  leads: LeadRecord[];
  selectedLeadId: string | null;
  capabilities: RuntimeCapabilities;
  simulateError: boolean;
  onToggleSimulateError: (value: boolean) => void;
  onSelectLead: (id: string) => void;
  onUpdateStatus: (id: string, status: CrmStatus) => void;
  onClearSession: () => void;
  onRequestPreset: (preset: DemoPreset) => void;
}

type TierFilter = "All" | LeadTier;
type InspectorTab = "client-reply" | "owner-alert" | "webhook-json";

const CRM_STATUS_OPTIONS: { value: CrmStatus; label: string }[] = [
  { value: "new", label: "New" },
  { value: "contacted", label: "Contacted" },
  { value: "proposal_sent", label: "Proposal Sent" },
  { value: "archived", label: "Archived" },
];

const INSPECTOR_TABS: { id: InspectorTab; label: string }[] = [
  { id: "client-reply", label: "Client Auto-Reply" },
  { id: "owner-alert", label: "Owner Alert" },
  { id: "webhook-json", label: "Webhook Payload" },
];

function getTierStyles(tier: LeadTier) {
  if (tier === "Hot") {
    return {
      color: "var(--hot-fg)",
      backgroundColor: "var(--hot-bg)",
      borderColor: "var(--hot-border)",
    };
  }
  if (tier === "Warm") {
    return {
      color: "var(--warm-fg)",
      backgroundColor: "var(--warm-bg)",
      borderColor: "var(--warm-border)",
    };
  }
  return {
    color: "var(--cold-fg)",
    backgroundColor: "var(--cold-bg)",
    borderColor: "var(--cold-border)",
  };
}

function formatDeliveryStatus(status: DeliveryStatus): string {
  switch (status) {
    case "sent":
      return "Sent live";
    case "failed":
      return "Delivery failed";
    case "skipped_demo_preset":
      return "Skipped (demo preset)";
    case "delegated_to_n8n":
      return "Delegated to n8n";
    default:
      return "Simulated preview";
  }
}

function formatShortTimestamp(iso: string): string {
  try {
    return new Intl.DateTimeFormat("en-US", {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function LiveCrmWorkbench({
  leads,
  selectedLeadId,
  capabilities,
  simulateError,
  onToggleSimulateError,
  onSelectLead,
  onUpdateStatus,
  onClearSession,
  onRequestPreset,
}: LiveCrmWorkbenchProps) {
  const [tierFilter, setTierFilter] = useState<TierFilter>("All");
  const [searchQuery, setSearchQuery] = useState("");
  const [activeTab, setActiveTab] = useState<InspectorTab>("client-reply");
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const tierCounts = useMemo(() => {
    const counts = { All: leads.length, Hot: 0, Warm: 0, Cold: 0 };
    for (const lead of leads) {
      counts[lead.classification.tier] += 1;
    }
    return counts;
  }, [leads]);

  const filteredLeads = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return leads.filter((lead) => {
      if (tierFilter !== "All" && lead.classification.tier !== tierFilter) {
        return false;
      }
      if (!q) return true;
      return (
        lead.contact.company.toLowerCase().includes(q) ||
        lead.contact.fullName.toLowerCase().includes(q) ||
        lead.contact.email.toLowerCase().includes(q) ||
        lead.project.projectBrief.toLowerCase().includes(q)
      );
    });
  }, [leads, tierFilter, searchQuery]);

  const activeLead = useMemo(() => {
    if (filteredLeads.length === 0) return null;
    return (
      filteredLeads.find((l) => l.id === selectedLeadId) ?? filteredLeads[0]
    );
  }, [filteredLeads, selectedLeadId]);

  const formattedWebhookJson = useMemo(() => {
    if (!activeLead) return "";
    return JSON.stringify(buildWebhookPayload(activeLead), null, 2);
  }, [activeLead]);

  function handleExportCsv() {
    if (leads.length === 0) return;
    const csv = serializeLeadsToCsv(leads);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `alder-loom-leads-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  async function handleCopy(key: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => {
        setCopiedKey((current) => (current === key ? null : current));
      }, 2000);
    } catch {
      setCopiedKey(null);
    }
  }

  function handleTabKeyDown(
    event: React.KeyboardEvent<HTMLButtonElement>,
    index: number,
  ) {
    let nextIndex = index;
    if (event.key === "ArrowRight") {
      nextIndex = (index + 1) % INSPECTOR_TABS.length;
    } else if (event.key === "ArrowLeft") {
      nextIndex = (index - 1 + INSPECTOR_TABS.length) % INSPECTOR_TABS.length;
    } else if (event.key === "Home") {
      nextIndex = 0;
    } else if (event.key === "End") {
      nextIndex = INSPECTOR_TABS.length - 1;
    } else {
      return;
    }

    event.preventDefault();
    setActiveTab(INSPECTOR_TABS[nextIndex].id);
    tabRefs.current[nextIndex]?.focus();
  }

  function handleLoadHotPreset() {
    const hotPreset = DEMO_PRESETS[0];
    if (!hotPreset) return;
    onRequestPreset(hotPreset);
    const target = document.getElementById("consultation");
    target?.scrollIntoView({ behavior: "smooth" });
  }

  return (
    <section
      id="live-crm"
      aria-labelledby="crm-heading"
      className="py-12 sm:py-16 lg:py-20"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-4 border-b pb-6 lg:flex-row lg:items-end lg:justify-between" style={{ borderColor: "var(--border-subtle)" }}>
          <div className="max-w-2xl">
            <h2
              id="crm-heading"
              className="section-heading font-medium"
              style={{ color: "var(--text-primary)" }}
            >
              Live Auto-CRM &amp; Message Inspector
            </h2>
            <p
              className="mt-1.5 text-sm leading-relaxed"
              style={{ color: "var(--text-secondary)" }}
            >
              Review which inquiries need an immediate call, inspect the exact
              rubric score math, preview the client reply and owner digest, and
              export captured leads to CSV.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={leads.length === 0}
              className="btn-secondary"
            >
              Export CRM as CSV
            </button>
            <button
              type="button"
              onClick={onClearSession}
              disabled={leads.length === 0}
              className="btn-secondary"
            >
              Clear Session
            </button>
          </div>
        </div>

        {/* Filter & Testing Controls Toolbar */}
        <div className="mt-5 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div
            role="group"
            aria-label="Filter leads by priority tier"
            className="flex flex-wrap gap-2"
          >
            {(["All", "Hot", "Warm", "Cold"] as TierFilter[]).map((tier) => {
              const isSelected = tierFilter === tier;
              return (
                <button
                  key={tier}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => setTierFilter(tier)}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-[4px] border px-3.5 text-sm font-medium transition-colors"
                  style={{
                    backgroundColor: isSelected
                      ? "var(--text-primary)"
                      : "var(--bg-surface)",
                    color: isSelected
                      ? "var(--bg-page)"
                      : "var(--text-primary)",
                    borderColor: isSelected
                      ? "var(--text-primary)"
                      : "var(--border-control)",
                  }}
                >
                  <span>{tier}</span>
                  <span className="font-data text-xs opacity-90">
                    ({tierCounts[tier]})
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="min-w-0 sm:w-64">
              <label htmlFor="crm-search" className="sr-only">
                Search captured leads
              </label>
              <input
                id="crm-search"
                type="search"
                placeholder="Search company, name, or brief..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="field-control"
              />
            </div>

            {capabilities.demoToolsEnabled ? (
              <label
                className="inline-flex min-h-[44px] items-center gap-2.5 rounded-[4px] border px-3 text-xs font-medium sm:text-sm"
                style={{
                  backgroundColor: simulateError
                    ? "var(--error-bg)"
                    : "var(--bg-surface)",
                  borderColor: simulateError
                    ? "var(--error-border)"
                    : "var(--border-control)",
                  color: simulateError
                    ? "var(--error-fg)"
                    : "var(--text-primary)",
                }}
              >
                <input
                  type="checkbox"
                  checked={simulateError}
                  onChange={(e) => onToggleSimulateError(e.target.checked)}
                  className="h-4 w-4 accent-[var(--accent)]"
                />
                <span>Simulate API error</span>
              </label>
            ) : null}
          </div>
        </div>

        {/* Initial Empty State (honest: no fake pre-populated customers) */}
        {leads.length === 0 ? (
          <div
            className="mt-6 rounded-[6px] border p-8 sm:p-10"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <h3
              className="text-xl font-medium"
              style={{ color: "var(--text-primary)" }}
            >
              No leads captured in this browser session yet
            </h3>
            <p
              className="mt-2 max-w-2xl text-sm leading-relaxed"
              style={{ color: "var(--text-secondary)" }}
            >
              This demo starts empty instead of displaying fabricated customer
              rows. Submit the consultation form above (or load one of the three
              test scenarios) to see real-time scoring, email follow-up drafts,
              owner alerts, and webhook payloads appear here.
            </p>
            <div className="mt-5 flex flex-wrap gap-3">
              <a href="#consultation" className="btn-primary no-underline">
                Go to Consultation Form
              </a>
              {capabilities.demoToolsEnabled ? (
                <button
                  type="button"
                  onClick={handleLoadHotPreset}
                  className="btn-secondary"
                >
                  Load Hot Example into Form
                </button>
              ) : null}
            </div>
          </div>
        ) : filteredLeads.length === 0 ? (
          /* Filtered Empty State */
          <div
            className="mt-6 rounded-[6px] border p-8"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <h3
              className="text-xl font-medium"
              style={{ color: "var(--text-primary)" }}
            >
              No captured leads match this filter
            </h3>
            <p
              className="mt-1.5 text-sm"
              style={{ color: "var(--text-secondary)" }}
            >
              Active filter: tier &quot;{tierFilter}&quot;
              {searchQuery.trim() ? ` and search "${searchQuery.trim()}"` : ""}.
            </p>
            <button
              type="button"
              onClick={() => {
                setTierFilter("All");
                setSearchQuery("");
              }}
              className="btn-secondary mt-4"
            >
              Reset Filters
            </button>
          </div>
        ) : (
          /* Master-Detail Workbench */
          <div className="mt-6 grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
            {/* Lead List */}
            <div
              className="min-w-0 rounded-[6px] border"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <div
                className="flex items-center justify-between border-b px-4 py-3 text-xs font-semibold"
                style={{
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-secondary)",
                }}
              >
                <span>Captured Inquiries ({filteredLeads.length})</span>
                <span className="font-data">Newest first</span>
              </div>

              <ul className="divide-y" style={{ borderColor: "var(--border-subtle)" }}>
                {filteredLeads.map((lead) => {
                  const isSelected = activeLead?.id === lead.id;
                  const badgeStyle = getTierStyles(lead.classification.tier);

                  return (
                    <li
                      key={lead.id}
                      style={{ borderColor: "var(--border-subtle)" }}
                    >
                      <button
                        type="button"
                        onClick={() => onSelectLead(lead.id)}
                        aria-current={isSelected ? "true" : undefined}
                        className="flex w-full min-h-[76px] flex-col gap-2 px-4 py-3.5 text-left transition-colors hover:bg-[var(--bg-muted)] active:opacity-90"
                        style={{
                          backgroundColor: isSelected
                            ? "var(--bg-muted)"
                            : undefined,
                          color: "var(--text-primary)",
                        }}
                      >
                        <div className="flex w-full items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold">
                              {lead.contact.company}
                            </p>
                            <p
                              className="truncate text-xs"
                              style={{ color: "var(--text-secondary)" }}
                            >
                              {lead.contact.fullName} ({lead.contact.email})
                            </p>
                          </div>

                          <div className="flex shrink-0 items-center gap-2">
                            <span
                              className="font-data rounded-[2px] border px-2 py-0.5 text-xs font-semibold"
                              style={badgeStyle}
                            >
                              {lead.classification.tier.toUpperCase()}
                            </span>
                            <span
                              className="font-data text-xs font-semibold"
                              style={{ color: "var(--text-primary)" }}
                            >
                              {lead.classification.score}/100
                            </span>
                          </div>
                        </div>

                        <div
                          className="flex flex-wrap items-center justify-between gap-2 text-xs"
                          style={{ color: "var(--text-secondary)" }}
                        >
                          <span>
                            {getBudgetRangeLabel(lead.project.budgetRange)} |{" "}
                            {getTimelineLabel(lead.project.timeline)}
                          </span>
                          <div className="flex items-center gap-2">
                            {lead.isDemoPreset ? (
                              <span
                                className="rounded-[2px] border px-1.5 py-0.5 text-[11px]"
                                style={{
                                  borderColor: "var(--border-subtle)",
                                  backgroundColor: "var(--bg-page)",
                                }}
                              >
                                Preset test
                              </span>
                            ) : null}
                            <span className="font-data">
                              {CRM_STATUS_OPTIONS.find(
                                (o) => o.value === lead.crmStatus,
                              )?.label ?? lead.crmStatus}
                            </span>
                          </div>
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>

            {/* Lead Inspector Panel */}
            {activeLead ? (
              <div
                className="min-w-0 rounded-[6px] border p-5 sm:p-6"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <div
                  className="flex flex-col gap-4 border-b pb-4 sm:flex-row sm:items-start sm:justify-between"
                  style={{ borderColor: "var(--border-subtle)" }}
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3
                        className="break-words text-2xl font-medium"
                        style={{ color: "var(--text-primary)" }}
                      >
                        {activeLead.contact.company}
                      </h3>
                      <span
                        className="font-data rounded-[2px] border px-2 py-0.5 text-xs font-semibold"
                        style={getTierStyles(activeLead.classification.tier)}
                      >
                        {activeLead.classification.tier.toUpperCase()} (
                        {activeLead.classification.score}/100)
                      </span>
                    </div>
                    <p
                      className="mt-1 break-words text-sm"
                      style={{ color: "var(--text-secondary)" }}
                    >
                      {activeLead.contact.fullName} &lt;{activeLead.contact.email}
                      &gt; | {getProjectTypeLabel(activeLead.project.projectType)}{" "}
                      ({activeLead.project.squareFootage})
                    </p>
                    <p
                      className="font-data mt-1 text-xs"
                      style={{ color: "var(--text-secondary)" }}
                    >
                      ID: {activeLead.id} | Captured:{" "}
                      {formatShortTimestamp(activeLead.submittedAt)}
                    </p>
                  </div>

                  <div className="w-full sm:w-44 sm:shrink-0">
                    <label
                      htmlFor="crm-status-select"
                      className="mb-1 block text-xs font-semibold"
                      style={{ color: "var(--text-secondary)" }}
                    >
                      CRM Stage
                    </label>
                    <select
                      id="crm-status-select"
                      value={activeLead.crmStatus}
                      onChange={(e) =>
                        onUpdateStatus(
                          activeLead.id,
                          e.target.value as CrmStatus,
                        )
                      }
                      className="field-control text-sm"
                    >
                      {CRM_STATUS_OPTIONS.map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Executive Summary & Next Action */}
                <div
                  className="mt-4 rounded-[4px] border p-4"
                  style={{
                    backgroundColor: "var(--bg-page)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold" style={{ color: "var(--text-secondary)" }}>
                    <span>Qualification Summary</span>
                    <span className="font-data">
                      Scoring: Deterministic Rubric | Copy:{" "}
                      {activeLead.classification.draftEngine === "gemini-api"
                        ? "Gemini API"
                        : activeLead.classification.draftEngine === "openai-api"
                          ? "OpenAI API"
                          : "Template Engine"}
                    </span>
                  </div>
                  <p
                    className="mt-2 text-sm leading-relaxed"
                    style={{ color: "var(--text-primary)" }}
                  >
                    {activeLead.classification.summary}
                  </p>
                  <p
                    className="mt-2 text-sm"
                    style={{ color: "var(--text-secondary)" }}
                  >
                    <strong style={{ color: "var(--text-primary)" }}>
                      Recommended next step:
                    </strong>{" "}
                    {activeLead.classification.nextAction}
                  </p>
                </div>

                {/* Transparent 4-Factor Scoring Breakdown */}
                <div className="mt-5">
                  <div className="mb-2.5 flex items-baseline justify-between gap-2">
                    <h4
                      className="text-sm font-semibold"
                      style={{ color: "var(--text-primary)" }}
                    >
                      Transparent Scoring Breakdown
                    </h4>
                    <span
                      className="font-data text-xs font-semibold"
                      style={{ color: "var(--text-primary)" }}
                    >
                      Total: {activeLead.classification.score}/100
                    </span>
                  </div>

                  <div className="space-y-2.5">
                    {activeLead.classification.factors.map((factor) => {
                      const pct = Math.round(
                        (factor.points / factor.maxPoints) * 100,
                      );
                      return (
                        <div key={factor.id}>
                          <div className="flex items-baseline justify-between gap-2 text-xs">
                            <span
                              className="font-medium"
                              style={{ color: "var(--text-primary)" }}
                            >
                              {factor.label}
                            </span>
                            <span
                              className="font-data font-semibold"
                              style={{ color: "var(--text-primary)" }}
                            >
                              +{factor.points} / {factor.maxPoints}
                            </span>
                          </div>
                          <div
                            className="mt-1 h-2 w-full overflow-hidden rounded-[2px] border"
                            style={{
                              backgroundColor: "var(--bg-muted)",
                              borderColor: "var(--border-subtle)",
                            }}
                          >
                            <div
                              className="h-full"
                              style={{
                                width: `${pct}%`,
                                backgroundColor: "var(--accent)",
                              }}
                            />
                          </div>
                          <p
                            className="mt-0.5 text-xs"
                            style={{ color: "var(--text-secondary)" }}
                          >
                            {factor.reason}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Delivery Status Strip */}
                <div
                  className="mt-5 flex flex-wrap gap-x-6 gap-y-1.5 border-y py-3 text-xs"
                  style={{
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-secondary)",
                  }}
                >
                  <span>
                    <strong style={{ color: "var(--text-primary)" }}>
                      Client Email:
                    </strong>{" "}
                    {formatDeliveryStatus(activeLead.delivery.emailDelivery)}
                  </span>
                  <span>
                    <strong style={{ color: "var(--text-primary)" }}>
                      n8n Webhook:
                    </strong>{" "}
                    {formatDeliveryStatus(activeLead.delivery.webhookDelivery)}
                  </span>
                  <span>{activeLead.delivery.deliveryNote}</span>
                </div>

                {/* Accessible ARIA Tablist: Client Reply / Owner Alert / Webhook Payload */}
                <div className="mt-5">
                  <div
                    role="tablist"
                    aria-label="Automated output previews"
                    className="flex flex-wrap gap-2 border-b pb-2"
                    style={{ borderColor: "var(--border-subtle)" }}
                  >
                    {INSPECTOR_TABS.map((tab, index) => {
                      const isSelected = activeTab === tab.id;
                      return (
                        <button
                          key={tab.id}
                          ref={(el) => {
                            tabRefs.current[index] = el;
                          }}
                          role="tab"
                          id={`tab-${tab.id}`}
                          type="button"
                          aria-selected={isSelected}
                          aria-controls={`panel-${tab.id}`}
                          tabIndex={isSelected ? 0 : -1}
                          onClick={() => setActiveTab(tab.id)}
                          onKeyDown={(e) => handleTabKeyDown(e, index)}
                          className="min-h-[44px] rounded-[4px] border px-3.5 text-sm font-medium transition-colors"
                          style={{
                            backgroundColor: isSelected
                              ? "var(--accent)"
                              : "var(--bg-page)",
                            color: isSelected
                              ? "var(--accent-ink)"
                              : "var(--text-primary)",
                            borderColor: isSelected
                              ? "var(--accent)"
                              : "var(--border-control)",
                          }}
                        >
                          {tab.label}
                        </button>
                      );
                    })}
                  </div>

                  {/* Tab Panel 1: Client Auto-Reply */}
                  <div
                    role="tabpanel"
                    id="panel-client-reply"
                    aria-labelledby="tab-client-reply"
                    hidden={activeTab !== "client-reply"}
                    className="mt-4"
                  >
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                      <p
                        className="text-xs font-semibold"
                        style={{ color: "var(--text-secondary)" }}
                      >
                        Subject:{" "}
                        <span style={{ color: "var(--text-primary)" }}>
                          {activeLead.drafts.clientReplySubject}
                        </span>
                      </p>
                      <button
                        type="button"
                        onClick={() =>
                          void handleCopy(
                            "client-reply",
                            `Subject: ${activeLead.drafts.clientReplySubject}\n\n${activeLead.drafts.clientReplyBody}`,
                          )
                        }
                        className="btn-secondary px-3 text-xs"
                      >
                        {copiedKey === "client-reply"
                          ? "Copied reply"
                          : "Copy Client Reply"}
                      </button>
                    </div>
                    <pre
                      className="overflow-x-auto whitespace-pre-wrap rounded-[4px] border p-4 text-sm leading-relaxed"
                      style={{
                        backgroundColor: "var(--bg-page)",
                        borderColor: "var(--border-subtle)",
                        color: "var(--text-primary)",
                        fontFamily: "var(--font-body), system-ui, sans-serif",
                      }}
                    >
                      {activeLead.drafts.clientReplyBody}
                    </pre>
                  </div>

                  {/* Tab Panel 2: Owner Alert */}
                  <div
                    role="tabpanel"
                    id="panel-owner-alert"
                    aria-labelledby="tab-owner-alert"
                    hidden={activeTab !== "owner-alert"}
                    className="mt-4"
                  >
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                      <p
                        className="text-xs font-semibold"
                        style={{ color: "var(--text-secondary)" }}
                      >
                        Formatted for Slack / Email Owner Notification
                      </p>
                      <button
                        type="button"
                        onClick={() =>
                          void handleCopy(
                            "owner-alert",
                            activeLead.drafts.ownerAlertText,
                          )
                        }
                        className="btn-secondary px-3 text-xs"
                      >
                        {copiedKey === "owner-alert"
                          ? "Copied alert"
                          : "Copy Owner Alert"}
                      </button>
                    </div>
                    <pre
                      className="font-data overflow-x-auto whitespace-pre-wrap rounded-[4px] border p-4 text-xs leading-relaxed"
                      style={{
                        backgroundColor: "var(--bg-page)",
                        borderColor: "var(--border-subtle)",
                        color: "var(--text-primary)",
                      }}
                    >
                      {activeLead.drafts.ownerAlertText}
                    </pre>
                  </div>

                  {/* Tab Panel 3: Canonical Webhook JSON */}
                  <div
                    role="tabpanel"
                    id="panel-webhook-json"
                    aria-labelledby="tab-webhook-json"
                    hidden={activeTab !== "webhook-json"}
                    className="mt-4"
                  >
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                      <p
                        className="text-xs font-semibold"
                        style={{ color: "var(--text-secondary)" }}
                      >
                        Canonical JSON payload posted to{" "}
                        <code className="font-data">N8N_WEBHOOK_URL</code>
                      </p>
                      <button
                        type="button"
                        onClick={() =>
                          void handleCopy("webhook-json", formattedWebhookJson)
                        }
                        className="btn-secondary px-3 text-xs"
                      >
                        {copiedKey === "webhook-json"
                          ? "Copied JSON"
                          : "Copy JSON Payload"}
                      </button>
                    </div>
                    <pre
                      className="font-data max-h-80 overflow-auto rounded-[4px] border p-4 text-xs leading-relaxed"
                      style={{
                        backgroundColor: "var(--bg-page)",
                        borderColor: "var(--border-subtle)",
                        color: "var(--text-primary)",
                      }}
                    >
                      {formattedWebhookJson}
                    </pre>
                  </div>
                </div>
              </div>
            ) : null}
          </div>
        )}
      </div>
    </section>
  );
}
