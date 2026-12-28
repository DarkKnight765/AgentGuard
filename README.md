# AgentGuard

AgentGuard is a permission gateway for AI agents. Before running a tool, your application sends the agent’s key, tool name, and arguments to AgentGuard. The gateway checks the agent’s status and role, records the request, and returns a decision.

[**Explore the interactive demo**](https://agentguard-frontend-1zpy.onrender.com/demo) · [Live site](https://agentguard-frontend-1zpy.onrender.com/) · [Service health](https://agentguard-3pmg.onrender.com/api/health) · [Setup](#getting-started-docker-compose)

![AgentGuard dashboard showing sample traffic, pending requests, and audit events](docs/workspace.png)

## Try a policy decision

Open the [policy playground](https://agentguard-frontend-1zpy.onrender.com/demo/check), keep **Release Pilot** selected, and click **Check policy**. Try each tool to see how a deployer’s permissions work.

| Tool | Decision | What happens |
| --- | --- | --- |
| `read_repository` | Allow | The calling application can proceed. |
| `deploy_production` | Needs approval | A reviewer can inspect the request, then approve or deny it. |
| `write_repository` | Deny | The application should stop the call. |

The public demo runs the compiled [Rego policy](policies/base.rego) in your browser. It uses sample agents and history, and resets on reload. No account or API key is required. Decisions in the demo stay in your tab.

## Features

- **Agent access.** Register readers and deployers, change their roles, or suspend an agent. A new API key is shown once. Only its hash is stored.
- **Approval queue.** Review a request’s tool, agent, argument preview, and time. Record an approval or denial and see who reviewed it.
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
  G --> H
```

The gateway evaluates permissions. Your application must enforce the response and keep sensitive actions on hold until a reviewer grants approval. Approving a request records a decision without executing the tool. Keep credentials and sensitive payloads out of tool arguments because the gateway stores a preview of up to 500 characters.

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
6. Human-in-the-loop admin approval (`deploy_production`)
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
  -d '{"tool": "deploy_production"}'
```
*This returns `decision: needs_approval` and an approval ID. You can then approve it in the dashboard.*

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
