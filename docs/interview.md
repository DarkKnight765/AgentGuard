# AgentGuard in one minute

> I built a permission gateway for AI agents. Imagine a release assistant asking to deploy the checkout service. A read can go through immediately. A deployment from a feature branch is blocked. A deployment from main waits for a person. Before the Python client runs the function, the gateway checks the agent's current permissions and makes sure the approval is still valid and unused.

## Show it in an interview

1. Open the [playground](https://agentguard-frontend-1zpy.onrender.com/demo/check). Choose **Release Pilot** and **deploy_production**. Compare **feature** with **main**.
2. Open **Review request** and check the branch and service. Approve it and look up the original event in **Audit log**. The public demo evaluates the real compiled rules on sample data in the browser.
3. To demonstrate a real client waiting, use the [Python example](../sdk/python/example.py) and the signed-in console on the same backend. The example prints a message. It cannot deploy anything.

## Follow one request through the code

| Step | What happens | Where to look |
| --- | --- | --- |
| Check | The app sends its agent key, tool and arguments. The server looks up the agent and checks for suspension. | [Gateway](../backend/src/routes/gateway.ts) |
| Decide | The policy reads the role, tool, service and branch. The server stores the decision and a filtered preview. | [Rego rules](../policies/base.rego) and [preview](../backend/src/services/requests.ts) |
| Review | An administrator can approve or deny a pending request. The five-minute deadline starts when the agent asks. | [Approval route](../backend/src/routes/approvals.ts) |
| Claim | While waiting, the Python client asks for the decision every two seconds. Only the same agent with the same tool and arguments can claim it. | [Python client](../sdk/python/agentguard.py) |
| Run | The client calls a registered function only on an explicit allow. It stops waiting after two minutes by default. | [Example](../sdk/python/example.py) |

## Questions worth practicing

**Why do you need both Redis and PostgreSQL?** PostgreSQL keeps the durable agent records, approvals and history. Redis caches suspension status and counts daily checks. This implementation still looks up the agent in PostgreSQL on each authenticated request. Redis is an additional check.

**Why check again after approval?** The agent might have been suspended, the role might have changed, or the client might ask to deploy a different service. A fingerprint of the original tool and arguments binds the approval to the reviewed request. The audit preview deliberately omits unknown data, so it would be a poor way to compare requests.

**What if two callers race?** The database writes the claim time only if that field is still empty. In a [test with four concurrent callers](../sdk/python/test_workflow.py), one received permission and three were denied. A claim proves permission was issued. If a client crashes after claiming, the tool may never run.

**Where is the trust boundary?** The application must keep tool credentials and the registry of functions away from the model. The client enforces the decision only for calls routed through it. The gateway cannot stop an application that skips the client and already holds the credentials.

## What the timing result means

Run `python sdk/python/benchmark.py` with an active local test agent and the same environment as the example. This writes 105 audit records. The script skips five warm-ups and times 100 sequential allowed reads over loopback, including a new HTTP connection, authentication, the policy decision and the audit write.

One Windows run with Node 22 and Python 3.13 on the host and PostgreSQL 16 and Redis 7 in Docker measured a median of **10.38 ms**, **p95 of 30.99 ms** and **p99 of 33.83 ms**. In that run, 95 of the 100 measured checks finished in about 31 ms or less. These numbers describe a local single-client test. Production latency and concurrent throughput need separate measurements.
