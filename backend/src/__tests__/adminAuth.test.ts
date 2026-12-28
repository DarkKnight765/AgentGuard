import http from 'http';
import { AddressInfo } from 'net';

process.env.ADMIN_EMAILS = 'owner@example.test';
process.env.FRONTEND_URL = 'http://localhost:5173';

jest.mock('../lib/prisma', () => ({
  $queryRaw: jest.fn().mockResolvedValue([]),
  agent: {
    findMany: jest.fn().mockResolvedValue([]),
    findFirst: jest.fn(),
    findUnique: jest.fn().mockResolvedValueOnce({ id: 'new' }),
  },
  policy: { findFirst: jest.fn().mockResolvedValue(null) },
}));
jest.mock('../lib/redis', () => ({ status: 'ready', ping: jest.fn() }));
jest.mock('google-auth-library', () => ({
  OAuth2Client: class {
    async verifyIdToken({ idToken }: { idToken: string }) {
      return { getPayload: () => ({
        sub: 'test-user',
        email: idToken === 'other' ? 'other@example.test' : 'owner@example.test',
        email_verified: idToken !== 'unverified',
      }) };
    }
  },
}));

import { app } from '../index';
import redis from '../lib/redis';

let server: http.Server;
let root: string;

beforeAll(async () => {
  server = http.createServer(app);
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  root = 'http://127.0.0.1:' + (server.address() as AddressInfo).port + '/api';
});

afterAll(async () => {
  await new Promise<void>(resolve => server.close(() => resolve()));
});

function login(credential: string) {
  return fetch(root + '/auth/google/callback', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ credential }),
  });
}

test.each(['/agents', '/audit', '/audit/summary', '/approvals', '/policies/demo', '/auth/me'])(
  '%s requires a session', async route => {
    expect((await fetch(root + route)).status).toBe(401);
  },
);

test('only verified allowed accounts receive sessions', async () => {
  expect((await login('other')).status).toBe(403);
  expect((await login('unverified')).status).toBe(403);
  const response = await login('owner');
  expect(response.status).toBe(200);
  const { token } = await response.json() as { token: string };
  const cookie = response.headers.get('set-cookie')!.split(';')[0];
  for (const headers of [{ cookie }, { Authorization: 'Bearer ' + token }] as Record<string, string>[]) {
    expect((await fetch(root + '/agents', { headers })).status).toBe(200);
  }
});

test('health reflects the backing services', async () => {
  expect((await fetch(root + '/health')).status).toBe(200);
  (redis.ping as jest.Mock).mockRejectedValueOnce(new Error('offline'));
  expect((await fetch(root + '/health')).status).toBe(503);
});

test('audit summary restricts periods and returns all buckets when there are no calls', async () => {
  const { token } = await (await login('owner')).json() as { token: string };
  const headers = { Authorization: 'Bearer ' + token };
  const path = root + '/audit/summary?period=';
  expect((await fetch(path + 'all', { headers })).status).toBe(400);
  for (const [period, size] of [['24h', 24], ['7d', 7]] as const) {
    const response = await fetch(path + period, { headers });
    const buckets = await response.json() as unknown[];
    expect(buckets).toHaveLength(size);
    expect(buckets[0]).toMatchObject({ allow: 0, deny: 0, needs_approval: 0, latency: 0 });
  }
});

test('new agents show the base policy and missing agents return 404', async () => {
  const { token } = await (await login('owner')).json() as { token: string };
  const headers = { Authorization: 'Bearer ' + token };
  const policy = await fetch(root + '/policies/new', { headers });
  expect(policy.status).toBe(200);
  expect(await policy.json()).toMatchObject({ regoSource: expect.stringContaining('allow if') });
  expect((await fetch(root + '/policies/missing', { headers })).status).toBe(404);
});

test('only configured browser origins are accepted', async () => {
  const headers = { Origin: 'https://unconfigured.example.test' };
  expect((await fetch(root + '/health', { headers })).status).toBe(403);
});
