# AgentGuard

AgentGuard is a permission gateway for AI agents. Before running a tool, your application sends the agent’s key, tool name, and arguments to AgentGuard. The gateway checks the agent’s status and role, records the request, and returns a decision.

[**Explore the interactive demo**](https://agentguard-frontend-1zpy.onrender.com/demo) · [Live site](https://agentguard-frontend-1zpy.onrender.com/) · [Service health](https://agentguard-3pmg.onrender.com/api/health) · [Setup](#getting-started-docker-compose)

![AgentGuard dashboard showing sample traffic, pending requests, and audit events](docs/workspace.png)

## Try a policy decision

Open the [policy playground](https://agentguard-frontend-1zpy.onrender.com/demo/check) and keep **Release Pilot** selected. Choose **feature** and click **Check policy**. Switch to **main** and try again. Open **Review request** to inspect the service and branch.

| Tool | Decision | What happens |
| --- | --- | --- |
| `read_repository` | Allow | The calling application can proceed. |
| `deploy_production` from `feature` | Deny | The gateway rejects the branch before creating an approval. |
| `deploy_production` from `main` | Needs approval | A reviewer can approve a deployer’s request for `checkout` or `catalog`. |
| `write_repository` | Deny | The application should stop the call. |

The public demo runs the compiled [Rego policy](policies/base.rego) in your browser. It uses sample agents and history, and resets on reload. No account or API key is required. Decisions in the demo stay in your tab.

## Features

- **Agent access.** Register readers and deployers, change their roles, or suspend an agent. A new API key is shown once. Only its hash is stored.
- **One-time approvals.** Inspect the service and branch, approve or deny a request and see when the client claimed it. The gateway gives the client five minutes from submission to claim an approval.
- **Python client.** Run a registered function only after permission is granted. The [example](sdk/python/example.py) simulates a deployment with a printout.
- **Activity overview.** Compare allowed, denied, and pending review decisions across 24 hourly or seven daily buckets in UTC. The dashboard aggregates the full period independently of audit pagination.
- **Audit log.** Filter by agent, tool, and decision. Open an event to inspect the original decision, latency, and any subsequent approval.
- **Live updates.** Socket.IO delivers new requests, reviews, and suspension events to signed-in administrators. The dashboard also refreshes periodically.

## How it works

```mermaid
flowchart LR
  A["Agent application"] --> B["Gateway"]
  B --> C["Agent status and role"]
  C --> D["OPA WebAssembly"]
  D --> E["Decision"]
  E --> F[("PostgreSQL audit log")]
  E -->|Needs approval| G["Human review"]
  F --> H["Admin console"]
  G -->|Approved| I["Client claims the original request"]
  I -->|Allowed once| J["Client runs its registered tool"]
  G --> H
```

The gateway decides and the trusted application runs the tool. Keep tool credentials inside the application. An agent that has direct access to those credentials could bypass a permission check.

**Argument previews** show a short list of known service, branch and repository labels. All other argument fields, including nested objects, are replaced with a single `[redacted]` marker before new audit records are stored. Older records are unchanged. Never put secrets in tool names or arguments.

## Run the Python example

With Python 3.10+ and a local backend running, register a test **deployer** under **Agents**. Supply its key through the `AGENTGUARD_API_KEY` environment variable. The example uses the standard library and defaults to `http://127.0.0.1:3001`. Set `AGENTGUARD_URL` to the backend origin if needed.

```sh
python sdk/python/example.py
```

Open **Approvals** in the signed-in console within two minutes and review the request. Approving it lets the Python program print the simulated deployment. Denying it prevents that function from running. The public browser demo stays separate from the live queue.

To use the client in your own project, run `python -m pip install ./sdk/python`. The [local benchmark](sdk/python/benchmark.py) measures median, p95 and p99 response times across 100 sequential checks.

## Tech stack

| Layer | Technology |
| --- | --- |
| Frontend | React, TypeScript, Vite, Tailwind CSS, shadcn/ui, Lucide |
| Data and visualization | TanStack Query, Recharts, Socket.IO |
| API | Node.js, Express, Zod, Prisma |
| Policy | Open Policy Agent, Rego, WebAssembly |
| Storage | PostgreSQL on Neon, Redis |
| Authentication | Google sign-in for administrators, API keys for agents |
| Deployment and testing | Render, Docker Compose, GitHub Actions, Jest, Playwright |

## Where to start in the code

Follow a call through [agent authentication](backend/src/middleware/agentAuth.ts), the [gateway](backend/src/routes/gateway.ts) and the [policy engine](backend/src/services/policyEngine.ts). PostgreSQL stores the agent, the audit record and any approval. Redis keeps the latest agent status and a short-lived daily counter. The dashboard reads its totals from the audit log.

When a request needs approval, the [reviewer](backend/src/routes/approvals.ts) decides and the [Python client](sdk/python/agentguard.py) submits the original request again to claim it. The database marks the approval as claimed in one conditional update, so only one concurrent caller can succeed.

## Getting Started (Docker Compose)

The easiest way to run AgentGuard is using Docker Compose. This brings up Postgres, Redis, the Node.js backend, and the Nginx-served React frontend.

1. In a new checkout, copy `.env.example` to `.env`. Set `GOOGLE_CLIENT_ID` and register `http://localhost:5173` as an allowed JavaScript origin for that OAuth client. Set `ADMIN_EMAILS` to restrict local access to a comma-separated list of verified accounts.
2. Start Docker Desktop with Linux containers and run the following from the repository root.
   ```bash
   docker compose up -d --build --wait
   docker compose ps
   ```
3. Open [the dashboard](http://localhost:5173) and sign in with Google. Check [service health](http://localhost:5173/api/health) to confirm access to PostgreSQL and Redis.

The frontend proxies API and Socket.IO traffic. The backend runs migrations before startup. PostgreSQL 16 and Redis use named volumes. Published ports bind to loopback. If Windows reserves port 3001, set `PORT=3101` in the root `.env`. This leaves the dashboard URL unchanged. Use `docker compose down` to stop the stack and retain data.

## Creating Your First Agent

1. Log into the Dashboard.
2. Navigate to the **Agents** tab and click **+ Register Agent**.
3. Provide a Name, Owner, and select a Role (e.g., `reader` or `deployer`).
4. Copy the generated API key. It is hashed with SHA-256 in the database and cannot be recovered.
5. Use **Check policy** before closing registration to try a tool with this key. This records a real audit entry and can queue an approval. It never executes the tool. Suspend the agent and check again to verify the kill switch.

## Development and testing

The [development guide](docs/development.md) covers native setup, the eight-step gateway walkthrough, API examples, policy compilation and deployment on Render. [GitHub Actions](.github/workflows/verify.yml) checks the backend, Python SDK and browser console on each push to master and pull request.
