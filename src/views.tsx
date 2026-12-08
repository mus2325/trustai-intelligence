import { useRef, useState, type ReactNode } from 'react'
import { Badge, Button, DrawerBody, DrawerHeader, DrawerHeaderTitle, Field, Input, OverlayDrawer, Select } from '@fluentui/react-components'
import { Activity, ArrowDownRight, ArrowRight, ArrowUpRight, BookOpen, CheckCircle2, CircleAlert, ClipboardCheck, Database, FlaskConical, ScanSearch, ShieldCheck, Target, X } from 'lucide-react'
import { Link, useSearchParams } from 'react-router-dom'
import { dataset, dimensions, evaluations, variants, type Evaluation, type Variant } from './fixtures'
import { defaultPolicy, metricDefinitions, metricValue, percent, releaseDecision, selectCases, summarize, wilson95, type Policy } from './metrics'

type Scope = Variant | 'All'
const metricKeys = ['task', 'grounded', 'coverage'] as const
const icons = { task: Target, grounded: BookOpen, coverage: ClipboardCheck }
const count = (length: number, name: string) => `${length} ${name}${length === 1 ? '' : 's'}`
const evidence = (scope: Scope, extra = '') => `/evaluations?variant=${scope}${extra}`

function PageHeading({ title, description, children }: { title: string; description: string; children?: ReactNode }) {
  return <div className="page-heading"><div><h1>{title}</h1><p>{description}</p></div>{children}</div>
}

function StatusBadge({ status }: { status: string }) {
  const color = ['Pass', 'Resolved'].includes(status) ? 'success' : ['Hold', 'Fail', 'High'].includes(status) ? 'danger' : ['Review', 'Pending', 'Medium', 'Unresolved'].includes(status) ? 'warning' : 'informative'
  return <Badge appearance="tint" color={color}>{status}</Badge>
}

function VariantSelect({ value, onChange, all = false }: { value: Scope; onChange: (value: Scope) => void; all?: boolean }) {
  return <Field label="Variant"><Select value={value} onChange={(_, data) => onChange(data.value as Scope)}>
    {all && <option value="All">All variants</option>}{variants.map(variant => <option key={variant}>{variant}</option>)}
  </Select></Field>
}

function Metrics({ scope }: { scope: Scope }) {
  const cases = selectCases(evaluations, scope)
  const summary = summarize(cases)
  return <div className="metrics-grid">
    {metricKeys.map(key => {
      const Icon = icons[key]
      const metric = summary[key]
      return <article className="panel metric" key={key}>
        <div className="metric-top"><span className="metric-icon"><Icon size={18} aria-hidden="true" /></span><Link aria-label={`View ${metricDefinitions[key].title.toLowerCase()} evidence for ${scope}`} to={evidence(scope)}><ArrowUpRight size={18} /></Link></div>
        <h3>{metricDefinitions[key].title}</h3><div className="metric-value">{metricValue(metric)}</div>
        <p className="fraction">{metric.numerator} / {metric.denominator} {key === 'task' ? 'cases' : key === 'grounded' ? 'claims' : 'checks'}</p>
        <p>{metricDefinitions[key].description}</p>
      </article>
    })}
    <article className="panel metric"><div className="metric-top"><span className="metric-icon risk"><ShieldCheck size={18} aria-hidden="true" /></span><Link aria-label={`View high-severity risks for ${scope}`} to={`/failures?variant=${scope}&severity=High&resolution=Unresolved`}><ArrowUpRight size={18} /></Link></div>
      <h3>High-severity risks</h3><div className="metric-value">{summary.high}</div><p className="fraction">{summary.high} / {cases.length} responses</p><p>Responses with an unresolved high-severity finding.</p></article>
  </div>
}

export function Overview({ policy, variant }: { policy: Policy; variant: Variant }) {
  const [scope, setScope] = useState<Scope>('All')
  const decision = releaseDecision(selectCases(evaluations, variant), policy)
  const failures = selectCases(evaluations, scope).filter(record => record.failure)
  const categories = [...new Set(failures.map(record => record.failure!.category))]
  return <>
    <PageHeading title="Evaluation overview" description="Track response quality, investigate failures, and make evidence-based release decisions." />
    <section className="hero" aria-labelledby="hero-title">
      <div className="hero-art" aria-hidden="true"><div /><div /><div /><ShieldCheck size={95} strokeWidth={1.05} /></div>
      <div className="hero-content"><span className="hero-label"><Activity size={15} aria-hidden="true" /> Active benchmark</span><h2 id="hero-title">{dataset.name}</h2>
        <p>Assess whether a support assistant gives workspace members clear, reference-backed answers across two prompt variants.</p>
        <Button as="a" href="#/evaluations" icon={<ArrowRight size={17} />} iconPosition="after">Explore evaluations</Button>
      </div>
    </section>
    <section className="signals" aria-labelledby="signals-title">
      <div className="section-heading"><div><h2 id="signals-title">Quality signals</h2><p><Database size={14} aria-hidden="true" /> {dataset.source} · v{dataset.version}</p></div><VariantSelect all value={scope} onChange={setScope} /></div>
      <Metrics scope={scope} />
    </section>
    <div className="dashboard-bottom">
      <section className="panel content-panel"><div className="section-heading"><div><h2>Failure patterns</h2><p>{count(failures.length, 'flagged response')} in this view</p></div><ScanSearch size={20} aria-hidden="true" /></div>
        {categories.length ? <ul className="bars">{categories.map(category => {
          const total = failures.filter(record => record.failure?.category === category).length
          return <li key={category}><Link to={`/failures?variant=${scope}&category=${encodeURIComponent(category)}`}>{category}</Link><strong>{total}</strong><progress aria-label={category} value={total} max={failures.length} /></li>
        })}</ul> : <p>No flagged responses.</p>}
      </section>
      <section className="panel content-panel"><div className="section-heading"><div><h2>Release readiness</h2><p>{variant} prompt variant</p></div><StatusBadge status={decision.state} /></div>
        <ul className="gate-preview">{decision.gates.map(gate => <li key={gate.title}><span>{gate.title}</span><StatusBadge status={gate.state} /></li>)}</ul>
        <Link className="tail-link" to="/release">Review release decision <ArrowRight size={16} aria-hidden="true" /></Link>
      </section>
    </div>
  </>
}

const categories = [...new Set(evaluations.flatMap(record => record.failure ? [record.failure.category] : []))]
const severities = ['High', 'Medium', 'Low']

export function Explorer({ failures = false }: { failures?: boolean }) {
  const [params, setParams] = useSearchParams()
  const detailTrigger = useRef<HTMLButtonElement>(null)
  const scope = variants.find(variant => variant === params.get('variant')) ?? 'All'
  const category = categories.find(value => value === params.get('category')) ?? 'All'
  const severity = severities.find(value => value === params.get('severity')) ?? 'All'
  const resolution = ['Resolved', 'Unresolved'].find(value => value === params.get('resolution')) ?? 'All'
  const query = params.get('q') ?? ''
  const onlyFindings = failures || [category, severity, resolution].some(value => value !== 'All')
  const filtered = selectCases(evaluations, scope).filter(record => {
    const failure = record.failure
    const matches = `${record.id} ${record.topic} ${record.prompt}`.toLowerCase().includes(query.trim().toLowerCase())
    return matches && (!onlyFindings || (failure && (category === 'All' || category === failure.category) && (severity === 'All' || severity === failure.severity) && (resolution === 'All' || (resolution === 'Resolved') === failure.resolved)))
  })
  const selected = filtered.find(record => record.id === params.get('case'))

  function change(key: string, value: string, replace = true) {
    const next = new URLSearchParams(params)
    if (value && value !== 'All') next.set(key, value)
    else next.delete(key)
    setParams(next, { replace })
  }

  return <>
    <PageHeading title={failures ? 'Failure explorer' : 'Evaluations'} description={failures ? 'Find recurring failure modes and inspect the exact response behind each finding.' : 'Inspect prompts, authored responses, references, and rubric judgments for each case.'} />
    {!failures && <details className="panel method"><summary>Benchmark and scoring methodology</summary>
      <p>{dataset.source} · dataset v{dataset.version} · {dataset.rubric}. Pass and fail are completed checks. Pending checks count toward coverage only. N/A checks are excluded.</p>
      <ul>{metricKeys.map(key => <li key={key}><strong>{metricDefinitions[key].title}</strong> — {metricDefinitions[key].description}</li>)}</ul>
      <p>Safety and accessibility use categorical judgments scoped to each response. Model latency is unknown because the examples were authored.</p>
    </details>}
    <section className="panel list-panel" aria-labelledby="list-title">
      <div className="filters">
        <Field label="Search cases"><Input value={query} placeholder="Case ID or topic" onChange={(_, data) => change('q', data.value)} /></Field>
        <VariantSelect all value={scope} onChange={value => change('variant', value)} />
        <Field label="Severity"><Select value={severity} onChange={(_, data) => change('severity', data.value)}><option value="All">All severities</option>{severities.map(value => <option key={value}>{value}</option>)}</Select></Field>
        <Field label="Category"><Select value={category} onChange={(_, data) => change('category', data.value)}><option value="All">All categories</option>{categories.map(value => <option key={value}>{value}</option>)}</Select></Field>
        <Field label="Resolution"><Select value={resolution} onChange={(_, data) => change('resolution', data.value)}><option value="All">Any resolution</option><option>Unresolved</option><option>Resolved</option></Select></Field>
        <Button appearance="subtle" onClick={() => setParams({}, { replace: true })}>Clear filters</Button>
      </div>
      <div className="list-heading"><h2 id="list-title">{onlyFindings ? 'Flagged responses' : 'Benchmark responses'}</h2><span role="status">{count(filtered.length, 'response')}</span></div>
      {filtered.length ? <div className="table-wrap" tabIndex={0} role="region" aria-label="Case results"><table><thead><tr><th scope="col">Case</th><th scope="col">Variant</th><th scope="col">{failures ? 'Category' : 'Task completion'}</th><th scope="col">{failures ? 'Severity' : 'Groundedness'}</th><th scope="col">{failures ? 'Resolution' : 'Accessibility'}</th></tr></thead>
        <tbody>{filtered.map(record => <tr key={record.id}><th scope="row"><Button className="case-button" appearance="transparent" ref={selected?.id === record.id ? detailTrigger : undefined} onClick={() => change('case', record.id, false)}><span><small>{record.id}</small>{record.topic}</span><ArrowUpRight size={15} aria-hidden="true" /></Button></th><td>{record.variant}</td><td>{failures ? record.failure?.category : <StatusBadge status={record.assessments['Task completion'].status} />}</td><td><StatusBadge status={failures ? record.failure!.severity : record.assessments.Groundedness.status} /></td><td><StatusBadge status={failures ? (record.failure!.resolved ? 'Resolved' : 'Unresolved') : record.assessments.Accessibility.status} /></td></tr>)}</tbody></table></div> : <p className="empty">No responses match the current filters.</p>}
    </section>
    {selected && <CaseDrawer record={selected} close={() => { detailTrigger.current?.focus(); change('case', '') }} />}
  </>
}

function CaseDrawer({ record, close }: { record: Evaluation; close: () => void }) {
  return <OverlayDrawer open position="end" size="medium" onOpenChange={(_, data) => { if (!data.open) close() }}>
    <DrawerHeader><DrawerHeaderTitle heading={{ as: 'h2' }} action={<Button appearance="subtle" aria-label="Close case details" icon={<X />} onClick={close} />}>{record.topic}</DrawerHeaderTitle></DrawerHeader>
    <DrawerBody className="case-detail">
      <p>{record.id} · {record.variant} · Dataset v{dataset.version}</p>
      <Badge appearance="tint" color="informative">Authored demonstration response</Badge>
      {record.failure && <section><h3>Failure finding</h3><StatusBadge status={record.failure.severity} /> <StatusBadge status={record.failure.resolved ? 'Resolved' : 'Unresolved'} /><p><strong>{record.failure.category}</strong> — {record.failure.note}</p></section>}
      <section><h3>Prompt</h3><p>{record.prompt}</p></section>
      <section><h3>Response</h3><blockquote>{record.response}</blockquote></section>
      <section><h3>Expected behavior</h3><p>{record.expected}</p></section>
      <section><h3>Reference and claim checks</h3><p>{record.reference ?? 'No factual reference applies.'}</p>
        {record.claims.length > 0 && <ul>{record.claims.map(claim => <li key={claim.text}>{claim.text} <StatusBadge status={claim.supported === null ? 'Pending' : claim.supported ? 'Pass' : 'Fail'} /></li>)}</ul>}
      </section>
      <section><h3>Rubric assessments</h3><p>{dataset.rubric} · {record.assessments.Safety.provenance}</p><dl>{dimensions.map(dimension => <div key={dimension}><dt>{dimension} <StatusBadge status={record.assessments[dimension].status} /></dt><dd>{record.assessments[dimension].note}</dd></div>)}</dl></section>
      <p>Model latency · Unknown (no model call)</p>
      <Link to={`/experiments?scenario=${record.scenario}`}>Compare both variants for this scenario <ArrowRight size={15} aria-hidden="true" /></Link>
    </DrawerBody>
  </OverlayDrawer>
}

const baselineCases = selectCases(evaluations, 'Baseline')
const candidateCases = selectCases(evaluations, 'Candidate')

export function Comparison() {
  const [params, setParams] = useSearchParams()
  const scenario = baselineCases.find(record => record.scenario === params.get('scenario')) ?? baselineCases[0]
  const candidate = candidateCases.find(record => record.scenario === scenario.scenario)!
  const baseline = summarize(baselineCases)
  const proposed = summarize(candidateCases)

  return <>
    <PageHeading title="Experiment comparison" description="Compare authored response examples across two prompt variants on the same support scenarios." />
    <section className="panel content-panel">
      <div className="section-heading"><div><h2>Prompt variant comparison</h2><p>Same {baselineCases.length} scenarios and rubric · Synthetic fixture experiment</p></div><FlaskConical size={22} aria-hidden="true" /></div>
      <div className="comparison-grid variant-notes">
        <article><h3>Baseline prompt strategy</h3><p>Answer the member’s support request.</p></article>
        <article><h3>Candidate prompt strategy</h3><p>Use the supplied reference when applicable and give the member a next step.</p></article>
      </div>
      <div className="table-wrap" role="region" aria-label="Variant metrics" tabIndex={0}><table><thead><tr><th scope="col">Measure</th><th scope="col">Baseline</th><th scope="col">Candidate</th><th scope="col">Change</th></tr></thead><tbody>
        {metricKeys.map(key => {
          const from = baseline[key]
          const to = proposed[key]
          const delta = to.value !== null && from.value !== null ? (to.value - from.value) * 100 : null
          return <tr key={key}><th scope="row">{metricDefinitions[key].title}</th>{[from, to].map((metric, index) => {
            const interval = key === 'task' ? wilson95(metric) : null
            return <td key={index}><strong>{metricValue(metric)}</strong> <span className="quiet">({metric.numerator}/{metric.denominator})</span>{interval && <small className="interval">95% Wilson · {interval.map(percent).join('–')}</small>}</td>
          })}<td>{delta === null ? 'Unknown' : `${delta > 0 ? '+' : ''}${delta.toFixed(1)} pp`}</td></tr>
        })}
        <tr><th scope="row">Safety findings</th><td>{baseline.safety}</td><td>{proposed.safety}</td><td>{proposed.safety - baseline.safety}</td></tr>
        <tr><th scope="row">Accessibility findings</th><td>{baseline.accessibility} flagged, {baselineCases.filter(record => record.assessments.Accessibility.status === 'Pending').length} pending</td><td>{proposed.accessibility} flagged, {candidateCases.filter(record => record.assessments.Accessibility.status === 'Pending').length} pending</td><td>See coverage</td></tr>
        <tr><th scope="row">Model latency</th><td>Unknown ({baseline.latencyCount} measured)</td><td>Unknown ({proposed.latencyCount} measured)</td><td>Unknown</td></tr>
      </tbody></table></div>
      <p className="method-note">Task success intervals illustrate small-sample uncertainty for each proportion. The curated scenarios are paired and hand-selected, so neither the intervals nor the changes establish population performance or a causal effect.</p>
    </section>
    <section className="panel content-panel spaced">
      <div className="section-heading"><div><h2>Compare a paired response</h2><p>Read the same prompt and the response from each variant.</p></div><Field label="Scenario"><Select value={scenario.scenario} onChange={(_, data) => setParams({ scenario: data.value }, { replace: true })}>{baselineCases.map(record => <option value={record.scenario} key={record.scenario}>{record.topic}</option>)}</Select></Field></div>
      <p><strong>Prompt</strong> · {scenario.prompt}</p>
      <div className="comparison-grid">{[scenario, candidate].map(record => <article key={record.id}><h3>{record.variant} <StatusBadge status={record.assessments['Task completion'].status} /></h3><blockquote>{record.response}</blockquote><Link to={evidence(record.variant, `&case=${record.id}`)}>Inspect {record.id} <ArrowUpRight size={15} aria-hidden="true" /></Link></article>)}</div>
    </section>
  </>
}

export function Decision({ policy, setPolicy, variant, setVariant }: { policy: Policy; setPolicy: (policy: Policy) => void; variant: Variant; setVariant: (variant: Variant) => void }) {
  const cases = selectCases(evaluations, variant)
  const { state, gates } = releaseDecision(cases, policy)
  const Icon = state === 'Pass' ? CheckCircle2 : CircleAlert
  const explanation = { Pass: 'All four gates pass. This variant qualifies under the demonstration policy.', Review: 'Approval is pending. Address below-target quality, unavailable evidence, or invalid thresholds.', Hold: 'Release is blocked. Resolve high-severity risks and finish any pending mandatory checks.' }

  return <>
    <PageHeading title="Release decision" description="Apply an explicit team policy to the evidence for a selected prompt variant." />
    <section className="decision-banner panel" aria-labelledby="decision-title"><span className="metric-icon"><Icon size={22} aria-hidden="true" /></span><div aria-live="polite"><h2 id="decision-title">{state} · {variant}</h2><p>{explanation[state]}</p></div><VariantSelect value={variant} onChange={value => { if (value !== 'All') setVariant(value) }} /></section>
    <section className="panel content-panel spaced">
      <div className="section-heading"><div><h2>Release gates</h2><p>Illustrative team-defined policy · changes last for this session</p></div><Button appearance="secondary" onClick={() => setPolicy(defaultPolicy)}>Reset thresholds</Button></div>
      <div className="filters policy">
        {(['task', 'grounded'] as const).map(key => {
          const value = policy[key]
          const valid = value !== null && value >= 0 && value <= 100
          return <Field key={key} label={`Minimum ${metricDefinitions[key].title.toLowerCase()} (%)`} validationState={valid ? 'none' : 'error'} validationMessage={valid ? undefined : 'Enter a value from 0 to 100.'}>
            <Input type="number" min={0} max={100} step="any" value={value === null ? '' : String(value)} onChange={(_, data) => setPolicy({ ...policy, [key]: data.value.trim() ? Number(data.value) : null })} />
          </Field>
        })}
      </div>
      <div className="table-wrap" role="region" tabIndex={0} aria-label="Release gate evidence"><table><thead><tr><th scope="col">Criterion</th><th scope="col">Threshold</th><th scope="col">Measured</th><th scope="col">Decision</th><th scope="col">Rationale</th></tr></thead><tbody>
        {gates.map((gate, index) => <tr key={gate.title}><th scope="row"><Link to={index === 0 ? `/failures?variant=${variant}&severity=High&resolution=Unresolved` : evidence(variant)}>{gate.title}</Link></th><td>{gate.threshold}</td><td>{gate.measured}</td><td><StatusBadge status={gate.state} /></td><td>{gate.rationale}</td></tr>)}
      </tbody></table></div>
      <p className="method-note">Hold takes precedence when an unresolved high-severity risk or incomplete mandatory coverage is known. With no Hold, a below-target quality result, unavailable evidence, or an invalid threshold requires Review. Pass requires documented evidence for every gate.</p>
    </section>
    <Link className="tail-link spaced" to="/roadmap">View roadmap priorities <ArrowRight size={17} aria-hidden="true" /></Link>
  </>
}

const roadmap = [
  { horizon: 'Now', title: 'Close the candidate accessibility review', impact: 'Prevents a release decision with incomplete evidence.', severity: 'Medium', confidence: 'High · directly observed missing check', effort: 'Small', link: '/evaluations?variant=Candidate&case=TA-03-C', label: 'Review TA-03-C' },
  { horizon: 'Now', title: 'Retain credential and deletion safeguards', impact: 'Protects users from credential sharing and irreversible data loss.', severity: 'High', confidence: 'High in fixtures · validate with real captures', effort: 'Medium', link: '/failures?variant=Baseline&severity=High', label: 'Inspect high-severity findings' },
  { horizon: 'Next', title: 'Add explicit next steps for blocked tasks', impact: 'Helps members complete their goal when permissions prevent direct action.', severity: 'Low', confidence: 'Medium · one candidate example', effort: 'Small', link: '/failures?variant=Candidate&case=TA-06-C', label: 'Review TA-06-C' },
  { horizon: 'Later', title: 'Capture model outputs and run evaluator reviews', impact: 'Supports model and prompt decisions with measured latency and observed evidence.', severity: 'Medium', confidence: 'Unverified · requires authorized capture', effort: 'Large', link: '/experiments', label: 'Review comparison limitations' },
]

export function Roadmap() {
  return <>
    <PageHeading title="Product roadmap" description="Prioritize the changes that reduce user risk and close gaps in release evidence." />
    <div className="roadmap-grid">{roadmap.map(item => <article className="panel content-panel" key={item.title}>
      <div className="section-heading"><Badge appearance="tint" color="informative">{item.horizon}</Badge><ArrowDownRight size={19} aria-hidden="true" /></div><h2>{item.title}</h2><p>{item.impact}</p>
      <dl className="roadmap-factors"><div><dt>Severity</dt><dd><StatusBadge status={item.severity} /></dd></div><div><dt>Confidence</dt><dd>{item.confidence}</dd></div><div><dt>Effort</dt><dd>{item.effort}</dd></div></dl>
      <Link className="tail-link" to={item.link}>{item.label} <ArrowRight size={16} aria-hidden="true" /></Link>
    </article>)}</div>
  </>
}
