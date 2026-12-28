import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts'
import { ArrowRight, Bot, ShieldBan, Activity, Timer, FlaskConical, Inbox } from 'lucide-react'
import { Button } from '../components/ui/button'
import { Avatar, Empty, Failed, Heading, Loading, useAgents } from '../components/Common'
import { since, useWorkspace } from '../lib/workspace'
import type { Period } from '../lib/api'
import { Events } from './Events'

export default function Overview() {
  const { api, base, demo } = useWorkspace()
  const [period, select] = useState<Period>('24h')
  const stats = useQuery({
    queryKey: ['data', 'summary', period],
    queryFn: () => api.summary(period),
  })
  const pending = useQuery({
    queryKey: ['data', 'approvals', 'pending'],
    queryFn: () => api.approvals('pending'),
  })
  const agents = useAgents()
  const series = (stats.data || []).map((b) => ({
    ...b,
    label: new Date(b.time).toLocaleString(
      'en-US',
      period === '24h'
        ? { hour: 'numeric', hour12: true, timeZone: 'UTC' }
        : { weekday: 'short', timeZone: 'UTC' },
    ),
  }))
  const count = series.reduce((n, b) => n + b.allow + b.needs_approval + b.deny, 0)
  const denied = series.reduce((n, b) => n + b.deny, 0)
  const latency = series.reduce((n, b) => n + b.latency, 0)
  const active = agents.data?.filter((a) => a.status === 'active').length
  const metrics = [
    ['Tool calls', stats.data ? count.toLocaleString() : '—', Activity],
    ['Active agents', active ?? '—', Bot],
    ['Denied calls', stats.data ? denied.toLocaleString() : '—', ShieldBan],
    ['Avg. latency', count ? (latency / count).toFixed(1) : '—', Timer],
  ] as const
  const seriesKeys = [
    ['allow', 'Allowed', '#20af88'],
    ['deny', 'Denied', '#f45e42'],
    ['needs_approval', 'Needs approval', '#e9a231'],
  ] as const
  return (
    <>
      <Heading
        title="Overview"
        subtitle={
          demo
            ? 'Explore sample traffic and run policy checks in your browser.'
            : 'Monitor tool access and review requests across your agents.'
        }
      >
        <Button asChild>
          <Link to={base + '/check'}>
            <FlaskConical />
            Test policy
          </Link>
        </Button>
      </Heading>
      <div className="kpis">
        {metrics.map(([label, value, Icon], i) => (
          <article key={label} className={'panel metric color-' + i}>
            <div>
              <span>{label}</span>
              <Icon size={18} />
            </div>
            <b>
              {value}
              {i === 3 && count > 0 && <small> ms</small>}
              {i === 1 && agents.data && <small> / {agents.data.length}</small>}
            </b>
          </article>
        ))}
      </div>
      <div className="charts">
        <section className="panel chart">
          <div className="section-title">
            <h2>
              Tool activity <small className="font-normal text-xs text-muted-foreground">UTC</small>
            </h2>
            <div className="period">
              <button aria-pressed={period === '24h'} onClick={() => select('24h')}>
                24h
              </button>
              <button aria-pressed={period === '7d'} onClick={() => select('7d')}>
                7d
              </button>
            </div>
          </div>
          <div className="legend">
            {seriesKeys.map(([field, title]) => (
              <span key={field} className={field}>
                {title}
              </span>
            ))}
          </div>
          {stats.isError ? (
            <Failed retry={stats.refetch} />
          ) : stats.isPending ? (
            <Loading />
          ) : !count ? (
            <Empty>No activity in this period.</Empty>
          ) : (
            <div className="plot">
              <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                <AreaChart data={series} margin={{ top: 12, left: -24, right: 17, bottom: 1 }}>
                  <defs>
                    {seriesKeys.map(([field, , color]) => (
                      <linearGradient id={field} key={field} x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor={color} stopOpacity=".26" />
                        <stop offset="100%" stopColor={color} stopOpacity=".02" />
                      </linearGradient>
                    ))}
                  </defs>
                  <CartesianGrid vertical={false} stroke="var(--line)" strokeDasharray="3 4" />
                  <XAxis
                    dataKey="label"
                    minTickGap={20}
                    tickMargin={10}
                    tickLine={false}
                    axisLine={false}
                    tick={{ fontSize: 11, fill: 'var(--soft)' }}
                  />
                  <YAxis
                    allowDecimals={false}
                    axisLine={false}
                    tickLine={false}
                    tick={{ fontSize: 11, fill: 'var(--soft)' }}
                  />
                  <Tooltip
                    content={({ active, payload }) =>
                      active && payload?.length ? (
                        <div className="tip panel">
                          <strong>{payload[0].payload.label}</strong>
                          {payload.map((item) => (
                            <div key={String(item.name)}>
                              {item.name} · {item.value}
                            </div>
                          ))}
                        </div>
                      ) : null
                    }
                  />
                  {seriesKeys.map(([key, name, color]) => (
                    <Area
                      key={key}
                      name={name}
                      dataKey={key}
                      type="monotone"
                      stroke={color}
                      fill={'url(#' + key + ')'}
                      strokeWidth={2.2}
                      isAnimationActive={false}
                    />
                  ))}
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>
        <section className="panel inbox">
          <div className="section-title">
            <h2>Pending approvals</h2>
            <Inbox size={18} />
          </div>
          {pending.isPending ? (
            <Loading />
          ) : pending.isError ? (
            <Failed retry={pending.refetch} />
          ) : pending.data.length ? (
            pending.data.slice(0, 3).map((a) => (
              <Link key={a.id} className="preview-request" to={base + '/approvals?request=' + a.id}>
                <Avatar name={a.auditLog.agent.name} />
                <div className="min-w-0">
                  <strong className="truncate block">{a.auditLog.agent.name}</strong>
                  <code className="truncate block">{a.auditLog.tool}</code>
                </div>
                <span>{since(a.createdAt)}</span>
              </Link>
            ))
          ) : (
            <Empty>No pending requests.</Empty>
          )}
          <Link to={base + '/approvals'} className="text-link">
            View queue {pending.data?.length ? '(' + pending.data.length + ')' : ''}
            <ArrowRight size={15} />
          </Link>
        </section>
      </div>
      <Events compact />
    </>
  )
}
