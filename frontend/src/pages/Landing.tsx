import { useState } from 'react'
import {
  ArrowRight,
  ArrowUpRight,
  FileCheck2,
  ScanLine,
  ShieldCheck,
  Waypoints,
  Menu,
  X,
  History,
} from 'lucide-react'
import { MarkGithubIcon } from '@primer/octicons-react'
import { Link } from 'react-router-dom'
import { Brand, Theme, source } from '../components/Brand'
import { GatewayArt } from '../components/GatewayArt'
import { Button } from '../components/ui/button'
import './landing.css'

const features = [
  [
    ShieldCheck,
    'Policy enforcement',
    'Check tool calls against role-based rules before granting access.',
    '/demo/agents',
  ],
  [
    FileCheck2,
    'Human approvals',
    'Review sensitive requests and decide which ones can proceed.',
    '/demo/approvals',
  ],
  [
    History,
    'Audit trail',
    'Trace each decision back to the agent, tool, and time of the request.',
    '/demo/activity',
  ],
] as const
const examples = [
  ['read_repository', 'Allowed', 'This agent can read repository data under its deployer role.'],
  [
    'deploy_production',
    'Needs approval',
    'An administrator must review this deployment before it proceeds.',
  ],
  [
    'write_repository',
    'Denied',
    'The policy gives this agent no permission to write to a repository.',
  ],
]
export function Landing() {
  const [expanded, toggle] = useState(false)
  const [selected, select] = useState(1)
  return (
    <div className="site">
      <header>
        <div className="wrap topbar">
          <Brand />
          <nav
            className={expanded ? 'open' : ''}
            aria-label="Main navigation"
            onClick={() => toggle(false)}
          >
            <a href="#platform">Platform</a>
            <a href="#workflow">How it works</a>
            <a href={source + '#readme'}>
              Docs <ArrowUpRight size={14} />
            </a>
          </nav>
          <div className="flex items-center gap-2 sm:gap-5">
            <Theme />
            <Button asChild className="ink-btn">
              <Link to="/overview">
                Sign in <ArrowRight />
              </Link>
            </Button>
            <button
              aria-label="Toggle menu"
              aria-expanded={expanded}
              className="md:hidden"
              onClick={() => toggle(!expanded)}
            >
              {expanded ? <X /> : <Menu />}
            </button>
          </div>
        </div>
      </header>
      <main>
        <section className="hero">
          <div className="wrap">
            <div className="headline">
              <div className="eyebrow">
                <Waypoints size={16} /> AI agent governance
              </div>
              <h1>
                Guardrails for
                <br />
                <span>AI agents.</span>
              </h1>
              <p>
                Control which tools your agents can use, require approval for sensitive actions, and
                track every decision.
              </p>
              <div className="cta">
                <Button asChild>
                  <Link to="/demo">
                    Explore demo <ArrowRight />
                  </Link>
                </Button>
                <Button asChild variant="outline">
                  <a href={source} target="_blank" rel="noreferrer">
                    <MarkGithubIcon />
                    View on GitHub
                  </a>
                </Button>
              </div>
            </div>
            <div className="art">
              <GatewayArt />
            </div>
          </div>
        </section>
        <section id="platform" className="features wrap" aria-label="Platform features">
          {features.map(([Icon, title, description, url]) => (
            <Link key={title} to={url}>
              <div className="feature-icon">
                <Icon size={23} />
              </div>
              <h2>
                {title}
                <ArrowUpRight size={16} />
              </h2>
              <p>{description}</p>
            </Link>
          ))}
        </section>
        <section id="workflow" className="workflow wrap">
          <div>
            <div className="eyebrow">
              <ScanLine size={16} />
              How it works
            </div>
            <h2>One check before each tool call.</h2>
            <p>
              An agent submits a request to the gateway. AgentGuard checks its permissions with Open
              Policy Agent and records the decision. Your application enforces the result.
            </p>
            <Link className="text-link" to="/demo/check">
              Try the policy playground <ArrowRight size={16} />
            </Link>
          </div>
          <div className="example panel">
            <strong>Example requests</strong>
            <span>Deployer role</span>
            {examples.map(([tool, decision], i) => (
              <button key={tool} aria-pressed={selected === i} onClick={() => select(i)}>
                <code>{tool}</code>
                <b className={['allow', 'needs_approval', 'deny'][i]}>{decision}</b>
              </button>
            ))}
            <p aria-live="polite">{examples[selected][2]}</p>
          </div>
        </section>
      </main>
      <footer className="wrap">
        <Brand />
        <Link to="/demo">Demo</Link>
        <a href={source}>GitHub</a>
        <a href={source + '/blob/master/policies/base.rego'}>Policy source</a>
        <Link to="/overview">Admin sign in</Link>
      </footer>
    </div>
  )
}
