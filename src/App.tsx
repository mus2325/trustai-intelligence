import { useEffect, useRef, useState } from 'react'
import { Badge, Button } from '@fluentui/react-components'
import { ArrowRight, BarChart3, Database, FlaskConical, LayoutDashboard, ListChecks, Map, Menu, ScanSearch, ShieldCheck, X } from 'lucide-react'
import { Link, NavLink, Route, Routes, useLocation } from 'react-router-dom'
import { dataset, type Variant } from './fixtures'
import { defaultPolicy, type Policy } from './metrics'
import { Comparison, Decision, Explorer, Overview, Roadmap } from './views'

import realEvidence from 'virtual:trustai-public-evidence'
import { RealEvaluations } from './RealEvaluations'

const navigation = [
  { path: '/', label: 'Overview', icon: LayoutDashboard },
  { path: '/evaluations', label: 'Evaluations', icon: ListChecks },
  { path: '/failures', label: 'Failure Explorer', icon: ScanSearch },
  { path: '/experiments', label: 'Experiment Comparison', icon: FlaskConical },
  { path: '/roadmap', label: 'Product Roadmap', icon: Map },
  { path: '/release', label: 'Release Decision', icon: ShieldCheck },
  { path: '/real', label: 'Real evaluations', icon: Database },
]

export function App() {
  const location = useLocation()
  const initial = useRef(true)
  const main = useRef<HTMLElement>(null)
  const [expanded, setExpanded] = useState(false)
  const [policy, setPolicy] = useState<Policy>(defaultPolicy)
  const [variant, setVariant] = useState<Variant>('Candidate')
  const real = location.pathname === '/real'
  const page = navigation.find(item => item.path === location.pathname)

  useEffect(() => {
    document.title = `TrustAI | ${page?.label ?? 'Page not found'}`
    if (!initial.current) main.current?.focus()
    initial.current = false
  }, [location.pathname, page?.label])

  return <div className="shell">
    <a href="#main" className="skip" onClick={event => { event.preventDefault(); main.current?.focus() }}>Skip to main content</a>
    <aside className="sidebar">
      <div className="sidebar-top">
        <Link to="/" className="brand" onClick={() => setExpanded(false)}><span className="brand-mark"><ShieldCheck size={23} /></span><span>TrustAI<small>Evaluation workspace</small></span></Link>
        <Button className="nav-toggle" appearance="transparent" aria-label={expanded ? 'Close navigation' : 'Open navigation'} aria-expanded={expanded} aria-controls="workspace-nav" icon={expanded ? <X /> : <Menu />} onClick={() => setExpanded(!expanded)} />
      </div>
      <nav id="workspace-nav" className={expanded ? 'nav expanded' : 'nav'} aria-label="Workspace">
        <span className="nav-heading">Workspace</span>
        {navigation.map(({ path, label, icon: Icon }) => <NavLink key={path} to={path} end onClick={() => setExpanded(false)}><Icon size={18} aria-hidden="true" />{label}</NavLink>)}
      </nav>
      <div className="sidebar-footer"><Database size={17} aria-hidden="true" /><div><strong>{real ? 'Foundry benchmark' : 'Local benchmark'}</strong><small>{real ? 'V2 capture workflow' : `Fixture dataset v${dataset.version}`}</small></div></div>
    </aside>
    <div className="workspace">
      <header className="topbar"><span className="breadcrumb"><BarChart3 size={17} aria-hidden="true" /> Workspace <span aria-hidden="true">/</span> <strong>{page?.label ?? 'Page not found'}</strong></span><Badge appearance="tint" color="informative">{real ? (realEvidence ? 'Foundry captures' : 'No captures available') : 'Demonstration data'}</Badge></header>
      <main id="main" ref={main} tabIndex={-1}>
        <Routes>
          <Route index element={<Overview policy={policy} variant={variant} />} />
          <Route path="/evaluations" element={<Explorer key="evaluations" />} />
          <Route path="/failures" element={<Explorer key="failures" failures />} />
          <Route path="/experiments" element={<Comparison />} />
          <Route path="/roadmap" element={<Roadmap />} />
          <Route path="/release" element={<Decision policy={policy} setPolicy={setPolicy} variant={variant} setVariant={setVariant} />} />
          <Route path="/real" element={<RealEvaluations evidence={realEvidence} />} />
          <Route path="*" element={<><h1>Page not found</h1><Link to="/">Return to overview <ArrowRight size={15} /></Link></>} />
        </Routes>
        <footer className="content-footer">TrustAI <span>·</span> Portfolio prototype <span>·</span> {real ? 'Real evidence workspace' : 'Synthetic evidence'}</footer>
      </main>
    </div>
  </div>
}
