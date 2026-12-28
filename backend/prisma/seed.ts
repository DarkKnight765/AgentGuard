import crypto from 'crypto';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

/**
 * Generate an API key and its SHA-256 hash.
 */
function generateApiKey(): { plaintext: string; hash: string } {
  const plaintext = crypto.randomBytes(32).toString('hex');
  const hash = crypto.createHash('sha256').update(plaintext).digest('hex');
  return { plaintext, hash };
}

async function seed() {
  console.log('🌱 Seeding AgentGuard database...\n');

  // Clean existing data
  await prisma.approval.deleteMany();
  await prisma.auditLog.deleteMany();
  await prisma.policy.deleteMany();
  await prisma.agent.deleteMany();

  // ── ResearchAgent (reader) ──────────────────────────────────

  const researchKey = generateApiKey();
  const researchAgent = await prisma.agent.create({
    data: {
      name: 'ResearchAgent',
      owner: 'research-team',
      role: 'reader',
      apiKeyHash: researchKey.hash,
    },
  });

  // ── DeploymentAgent (deployer) ──────────────────────────────

  const deployKey = generateApiKey();
  const deployAgent = await prisma.agent.create({
    data: {
      name: 'DeploymentAgent',
      owner: 'platform-team',
      role: 'deployer',
      apiKeyHash: deployKey.hash,
    },
  });

  // ── Print results ───────────────────────────────────────────

  console.log('✅ Agents created:\n');

  console.log(`  📋 ResearchAgent (reader)`);
  console.log(`     ID:      ${researchAgent.id}`);
  console.log(`     API Key: ${researchKey.plaintext}`);
  console.log();

  console.log(`  📋 DeploymentAgent (deployer)`);
  console.log(`     ID:      ${deployAgent.id}`);
  console.log(`     API Key: ${deployKey.plaintext}`);
  console.log();

  console.log('⚠️  Save these API keys — they cannot be recovered after this.\n');
}

seed()
  .catch((err) => {
    console.error('❌ Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
