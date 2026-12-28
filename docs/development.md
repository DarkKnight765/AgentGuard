# AgentGuard development guide

For the browser demo and Docker Compose quick start, see the [README](../README.md).

## Local Development

Run the API and frontend on your host with Node.js 22.12 or newer.

### 1. Infrastructure
You need Postgres and Redis running. You can use the provided `docker-compose.yml` for these two services.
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
Run `npm test -- --runInBand` from `backend` to check policy and admin access rules.

### 3. Frontend
Set `VITE_GOOGLE_CLIENT_ID` in `frontend/.env` to match the backend OAuth client. The Vite proxy reads the API port from the root `.env`.
```bash
cd frontend
npm ci
npm run dev
```

Open `/demo` on the Vite server to use the sample workspace without a backend. To run the browser suite, build with `npm run build`, install Chromium with `npx playwright install chromium`, then run `npm test`.

## Test the gateway

The [walkthrough](../demo/simulate.ts) creates two agents, writes audit records and acts as the reviewer. Use a disposable database. Supply a signed-in test session to the process as `ADMIN_TOKEN`. Keep the session out of source control and shell history. The default endpoint is `http://localhost:5173`. To use a local backend directly, set `API_URL=http://127.0.0.1:3001`.

```sh
cd backend
npm run demo
```

The walkthrough checks an allowed read, a denied sandbox deletion, role restrictions, one-time deployment approval, a repeated claim and suspension. It reports gateway and round-trip times separately. No tool is executed.

The optional [seed script](../backend/prisma/seed.ts) **deletes all agents, approvals, policies and audit records** before creating two sample agents. It accepts only a loopback PostgreSQL URL outside production. Use it only on a disposable local database. The walkthrough, public demo and Python example do not require seeding.

## Python checks

From the repository root, run `python -m unittest discover -s sdk/python -v`. The integration tests require a disposable local gateway, `AGENTGUARD_TEST_URL` and an administrator session in `AGENTGUARD_TEST_ADMIN`. Without the URL, only the offline tests run.

To measure local round-trip latency, set `AGENTGUARD_URL` and `AGENTGUARD_API_KEY` for a local active agent and run `python sdk/python/benchmark.py`. Five warm-up checks and 100 measured checks create 105 audit entries.

## Testing the Gateway via cURL

Use locally registered test agents and keep their keys out of shell history.

**Read tool with a reader key**
```bash
curl -X POST http://localhost:5173/api/gateway/check \
  -H "X-API-Key: YOUR_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"tool": "read_logs"}'
```

**Deployment request with a deployer key**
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

**Upgrading from the previous policy** requires applying the included Prisma migration before starting the new API. Old pending requests appear as expired and must be submitted again. Read permissions now use the [explicit tool list](../policies/base.rego). Deployments require exactly the service and branch shown above, with `catalog` also supported. Deletion requests accept only `{"repository":"sandbox"}` and require human approval.

---

## Modifying Policies

Policies are written in [Rego](https://www.openpolicyagent.org/docs/latest/policy-language/).

1. Edit `policies/base.rego`.
2. Recompile the policy to WebAssembly with the `opa` CLI installed.
   ```bash
   cd policies
   bash build.sh
   ```
3. Restart the backend and rebuild the frontend so the public demo and the gateway use the same policy.

The OPA CLI is only needed when rebuilding the policy. Commit the updated `base.rego` and `out/policy.wasm` together. The backend and demo use the same compiled file.

## Render and Neon PostgreSQL

In production, set `NODE_ENV=production`, `FRONTEND_URL`, `ADMIN_EMAILS` and a random `JWT_SECRET` of at least 32 characters. Use the same OAuth client for `GOOGLE_CLIENT_ID` and the frontend build variable `VITE_GOOGLE_CLIENT_ID`. Local runs with a missing or placeholder signing secret use an ephemeral key and sessions expire on restart.

The Render backend uses a private `DATABASE_URL` environment variable. Use a dedicated PostgreSQL database with TLS. A direct Neon connection works for the Prisma migration and the long-running service. Keep its URL out of the frontend and source control. Set `REDIS_URL` to the internal Render Key Value address.

Set `FRONTEND_URL` on the backend to the public dashboard origin and `VITE_API_URL` on the static site to the public API origin without `/api`. Rebuild the static site after changing a Vite variable. Register the dashboard origin with Google. Configure a rewrite from `/*` to `/index.html` for React routes.

The backend build uses `npm ci --include=dev && npx prisma generate && npm run build` in `backend`. Start with `npm run prisma:deploy && node dist/index.js`. Use `/api/health` to confirm the running revision and database connectivity. Never run the destructive demo seed against a live database.
