import { readFile } from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { GET as exportWorkflow } from "@/app/api/n8n-export/route";

interface N8nNode {
  id: string;
  name: string;
  type: string;
  parameters?: Record<string, unknown>;
  credentials?: Record<string, { id: string; name: string }>;
  retryOnFail?: boolean;
  maxTries?: number;
  waitBetweenTries?: number;
  onError?: string;
}

interface N8nWorkflow {
  name: string;
  nodes: N8nNode[];
  connections: Record<
    string,
    {
      main?: Array<Array<{ node: string; type: string; index: number }>>;
    }
  >;
  settings?: Record<string, unknown>;
}

const WORKFLOW_PATH = path.join(
  process.cwd(),
  "n8n",
  "smart-lead-workflow.json",
);

describe("n8n/smart-lead-workflow.json production blueprint", () => {
  it("contains fast-ack 202 webhook flow, up-front 400 validation, retries, and error outputs", async () => {
    const raw = await readFile(WORKFLOW_PATH, "utf8");
    const workflow = JSON.parse(raw) as N8nWorkflow;

    expect(workflow.name).toBeTruthy();
    expect(Array.isArray(workflow.nodes)).toBe(true);

    const byName = new Map(workflow.nodes.map((node) => [node.name, node]));

    const webhook = byName.get("Lead Intake Webhook");
    expect(webhook?.type).toBe("n8n-nodes-base.webhook");
    expect(webhook?.parameters?.httpMethod).toBe("POST");
    expect(webhook?.parameters?.responseMode).toBe("responseNode");
    expect(webhook?.parameters?.authentication).toBe("headerAuth");
    expect(webhook?.credentials?.httpHeaderAuth).toBeTruthy();

    expect(byName.get("Validate Lead Payload")?.type).toBe("n8n-nodes-base.set");
    expect(byName.get("Is Payload Valid?")?.type).toBe("n8n-nodes-base.if");

    const resp400 = byName.get("Respond 400 Invalid Input");
    expect(resp400?.type).toBe("n8n-nodes-base.respondToWebhook");
    expect(
      (resp400?.parameters?.options as Record<string, unknown>)?.responseCode,
    ).toBe(400);

    const resp202 = byName.get("Respond 202 Accepted");
    expect(resp202?.type).toBe("n8n-nodes-base.respondToWebhook");
    expect(
      (resp202?.parameters?.options as Record<string, unknown>)?.responseCode,
    ).toBe(202);

    const fallibleNodes = [
      "AI Enrich & Summarize",
      "Append Lead to Google Sheets",
      "Send Client Follow-Up Email",
      "Notify Business Owner",
    ];

    for (const nodeName of fallibleNodes) {
      const node = byName.get(nodeName);
      expect(node, `Missing node ${nodeName}`).toBeTruthy();
      expect(node?.retryOnFail).toBe(true);
      expect(node?.maxTries).toBe(3);
      expect(node?.waitBetweenTries).toBe(5000);
      expect(node?.onError).toBe("continueErrorOutput");

      const errorBranch = workflow.connections[nodeName]?.main?.[1] ?? [];
      expect(
        errorBranch.some((edge) => edge.node === "Alert Ops on Failure"),
        `${nodeName} must wire output(1) to Alert Ops on Failure`,
      ).toBe(true);
    }

    const gmail = byName.get("Send Client Follow-Up Email");
    expect(
      (gmail?.parameters?.options as Record<string, unknown>)?.appendAttribution,
    ).toBe(false);

    const ownerSlack = byName.get("Notify Business Owner");
    expect(
      (ownerSlack?.parameters?.otherOptions as Record<string, unknown>)
        ?.includeLinkToWorkflow,
    ).toBe(false);
    expect(String(ownerSlack?.parameters?.text)).toContain("Summary:");

    const realEmailGuard = byName.get("Is Real Contact Email?");
    expect(realEmailGuard?.type).toBe("n8n-nodes-base.if");
    const guardTrue = workflow.connections["Is Real Contact Email?"]?.main?.[0] ?? [];
    const guardFalse = workflow.connections["Is Real Contact Email?"]?.main?.[1] ?? [];
    expect(
      guardTrue.some((edge) => edge.node === "Send Client Follow-Up Email"),
    ).toBe(true);
    expect(
      guardFalse.some((edge) => edge.node === "Notify Business Owner"),
    ).toBe(true);

    const opsAlert = byName.get("Alert Ops on Failure");
    expect(opsAlert?.type).toBe("n8n-nodes-base.slack");
    expect(String(opsAlert?.parameters?.text)).toContain("error?.node?.name");

    const stickyNotes = workflow.nodes.filter(
      (n) => n.type === "n8n-nodes-base.stickyNote",
    );
    expect(stickyNotes.length).toBeGreaterThanOrEqual(2);

    expect(raw).toContain("$('Lead Intake Webhook').item.json.body");
    expect(raw).toContain("DateTime.now().toISO()");
    expect(raw).not.toContain("$json.body");
    expect(raw).not.toContain("$env.");
    expect(raw).not.toContain("sk-");
    expect(raw).not.toContain("re_");
    expect(raw).not.toContain("Bearer ");
    expect(raw).not.toContain("\u2014");
  });

  it("streams smart-lead-workflow.json as downloadable JSON via GET /api/n8n-export", async () => {
    const response = await exportWorkflow();
    const text = await response.text();

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("application/json");
    expect(response.headers.get("content-disposition")).toContain(
      'filename="smart-lead-workflow.json"',
    );
    const parsed = JSON.parse(text) as N8nWorkflow;
    expect(parsed.nodes.length).toBeGreaterThan(8);
  });
});
