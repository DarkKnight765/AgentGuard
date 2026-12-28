import { initPolicyEngine, evaluatePolicy, toDecision } from '../services/policyEngine';
import { argumentPreview, displayApproval, requestHash } from '../services/requests';

beforeAll(async () => { await initPolicyEngine(); });

function decide(role: string, tool: string, args: Record<string, unknown> = {}) {
  return toDecision(evaluatePolicy({ role, tool, args }));
}

const deploy = { service: 'checkout', branch: 'main' };
const sandbox = { repository: 'sandbox' };

test.each(['reader', 'deployer'])('%s can use only explicitly listed read tools', role => {
  for (const tool of ['read_repository', 'get_file', 'get_metrics', 'get_config', 'read_logs']) {
    expect(decide(role, tool)).toBe('allow');
  }
  for (const tool of ['read_unknown', 'get_new_tool', 'write_repository', '']) {
    expect(decide(role, tool)).toBe('deny');
  }
});

test.each(['reader', 'deployer'])('%s can only request deletion of the sandbox', role => {
  expect(decide(role, 'delete_repository', sandbox)).toBe('needs_approval');
  expect(decide(role, 'delete_repository', { repository: 'production' })).toBe('deny');
  expect(decide(role, 'delete_repository', { ...sandbox, force: true })).toBe('deny');
  expect(decide(role, 'delete_repository')).toBe('deny');
});

test('an unknown role has no permissions', () => {
  expect(decide('unknown', 'get_file')).toBe('deny');
  expect(decide('unknown', 'delete_repository', sandbox)).toBe('deny');
  expect(decide('unknown', 'deploy_production', deploy)).toBe('deny');
});

test.each(['checkout', 'catalog'])('only deployers may request %s from main', service => {
  const args = { ...deploy, service };
  expect(decide('deployer', 'deploy_production', args)).toBe('needs_approval');
  expect(decide('reader', 'deploy_production', args)).toBe('deny');
});

test.each([
  {}, { branch: 'main' }, { ...deploy, branch: 'feature' }, { ...deploy, service: 'other' },
  { ...deploy, force: true }, { ...deploy, branch: ['main'] },
])('missing, modified or extra deployment fields are denied: %j', args => {
  expect(decide('deployer', 'deploy_production', args)).toBe('deny');
});

test('the audit preview only preserves known public labels', () => {
  expect(JSON.parse(argumentPreview({
    ...deploy, apiKey: 'private', headers: [{ password: 'secret' }], repository: 'private',
  }))).toEqual({ ...deploy, other: '[redacted]' });
  expect(argumentPreview({ secret: 'x'.repeat(10000) })).toBe('{"other":"[redacted]"}');
  expect(argumentPreview({})).toBe('{}');
});

test('approval identity covers the tool and values regardless of key order', () => {
  const expected = requestHash('deploy_production', deploy);
  expect(requestHash('deploy_production', { branch: 'main', service: 'checkout' })).toBe(expected);
  expect(requestHash('deploy_production', { ...deploy, service: 'catalog' })).not.toBe(expected);
  expect(requestHash('delete_repository', deploy)).not.toBe(expected);
});

test('expired requests leave the queue without rewriting previous decisions', () => {
  const pending = { status: 'pending', expiresAt: new Date(0) };
  expect(displayApproval(pending).status).toBe('expired');
  expect(displayApproval({ ...pending, expiresAt: null }).status).toBe('expired');
  expect(displayApproval({ ...pending, status: 'approved' }).status).toBe('approved');
});
