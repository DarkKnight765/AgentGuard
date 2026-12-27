import { useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { agentsApi, approvalsApi, auditApi, gatewayApi } from '../lib/api';
import type { Agent } from '../lib/api';
import { StatusBadge } from '../components/StatusBadge';
import { useSocket } from '../hooks/useSocket';

function GatewayCheck({ apiKey }: { apiKey: string }) {
  const [tool, setTool] = useState('read_repository');
  const [checking, setChecking] = useState(false);
  const [result, setResult] = useState('');

  const check = async () => {
    setChecking(true);
    setResult('');
    try {
      const { decision, reason } = await gatewayApi.check(apiKey, tool, { simulation: true });
      setResult(reason ? `${decision} · ${reason}` : decision);
    } catch {
      setResult('Gateway check failed. Try again.');
    } finally {
      setChecking(false);
    }
  };

  return (
    <div className="mt-4">
      <p className="mb-2 text-sm text-white/70">
        Check this key against the policy. This logs a request without running the tool.
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <select className="select-dark" aria-label="Tool to check" value={tool} disabled={checking}
          onChange={e => { setTool(e.target.value); setResult(''); }}>
          {['read_repository', 'write_repository', 'delete_repository', 'deploy_production']
            .map(name => <option key={name} value={name}>{name}</option>)}
        </select>
        <button className="btn-secondary px-4 py-2 rounded-xl text-sm" disabled={checking}
          onClick={check}>{checking ? 'Checking…' : 'Check policy'}</button>
        <output className="font-mono text-sm text-orange-300">{result}</output>
      </div>
    </div>
  );
}

export function AgentsList() {
  const queryClient = useQueryClient();
  const [showCreate, setShowCreate] = useState(false);
  const [newAgent, setNewAgent] = useState({ name: '', owner: '', role: 'reader' });
  const [created, setCreated] = useState<{ id: string; name: string; apiKey: string } | null>(null);

  // Real-time updates via WebSocket
  const onAgentStatus = useCallback((data: { agentId: string; status: string }) => {
    queryClient.setQueryData<Agent[]>(['agents'], (old) =>
      old?.map(a => a.id === data.agentId ? { ...a, status: data.status } : a)
    );
  }, [queryClient]);

  const onApprovalNew = useCallback(() => {
    queryClient.invalidateQueries({ queryKey: ['approvals', 'pending'] });
  }, [queryClient]);

  const onApprovalResolved = useCallback(() => {
    queryClient.invalidateQueries({ queryKey: ['approvals', 'pending'] });
  }, [queryClient]);

  const onAuditNew = useCallback(() => {
    queryClient.invalidateQueries({ queryKey: ['audit', 'stats'] });
  }, [queryClient]);

  useSocket({ onAgentStatus, onApprovalNew, onApprovalResolved, onAuditNew });

  // Individual, resilient queries — one slow query will never block rendering the others
  const { data: agents, isLoading: agentsLoading } = useQuery({
    queryKey: ['agents'],
    queryFn: agentsApi.list,
  });

  const { data: pendingApprovals, isLoading: approvalsLoading } = useQuery({
    queryKey: ['approvals', 'pending'],
    queryFn: () => approvalsApi.list('pending'),
  });

  const { data: auditData, isLoading: auditLoading } = useQuery({
    queryKey: ['audit', 'stats'],
    queryFn: () => auditApi.list({ page: 1 }),
  });

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const result = await agentsApi.create(newAgent);
      setCreated(result);
      setNewAgent({ name: '', owner: '', role: 'reader' });
      queryClient.invalidateQueries({ queryKey: ['agents'] });
    } catch (err) {
      console.error('Create failed:', err);
    }
  };

  const toggleStatus = async (agent: Agent) => {
    const newStatus = agent.status === 'active' ? 'suspended' : 'active';
    await agentsApi.update(agent.id, { status: newStatus });
    queryClient.invalidateQueries({ queryKey: ['agents'] });
  };

  const totalCount = agents?.length ?? 0;
  const activeCount = agents?.filter(a => a.status === 'active').length ?? 0;
  const suspendedCount = agents?.filter(a => a.status === 'suspended').length ?? 0;
  const pendingCount = pendingApprovals?.length ?? 0;
  const totalCalls = auditData?.pagination.total ?? 0;

  return (
    <div>
      {/* Header */}
      <div className="flex items-center justify-between mb-10">
        <div>
          <span className="section-label">Operations Console</span>
          <h2 className="text-3xl font-bold text-white tracking-tight mt-1">Registered Agents</h2>
          <p className="text-white/30 text-sm mt-1">Manage agent lifecycle, monitor health, and trigger the emergency kill switch</p>
        </div>
        <button
          onClick={() => { setShowCreate(!showCreate); setCreated(null); }}
          className="btn-primary px-6 py-2.5 rounded-full text-sm"
        >
          {showCreate ? 'Close registration' : '+ Register Agent'}
        </button>
      </div>

      {/* 5-Metric Operations Stats Bar — each card loads independently */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4 mb-8">
        <div className="card card-hover">
          <p className="text-white/30 text-xs font-medium uppercase tracking-wider mb-2">Total Agents</p>
          <p className="stat-number text-white">
            {agentsLoading ? <span className="text-white/20 animate-pulse text-2xl font-normal">...</span> : totalCount}
          </p>
        </div>
        <div className="card card-hover">
          <p className="text-white/30 text-xs font-medium uppercase tracking-wider mb-2">Active</p>
          <p className="stat-number text-emerald-400">
            {agentsLoading ? <span className="text-white/20 animate-pulse text-2xl font-normal">...</span> : activeCount}
          </p>
        </div>
        <div className="card card-hover">
          <p className="text-white/30 text-xs font-medium uppercase tracking-wider mb-2">Suspended</p>
          <p className="stat-number text-red-400">
            {agentsLoading ? <span className="text-white/20 animate-pulse text-2xl font-normal">...</span> : suspendedCount}
          </p>
        </div>
        <div className="card card-hover">
          <p className="text-white/30 text-xs font-medium uppercase tracking-wider mb-2">Pending Approvals</p>
          <p className="stat-number text-amber-400">
            {approvalsLoading ? <span className="text-white/20 animate-pulse text-2xl font-normal">...</span> : pendingCount}
          </p>
        </div>
        <div className="card card-hover">
          <p className="text-white/30 text-xs font-medium uppercase tracking-wider mb-2">Total Interceptions</p>
          <p className="stat-number text-sky-400">
            {auditLoading ? <span className="text-white/20 animate-pulse text-2xl font-normal">...</span> : totalCalls}
          </p>
        </div>
      </div>

      {/* Create form */}
      {showCreate && (
        <div className="card mb-6">
          <h3 className="text-base font-semibold text-white mb-5">Register New Agent</h3>
          <form onSubmit={handleCreate} className="flex flex-col sm:flex-row gap-4 items-stretch sm:items-end">
            <div className="flex-1">
              <label className="block text-[11px] text-white/30 font-medium uppercase tracking-wider mb-2">Name</label>
              <input
                type="text"
                value={newAgent.name}
                onChange={e => setNewAgent({ ...newAgent, name: e.target.value })}
                className="input-dark w-full"
                placeholder="ResearchAgent"
                required
              />
            </div>
            <div className="flex-1">
              <label className="block text-[11px] text-white/30 font-medium uppercase tracking-wider mb-2">Owner</label>
              <input
                type="text"
                value={newAgent.owner}
                onChange={e => setNewAgent({ ...newAgent, owner: e.target.value })}
                className="input-dark w-full"
                placeholder="research-team"
                required
              />
            </div>
            <div>
              <label className="block text-[11px] text-white/30 font-medium uppercase tracking-wider mb-2">Role</label>
              <select
                value={newAgent.role}
                onChange={e => setNewAgent({ ...newAgent, role: e.target.value })}
                className="select-dark"
              >
                <option value="reader">reader</option>
                <option value="deployer">deployer</option>
              </select>
            </div>
            <button type="submit" className="btn-primary px-6 py-2.5 rounded-xl text-sm">
              Create
            </button>
          </form>

          {created && (
            <div className="mt-5 p-4 rounded-xl bg-orange-500/5 border border-orange-500/20">
              <p className="text-orange-400 text-sm font-semibold mb-2">Save the key for {created.name} now. It cannot be recovered.</p>
              <code className="block text-xs text-orange-300/80 break-all font-mono bg-black/40 p-3 rounded-lg">
                {created.apiKey}
              </code>
              <GatewayCheck key={created.id} apiKey={created.apiKey} />
            </div>
          )}
        </div>
      )}

      {/* Agents table */}
      <div className="card p-0 overflow-hidden">
        <table className="table-dark">
          <thead>
            <tr>
              <th>Name</th>
              <th>Owner</th>
              <th>Role</th>
              <th>Status</th>
              <th>Created</th>
              <th className="text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {agentsLoading && (
              <tr><td colSpan={6} className="text-center py-12 text-white/20">Loading agents...</td></tr>
            )}
            {agents?.length === 0 && !agentsLoading && (
              <tr><td colSpan={6} className="text-center py-12 text-white/20">No agents registered yet</td></tr>
            )}
            {agents?.map(agent => (
              <tr key={agent.id}>
                <td>
                  <Link
                    to={`/agents/${agent.id}`}
                    className="font-medium text-white hover:text-emerald-400 transition-colors inline-flex items-center gap-1.5 group"
                  >
                    <span>{agent.name}</span>
                    <span className="text-white/20 group-hover:text-emerald-400 text-xs transition-colors">→</span>
                  </Link>
                </td>
                <td className="text-white/40">{agent.owner}</td>
                <td><StatusBadge status={agent.role} /></td>
                <td><StatusBadge status={agent.status} /></td>
                <td className="text-white/30 text-sm">
                  {new Date(agent.createdAt).toLocaleDateString()}
                </td>
                <td className="text-right space-x-2">
                  <Link
                    to={`/agents/${agent.id}`}
                    className="px-3 py-1.5 rounded-lg text-xs font-medium text-white/60 hover:text-white bg-white/5 hover:bg-white/10 transition-all inline-block"
                  >
                    Details
                  </Link>
                  <button
                    onClick={() => toggleStatus(agent)}
                    className={`px-4 py-1.5 rounded-lg text-xs font-medium transition-all ${
                      agent.status === 'active' ? 'btn-danger' : 'btn-success'
                    }`}
                  >
                    {agent.status === 'active' ? 'Suspend' : 'Activate'}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
