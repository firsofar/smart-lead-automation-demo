"use client";

import { useCallback, useEffect, useState } from "react";
import { ConsultationForm } from "@/components/ConsultationForm";
import { HeaderBar } from "@/components/HeaderBar";
import { LiveCrmWorkbench } from "@/components/LiveCrmWorkbench";
import {
  N8nBlueprintSection,
  SiteFooter,
} from "@/components/N8nBlueprintSection";
import { PipelineStrip } from "@/components/PipelineStrip";
import {
  clearSessionLeads,
  loadSessionLeads,
  saveSessionLeads,
} from "@/lib/storage";
import type {
  CrmStatus,
  DemoPreset,
  LeadApiSuccessResponse,
  LeadRecord,
  PipelineStepTrace,
  RuntimeCapabilities,
} from "@/lib/types";

interface SmartLeadWorkspaceProps {
  initialCapabilities: RuntimeCapabilities;
}

export function SmartLeadWorkspace({
  initialCapabilities,
}: SmartLeadWorkspaceProps) {
  const [capabilities, setCapabilities] =
    useState<RuntimeCapabilities>(initialCapabilities);
  const [leads, setLeads] = useState<LeadRecord[]>([]);
  const [selectedLeadId, setSelectedLeadId] = useState<string | null>(null);
  const [lastTrace, setLastTrace] = useState<PipelineStepTrace[] | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [lastError, setLastError] = useState<string | null>(null);
  const [simulateError, setSimulateError] = useState(false);
  const [presetRequest, setPresetRequest] = useState<DemoPreset | null>(null);

  useEffect(() => {
    const stored = loadSessionLeads();
    if (stored.length > 0) {
      setLeads(stored);
      setSelectedLeadId(stored[0].id);
    }

    fetch("/api/leads")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { mode?: RuntimeCapabilities } | null) => {
        if (data?.mode) {
          setCapabilities(data.mode);
        }
      })
      .catch(() => {
        // Keep server-rendered initial capabilities on transient fetch issues
      });
  }, []);

  const handlePresetConsumed = useCallback(() => {
    setPresetRequest(null);
  }, []);

  function handleSubmissionStart() {
    setIsProcessing(true);
    setLastError(null);
  }

  function handleSubmissionSuccess(response: LeadApiSuccessResponse) {
    setIsProcessing(false);
    setLastError(null);
    setLastTrace(response.trace);

    setLeads((prev) => {
      const updated = [response.lead, ...prev];
      saveSessionLeads(updated);
      return updated;
    });
    setSelectedLeadId(response.lead.id);
  }

  function handleSubmissionError(message: string) {
    setIsProcessing(false);
    setLastError(message);
  }

  function handleUpdateStatus(id: string, crmStatus: CrmStatus) {
    setLeads((prev) => {
      const updated = prev.map((lead) =>
        lead.id === id ? { ...lead, crmStatus } : lead,
      );
      saveSessionLeads(updated);
      return updated;
    });
  }

  function handleClearSession() {
    clearSessionLeads();
    setLeads([]);
    setSelectedLeadId(null);
    setLastTrace(null);
    setLastError(null);
  }

  return (
    <div className="min-h-screen">
      <HeaderBar capabilities={capabilities} leadCount={leads.length} />

      <main id="main-content" tabIndex={-1}>
        <ConsultationForm
          capabilities={capabilities}
          simulateError={simulateError}
          externalPresetRequest={presetRequest}
          onPresetConsumed={handlePresetConsumed}
          onSubmissionStart={handleSubmissionStart}
          onSubmissionSuccess={handleSubmissionSuccess}
          onSubmissionError={handleSubmissionError}
        />

        <PipelineStrip
          trace={lastTrace}
          isProcessing={isProcessing}
          lastError={lastError}
        />

        <LiveCrmWorkbench
          leads={leads}
          selectedLeadId={selectedLeadId}
          capabilities={capabilities}
          simulateError={simulateError}
          onToggleSimulateError={setSimulateError}
          onSelectLead={setSelectedLeadId}
          onUpdateStatus={handleUpdateStatus}
          onClearSession={handleClearSession}
          onRequestPreset={setPresetRequest}
        />

        <N8nBlueprintSection />
      </main>

      <SiteFooter />
    </div>
  );
}
