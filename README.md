# Alder & Loom: Smart Lead Capture Website + Auto-CRM & n8n Workflow

> **Portfolio Disclosure:** This is a self-initiated **Live Interactive Demo** built to showcase full-stack web development and business automation capabilities (landing page intake, server-side validation, transparent lead qualification, automated email drafting, live CRM workbench, and a production n8n workflow blueprint). Alder & Loom is a fictional commercial interior studio; no fake client claims or testimonials are included.

## What This Demo Proves

1. **Commercial Lead Intake (`POST /api/leads`)**: Validates fields on both client and server, enforces per-IP rate limiting (`429` with `Retry-After`) and a silent honeypot check, and records per-stage execution timings.
2. **Transparent 4-Factor Scoring (0 to 100)**: Scores every inquiry across Budget Fit (0 to 40), Timeline Urgency (0 to 30), Scope & Brief Clarity (0 to 20), and Business Domain Signal (0 to 10), assigning `Hot` (>= 75), `Warm` (45 to 74), or `Cold` (< 45) with a matching SLA.
3. **Instant Follow-Up & Owner Alert Generation**: Generates a personalized client auto-reply, an owner priority digest for Slack/email, and a canonical JSON webhook payload. Runs out of the box with zero API keys using deterministic templates, and upgrades to live Gemini or OpenAI copy enrichment when configured via `.env`.
4. **Browser-Isolated Live Auto-CRM Workbench**: Starts in an honest empty state for every visitor (zero cross-visitor PII leakage on public serverless hosting), persists session leads and CRM stage updates in browser `localStorage`, supports tier filtering, search, copy-to-clipboard previews, and formula-safe RFC 4180 CSV export.
5. **Production n8n Workflow (`n8n/smart-lead-workflow.json`)**: Downloadable via `/api/n8n-export`. Uses Header Auth, synchronous up-front schema validation (`400`), fast-ack `202 Accepted` response, and an async downstream chain (OpenAI -> Google Sheets -> Gmail -> Slack) with `retryOnFail` (3x, 5s) and unified error alerting (`onError: "continueErrorOutput"`).

## Local Quickstart

Requirements: Node.js 20+ (verified on Node.js 24.12).

```bash
npm install
npm run dev
```

Open `http://localhost:3000`.

Note on Windows PowerShell: if script execution policy blocks `npm.ps1`, run `npm.cmd install`, `npm.cmd run dev`, `npm.cmd test`, and `npm.cmd run build`.

## Verification Commands

```bash
npm test        # Runs unit & route tests (validation, scoring, CSV safety, API, n8n JSON, storage)
npm run lint    # Runs TypeScript strict check (tsc --noEmit)
npm run build   # Runs Next.js production build
```

## Optional Live Mode Configuration (`.env`)

Copy `.env.example` to `.env.local` and supply only the integrations you want active. Never commit `.env.local`.

| Variable | Purpose |
| :--- | :--- |
| `GEMINI_API_KEY` | Enriches executive summary, next action, client reply, and owner alert via Gemini 2.5 Flash (falls back cleanly to templates on timeout/error). |
| `OPENAI_API_KEY` | Alternative LLM provider (`gpt-4o-mini`) used when `GEMINI_API_KEY` is unset. |
| `N8N_WEBHOOK_URL` | Forwards the canonical JSON payload to your imported n8n workflow. When set, Next.js delegates email/owner notifications to n8n (`delegated_to_n8n`) to prevent duplicate emails. |
| `N8N_WEBHOOK_SECRET` | Optional shared secret sent in the `X-Webhook-Secret` request header to match n8n Header Auth. |
| `RESEND_API_KEY` | Sends live transactional emails directly via Resend when `N8N_WEBHOOK_URL` is not set. Automatically skipped for demo presets or `.example` addresses. |
| `RESEND_FROM_EMAIL` | Verified sender address required alongside `RESEND_API_KEY`. |
| `OWNER_NOTIFY_EMAIL` | Optional studio owner email receiving priority summaries via Resend. |
| `ENABLE_DEMO_TOOLS` | `"true"` or `"false"`. Defaults to `"true"` in simulation mode and `"false"` when live delivery keys are configured. |

## Deploying to Vercel or Netlify (Free Tier)

1. Push this project directory (`portfolio/01-smart-lead-automation`) to a Git repository (or set it as the Root Directory in Vercel/Netlify project settings).
2. Leave all environment variables blank for public **Simulation Mode** (zero API cost, safe for Upwork portfolio visitors).
3. Deploy using the default Next.js build preset (`npm run build`).

## Importing the n8n Workflow

1. Download `n8n/smart-lead-workflow.json` from the repository or click **Download smart-lead-workflow.json** on the live app (`/api/n8n-export`).
2. In n8n, open **Workflows -> Import from File** and select `smart-lead-workflow.json`.
3. Create and attach the 5 native credentials listed in the workflow sticky notes (no secrets are hardcoded in the JSON):
   - **Header Auth** (`httpHeaderAuth`): header name `X-Webhook-Secret`, value matching `N8N_WEBHOOK_SECRET`.
   - **OpenAI API** (`openAiApi`): attached to `AI Enrich & Summarize`.
   - **Google Sheets OAuth2** (`googleSheetsOAuth2Api`): attached to `Append Lead to Google Sheets` and bound to your target spreadsheet/tab (`Leads`).
   - **Gmail OAuth2** (`gmailOAuth2`): attached to `Send Client Follow-Up Email`.
   - **Slack API** (`slackApi`): attached to `Notify Business Owner` (`#new-leads`) and `Alert Ops on Failure` (`#automation-alerts`).
4. In n8n **Workflow Settings**, assign an instance-level **Error Workflow** as a secondary safety net, then activate the workflow and copy its Production Webhook URL into `N8N_WEBHOOK_URL`.
