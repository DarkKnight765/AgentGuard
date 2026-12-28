import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { loadPolicy, type LoadedPolicy } from '@open-policy-agent/opa-wasm';

let policy: LoadedPolicy | undefined;

export interface PolicyInput {
  role: string;
  tool: string;
  args?: Record<string, unknown>;
}

export interface PolicyResult {
  allow: boolean;
  needs_approval: boolean;
}

// Load the same two named rules used by the browser playground.
export async function initPolicyEngine(wasmPath?: string): Promise<void> {
  const file = wasmPath || process.env.POLICY_WASM_PATH ||
    path.resolve(__dirname, '../../../policies/out/policy.wasm');
  const loaded = await loadPolicy(await readFile(file));
  for (const rule of ['agentguard/allow', 'agentguard/needs_approval']) {
    if (!Object.hasOwn(loaded.entrypoints, rule)) {
      throw new Error(`Missing policy rule ${rule}. Run policies/build.sh to rebuild.`);
    }
  }
  policy = loaded;
}

export function evaluatePolicy(input: PolicyInput): PolicyResult {
  if (!policy) throw new Error('Policy engine not initialized');
  return {
    allow: policy.evaluate(input, 'agentguard/allow')[0]?.result === true,
    needs_approval: policy.evaluate(input, 'agentguard/needs_approval')[0]?.result === true,
  };
}

export function toDecision(result: PolicyResult): 'allow' | 'deny' | 'needs_approval' {
  if (result.allow) return 'allow';
  return result.needs_approval ? 'needs_approval' : 'deny';
}
