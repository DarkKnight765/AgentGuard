# AgentGuard

AgentGuard controls which tools an AI agent can use. A release assistant can read logs immediately, must get human approval to deploy from `main`, and cannot deploy from a feature branch. Your application asks AgentGuard for permission before it runs the tool.

[**Try the demo**](https://agentguard-frontend-1zpy.onrender.com/demo) · [Open the dashboard](https://agentguard-frontend-1zpy.onrender.com/) · [Run locally](#getting-started-docker-compose) · [API health](https://agentguard-3pmg.onrender.com/api/health)

![AgentGuard dashboard showing sample traffic, pending approvals and recent audit events](docs/workspace.png)

## Try a deployment

Open the [policy playground](https://agentguard-frontend-1zpy.onrender.com/demo/check) and select **Release Pilot**. Choose `deploy_production` and the `checkout` service. Click **Check policy** with the branch set to `feature`, then switch to `main` and try again.

| Request | Decision | What happens next |
| --- | --- | --- |
| `read_repository` | Allow | The application can run the function. |
| Deploy `checkout` from `feature` | Deny | The request stops before it reaches a reviewer. |
| Deploy `checkout` from `main` | Needs approval | A reviewer can inspect the service and branch. |

Select **Review request**, approve the deployment, then open **Audit log** to see the original decision alongside the review.

The demo runs the same compiled policy as the API using sample agents in your browser. It needs no account, runs no deployment and resets when you reload the page.

## Features

- **Role-based permissions.** The [default policy](policies/base.rego) covers **10 tools**. Readers and deployers can use eight read tools and request approval to delete the `sandbox` repository. Only deployers can request production deployments for `checkout` or `catalog`.
- **Agent suspension.** Suspend an agent from the dashboard to block new requests, including reads. Resume it later without losing its history.
- **One-time approvals.** An approval is valid for the original agent, tool and arguments. The client has **five minutes from submission** to claim it once.
- **Live dashboard.** Follow requests and reviews as they arrive. Compare activity over 24 hours or seven days and filter the audit log by agent, tool or decision.
- **Python SDK.** Register the functions an agent may request. The client waits for approval when needed and stops on denial, timeout or error.

## How it works

```mermaid
flowchart TD
  A["Python application"] --> B["Gateway checks the agent and evaluates the policy"]
  B --> C["Record the decision in PostgreSQL"]
  C -->|Allow| D["Application runs the registered function"]
  C -->|Deny| E["Stop"]
  C -->|Needs approval| F["Administrator reviews the request"]
  F -->|Denied| E
  F -->|Approved| G["Client claims the original request"]
  G -->|Valid and unused| D
  G -->|Expired, changed or already used| E
```

The [gateway](backend/src/routes/gateway.ts) identifies the agent by its API key, checks its status and evaluates the [compiled Rego policy](backend/src/services/policyEngine.ts). PostgreSQL stores the decision and any pending approval. Redis caches the agent’s status. Socket.IO tells the dashboard when records change.

When an [administrator approves](backend/src/routes/approvals.ts), the [Python client](sdk/python/agentguard.py) must still claim that approval. The gateway checks permissions again and marks the approval used in one database update. If two callers try at once, only one can succeed.

**Keep tool credentials in your application.** AgentGuard can only control calls routed through the gateway. The audit log keeps selected service, branch and repository labels and redacts other argument fields. Keep secrets out of tool names and arguments.

## Tech stack

| Layer | Technologies |
| --- | --- |
| Dashboard | React, TypeScript, Vite, Tailwind CSS, shadcn/ui, TanStack Query, Recharts |
| API and live updates | Node.js, Express, TypeScript, Zod, Socket.IO |
| Policy and client | Open Policy Agent (OPA), Rego, WebAssembly, Python |
| Storage | PostgreSQL on Neon, Prisma, Redis |
| Authentication | Google sign-in for administrators, API keys for agents |
| Hosting | Render, Docker Compose for local development |

## Getting Started (Docker Compose)

1. In a fresh checkout, copy [`.env.example`](.env.example) to `.env`. Set `GOOGLE_CLIENT_ID` and register `http://localhost:5173` as an allowed JavaScript origin for that OAuth client. Set `ADMIN_EMAILS` to the comma-separated list of verified accounts that can sign in.
2. Start Docker with Linux containers and run these commands from the repository root.

   ```sh
   docker compose up -d --build --wait
   docker compose ps
   ```

3. Open [the dashboard](http://localhost:5173), sign in with Google and check [API health](http://localhost:5173/api/health) to confirm PostgreSQL and Redis are available.

Docker Compose starts PostgreSQL, Redis, the Node.js API and the React dashboard served by Nginx. The API applies database migrations on startup. If port 3001 is unavailable, set `PORT=3101` in `.env`. The dashboard URL stays the same. Use `docker compose down` to stop the services and keep the data.

## Creating Your First Agent

1. Open **Agents → Register agent**. Enter a name and owner, choose `deployer` and select **Create agent**.
2. Save the API key privately. The dashboard shows it once and the database stores only its SHA-256 hash.
3. Optionally, try **Check policy** before closing the dialog. This records a real request and may create an approval. It never runs the tool.

## Run the Python example

With Python 3.10+ and the local API running, set `AGENTGUARD_API_KEY` to the deployer’s key in your environment. The [example](sdk/python/example.py) uses `http://127.0.0.1:3001` by default. Set `AGENTGUARD_URL` if you changed the API port.

```sh
python sdk/python/example.py
```

Open **Approvals** in the signed-in dashboard and approve the new request within the client’s default two-minute wait. After a successful claim, the example prints the following message.

```text
Simulation only. Would deploy checkout from main.
```

Run the example again and deny the request to see the client block the function. The public demo uses its own sample queue.

To use the SDK in another project, run `python -m pip install ./sdk/python` from this repository. The [development guide](docs/development.md) covers native setup, API examples, policy changes and Render deployment.
