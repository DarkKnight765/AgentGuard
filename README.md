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

## Backend walkthrough

The eight-step walkthrough creates two agents and audit records. Use a test database. Sign in with Google and supply a valid dashboard session in the `ADMIN_TOKEN` environment variable for the demo process. Keep session values out of source control and shell history. The demo targets the dashboard proxy at `http://localhost:5173` by default. Set `API_URL` to select a different endpoint.

```bash
# Run against a running backend
cd backend
npm run demo
```

The script executes and validates:
1. Agent registration and secret key generation
2. Allowed call execution (`read_repository` for `reader`)
3. High-risk quarantined action (`delete_repository` flags `needs_approval`)
4. Human-in-the-loop admin denial
5. Role isolation with a second agent (`deployer`)
6. Admin approval, a successful claim and a rejected second claim for `deploy_production`
7. Emergency kill switch trigger (admin sets status to `suspended`)
8. Verify the next call is denied and report gateway and round-trip times separately.

---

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

In production, set `NODE_ENV=production`, `FRONTEND_URL`, `ADMIN_EMAILS` and a random `JWT_SECRET` of at least 32 characters. Use the same OAuth client for `GOOGLE_CLIENT_ID` and the frontend build variable `VITE_GOOGLE_CLIENT_ID`. Local runs with a missing or placeholder signing secret use an ephemeral key and sessions expire on restart.

---

## Render and Neon PostgreSQL

The Render backend uses a private `DATABASE_URL` environment variable. Use a dedicated PostgreSQL database with TLS. A direct Neon connection works for the Prisma migration and the long-running service. Keep its URL out of the frontend and source control. Set `REDIS_URL` to the internal Render Key Value address.

Set `FRONTEND_URL` on the backend to the public dashboard origin and `VITE_API_URL` on the static site to the public API origin without `/api`. Rebuild the static site after changing a Vite variable. Register the dashboard origin with Google. Configure a rewrite from `/*` to `/index.html` for React routes.

The backend build uses `npm ci --include=dev && npx prisma generate && npm run build` in `backend`. Start with `npm run prisma:deploy && node dist/index.js`. Use `/api/health` to confirm the running revision and database connectivity. Never run the destructive demo seed against a live database.

## Local Development

If you prefer to run the services locally without Docker:

### 1. Infrastructure
You need Postgres and Redis running. You can use the provided `docker-compose.yml` just for infrastructure:
```bash
docker compose up -d postgres redis --wait
```

### 2. Backend
```bash
cd backend
npm ci
npx prisma generate
node --env-file=../.env node_modules/prisma/build/index.js migrate deploy
npm run dev
```
Use Node 22.12 or newer. Run `npm test -- --runInBand` from `backend` to check policy and admin access rules.

### 3. Frontend
Set `VITE_GOOGLE_CLIENT_ID` in `frontend/.env` to match the backend OAuth client. The Vite proxy reads the API port from the root `.env`.
```bash
cd frontend
npm ci
npm run dev
```

Open `/demo` on the Vite server to use the sample workspace without a backend. To run the browser suite, build with `npm run build`, install Chromium with `npx playwright install chromium`, then run `npm test`.

---

## Creating Your First Agent

1. Log into the Dashboard.
2. Navigate to the **Agents** tab and click **+ Register Agent**.
3. Provide a Name, Owner, and select a Role (e.g., `reader` or `deployer`).
4. **Important:** Copy the generated `API_KEY`. It is hashed with SHA-256 in the database and cannot be recovered.
5. Use **Check policy** before closing registration to try a tool with this key. This records a real audit entry and can queue an approval. It never executes the tool. Suspend the agent and check again to verify the kill switch.

---

## Testing the Gateway via cURL

You can test the gateway's policy engine using `curl`:

**Allowed Request (Reader role calling a read tool):**
```bash
curl -X POST http://localhost:5173/api/gateway/check \
  -H "X-API-Key: YOUR_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"tool": "read_logs"}'
```

**Needs Approval Request (Deployer role calling a deploy tool):**
```bash
curl -X POST http://localhost:5173/api/gateway/check \
  -H "X-API-Key: YOUR_DEPLOYER_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"tool":"deploy_production","args":{"service":"checkout","branch":"main"}}'
```
After a reviewer approves the request, send the original key, tool, arguments and returned approval ID to the claim endpoint.

```bash
curl -X POST http://localhost:5173/api/gateway/claim \
  -H "X-API-Key: YOUR_DEPLOYER_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"approvalId":"YOUR_APPROVAL_ID","tool":"deploy_production","args":{"branch":"main","service":"checkout"}}'
```

Wait on `needs_approval`. Proceed only on `allow`. Stop on `deny`, timeout or error. Reusing a claimed approval returns `deny`.

**Upgrading from the previous policy** requires applying the included Prisma migration before starting the new API. Old pending requests appear as expired and must be submitted again. Read permissions now use the [explicit tool list](policies/base.rego). Deployments require exactly the service and branch shown above, with `catalog` also supported. Deletion requests accept only `{"repository":"sandbox"}` and require human approval.

---

## Modifying Policies

Policies are written in [Rego](https://www.openpolicyagent.org/docs/latest/policy-language/).

1. Edit `policies/base.rego`.
2. Recompile the policy to WebAssembly (requires the `opa` CLI):
   ```bash
   cd policies
   ./build.sh
   ```
3. Restart the backend and rebuild the frontend so the public demo and the gateway use the same policy.

*Note: OPA is only required at build time. The production backend relies solely on the precompiled `.wasm` artifact.*
