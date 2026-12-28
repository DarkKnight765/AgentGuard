import prisma from '../lib/prisma';
import redis from '../lib/redis';
import { getAgentStatus, incrementCallCounter } from '../services/redisCache';

jest.mock('../lib/prisma', () => ({ agent: { findUniqueOrThrow: jest.fn() } }));
jest.mock('../lib/redis', () => ({
  get: jest.fn(), set: jest.fn(), incr: jest.fn(), expire: jest.fn(),
}));

beforeEach(() => jest.resetAllMocks());

test('a cached suspension needs no additional lookup', async () => {
  (redis.get as jest.Mock).mockResolvedValue('suspended');
  expect(await getAgentStatus('a')).toBe('suspended');
  expect(prisma.agent.findUniqueOrThrow).not.toHaveBeenCalled();
});

test('a cache miss cannot overwrite a suspension that arrived during the lookup', async () => {
  (redis.get as jest.Mock).mockResolvedValueOnce(null).mockResolvedValueOnce('suspended');
  (prisma.agent.findUniqueOrThrow as jest.Mock).mockResolvedValue({ status: 'active' });
  (redis.set as jest.Mock).mockResolvedValue(null);
  expect(await getAgentStatus('a')).toBe('suspended');
  expect(redis.set).toHaveBeenCalledWith('agent:a:status', 'active', 'NX');
});

test('the daily counter expires 48 hours after the first call', async () => {
  (redis.incr as jest.Mock).mockResolvedValueOnce(1).mockResolvedValueOnce(2);
  await incrementCallCounter('a');
  await incrementCallCounter('a');
  expect(redis.expire).toHaveBeenCalledTimes(1);
  expect(redis.expire).toHaveBeenCalledWith(expect.stringMatching(/^agent:a:calls:/), 172800);
});
