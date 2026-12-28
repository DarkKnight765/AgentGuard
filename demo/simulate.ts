/** Run the eight-step walkthrough against a test gateway. No tool runs. */
import assert from 'node:assert/strict';

const origin = (process.env.API_URL || 'http://localhost:5173').trim().replace(/\/+$/, '');
const api = origin.endsWith('/api') ? origin : origin + '/api';

type Agent = { id: string; apiKey: string; role: string };
type Decision = { decision: string; latencyMs: number; approvalId?: string; reason?: string };

async function request<T>(path: string, data: object, agent?: Agent, method = 'POST'): Promise<T> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (path.startsWith('/gateway/')) {
    assert(agent?.apiKey, 'A gateway call needs an agent key');
    headers['X-API-Key'] = agent.apiKey;
  } else {
    headers.Authorization = `Bearer ${process.env.ADMIN_TOKEN}`;
  }
  const response = await fetch(api + path, { method, headers, body: JSON.stringify(data) });
  if (!response.ok) throw new Error(`${method} ${path} failed with HTTP ${response.status}`);
  return response.json() as Promise<T>;
}

async function register(name: string, owner: string, role: string) {
  const agent = await request<Agent>('/agents', { name: name + '-' + Date.now(), owner, role });
  assert(agent.id && agent.apiKey, 'Registration did not return an ID and key');
  assert.equal(agent.role, role);
  return agent;
}

async function review(agent: Agent, action: object, decision: 'approve' | 'deny') {
  const ticket = await request<Decision>('/gateway/check', action, agent);
  assert.equal(ticket.decision, 'needs_approval');
  assert(ticket.approvalId, 'Missing approval ID');
  console.log('   The request is waiting for review.');
  const result = await request<{ status: string }>(
    `/approvals/${ticket.approvalId}/decide`, { decision },
  );
  assert.equal(result.status, decision === 'approve' ? 'approved' : 'denied');
  return () => request<Decision>('/gateway/claim', { ...action, approvalId: ticket.approvalId }, agent);
}

async function checkRead(agent: Agent, expected: 'allow' | 'deny') {
  const start = performance.now();
  const result = await request<Decision>('/gateway/check', { tool: 'read_repository' }, agent);
  const elapsed = (performance.now() - start).toFixed(1);
  assert.equal(result.decision, expected);
  if (expected === 'deny') assert.equal(result.reason, 'Agent is suspended');
  console.log(`   ${result.decision} in ${result.latencyMs} ms at the gateway, ${elapsed} ms round trip.`);
}

async function runDemo() {
  assert(process.env.ADMIN_TOKEN, 'Set ADMIN_TOKEN to an administrator session for a test server.');

  console.log('1. Register a reader.');
  const reader = await register('ResearchAgent', 'research-core', 'reader');
  console.log('2. Check an explicitly allowed read tool.');
  await checkRead(reader, 'allow');

  console.log('3. Request deletion of the sandbox repository.');
  const deletion = { tool: 'delete_repository', args: { repository: 'sandbox' } };
  const claimDeletion = await review(reader, deletion, 'deny');
  console.log('4. Verify that the rejected request cannot be claimed.');
  assert.equal((await claimDeletion()).decision, 'deny');

  console.log('5. Register a deployer and confirm the reader cannot deploy.');
  const deployer = await register('DeploymentAgent', 'devops-infra', 'deployer');
  const deploy = { tool: 'deploy_production', args: { service: 'checkout', branch: 'main' } };
  assert.equal((await request<Decision>('/gateway/check', deploy, reader)).decision, 'deny');
  console.log('6. Approve the deployment and claim it exactly once.');
  const claimDeploy = await review(deployer, deploy, 'approve');
  assert.equal((await claimDeploy()).decision, 'allow');
  assert.equal((await claimDeploy()).decision, 'deny');

  console.log('7. Suspend the reader.');
  const updated = await request<{ status: string }>(
    '/agents/' + reader.id, { status: 'suspended' }, undefined, 'PATCH',
  );
  assert.equal(updated.status, 'suspended');
  console.log('8. Verify that the same read tool is immediately denied.');
  await checkRead(reader, 'deny');
  console.log('All eight steps passed. No tools were executed.');
}

runDemo().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
