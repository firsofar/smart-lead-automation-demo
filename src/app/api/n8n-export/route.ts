import { readFile } from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";

export async function GET(): Promise<NextResponse> {
  const workflowPath = path.join(
    process.cwd(),
    "n8n",
    "smart-lead-workflow.json",
  );

  try {
    const content = await readFile(workflowPath, "utf8");
    return new NextResponse(content, {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": 'attachment; filename="smart-lead-workflow.json"',
        "Cache-Control": "no-store",
      },
    });
  } catch {
    return NextResponse.json(
      {
        error: "workflow_not_found",
        message: "The n8n workflow blueprint file could not be read.",
      },
      { status: 500 },
    );
  }
}
