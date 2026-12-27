# 🛡️ AgentGuard

A high-performance, developer-first gateway designed to govern AI agents in production. AgentGuard intercepts, audits, and applies policy-based access control to any tool calls made by autonomous agents before they reach your internal APIs.

## Architecture

```
 [ AI agents ]                [ Admin (browser) ]
       |                              |
       v                              v
 +---------------------------------------------------+
 |              AgentGuard backend (one service)     |
 |                                                   |
 |  +-----------+   +-----------+   +--------------+ |
 |  |  Gateway  |   |   Redis   |   |   Postgres   | |
 |  | (OPA/WASM |   | (cached   |   | (agents,     | |
 |  |  in-      |<->| policies, |   |  audit log,  | |
 |  |  process) |   |  limits)  |   |  approvals)  | |
 |  +-----------+   +-----------+   +--------------+ |
 +---------------------------------------------------+
                       |
                       v
              [ WebSocket to dashboard ]
```

AgentGuard acts as an in-process proxy layer between your agents and your backend systems:

1. **Gateway (`/api/gateway/check`)**: Agents send their intended tool call and arguments alongside an API key header.
2. **Policy Engine**: An in-process Open Policy Agent (OPA) WebAssembly module evaluates the request in sub-millisecond time (<1ms) against compiled Rego rules.
3. **Approvals**: High-risk actions (e.g., `deploy_production`, `delete_repository`) are quarantined in a pending state. Admins are notified in real-time via WebSocket to approve or deny.
4. **Audit**: Every decision is logged to Postgres with execution latency metrics for full compliance and live dashboard observation.

---

## Architecture & Scoping Decisions

AgentGuard was intentionally designed around a focused, defensible enforcement primitive rather than drifting into a bloated "agent orchestration platform". Key technical trade-offs include:

### 1. In-Process OPA/WASM vs. Separate OPA Server Daemon
- **Zero Network Overhead**: Evaluating Rego rules compiled to WebAssembly in-process takes sub-millisecond execution (<1ms) compared to 5–15ms roundtrip latency over HTTP to a sidecar or remote OPA server.
- **Simplified Operational Footprint**: No separate OPA container to deploy, monitor, health-check, or scale. The single Node.js backend process handles the complete gateway stack.

### 2. Precompiled WASM vs. Runtime Policy Recompilation
- **Zero Production Compiler Footprint**: Policies are compiled ahead-of-time using `policies/build.sh`. The `opa` compiler executable is never required in production docker images, drastically reducing attack surface and container size.
- **Deterministic & Immutable**: Eliminates runtime compilation spikes, temp file I/O locks, memory exhaustion risks, and compilation failure modes on critical path API requests. The dashboard displays a read-only policy specification that reflects the verified compiled artifact.

### 3. Redis: The Kill-Switch Invalidation Layer (Not Just "Speed")
- **Instant Kill Switch**: Suspending an agent via `PATCH /api/agents/:id` updates Postgres and writes through to Redis (`agent:{id}:status`) immediately. The gateway inspects Redis on the agent's very next call and denies access in milliseconds—bypassing both the database and the OPA policy engine entirely.
- **Volatile Counter Management**: High-velocity daily call counters (`agent:{id}:calls:{date}`) live in Redis with a 48h TTL, avoiding write contention and table bloat in Postgres.

### 4. Deliberately Out of Scope
- **No Agent Orchestration / DAG Scheduling**: AgentGuard is an interception gateway and control plane, not a workflow engine (like LangGraph, CrewAI, or Temporal).
- **No Complex Billing/Cost Systems**: Volatile call counters fulfill runtime operational throttling without introducing billing engine complexity.
- **No Agent-to-Agent Permission Chains**: Focus is placed on human-to-agent governance, role isolation, and auditability.

---

## Tech Stack

- **Backend**: Node.js, Express, TypeScript, Prisma (Postgres), Redis (`ioredis`)
- **Policy Engine**: Open Policy Agent (`@open-policy-agent/opa-wasm`), precompiled Rego
- **Frontend**: React, Vite, TailwindCSS v3, TanStack React Query, Recharts, Socket.io
- **Auth**: Google OAuth (`google-auth-library`), JWT sessions, Agent API Keys (SHA-256 hashed at rest)

---

## Live Demo Walkthrough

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
Use Node 22 or newer. Run `npm test -- --runInBand` from `backend` to check policy and admin access rules.

### 3. Frontend
Set `VITE_GOOGLE_CLIENT_ID` in `frontend/.env` to match the backend OAuth client. The Vite proxy reads the API port from the root `.env`.
```bash
cd frontend
npm ci
npm run dev
```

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
3. Restart the backend to load the new `policy.wasm` file.

*Note: OPA is only required at build time. The production backend relies solely on the precompiled `.wasm` artifact.*
