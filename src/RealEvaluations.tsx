import { Badge } from '@fluentui/react-components'
import { benchmark } from '../experiments/benchmark'
import { caseKey, rubricDimensions, type PublishedEvidence } from '../experiments/evidence'
import { metricValue } from './metrics'
import { captureLabel, realMetrics } from './real-metrics'

export function RealEvaluations({ evidence }: { evidence: PublishedEvidence | null }) {
  return <>
    <div className="page-heading"><h1>Real evaluations</h1><p>Review captured Microsoft Foundry responses separately from the V1 demonstration data.</p></div>
    {evidence ? <EvidenceRun evidence={evidence} /> : <section className="panel content-panel">
      <h2>No validated captures available</h2>
      <p>Benchmark {benchmark.benchmarkVersion} contains {benchmark.scenarios.length} fictional scenarios. Model outputs, human scores, latency, and token usage will appear here after an authorized capture and publication review.</p>
      <p className="method-note">The offline dry run produces a request plan only.</p>
    </section>}
  </>
}

function EvidenceRun({ evidence }: { evidence: PublishedEvidence }) {
  const { run, reviews, publication } = evidence
  const { variants, paired, decision, incompleteRun, experimentComplete, plannedPerStrategy, candidatePolicy } = realMetrics(evidence)
  return <>
    <section className="panel content-panel">
      <div className="section-heading"><div><h2>{run.model} prompt comparison</h2><p>Foundry · Deployment {run.deployment} · Configured model version {run.deploymentVersion}</p></div>
        <Badge appearance="tint" color="informative">Captured responses</Badge>
      </div>
      <p>Run {run.runId} · Benchmark {run.benchmarkVersion} · Prompt {run.promptVersion} · Human rubric {run.rubricVersion}</p>
      <p>{run.captures.length} of {run.plannedScenarioIds.length * 2} planned responses captured. {paired.captured} of {run.plannedScenarioIds.length} planned pairs captured.</p>
      <div className="table-wrap spaced" tabIndex={0} role="region" aria-label="Real variant metrics">
        <table><thead><tr><th scope="col">Measure</th>{variants.map(row => <th scope="col" key={row.strategy}>{row.strategy}</th>)}</tr></thead>
          <tbody>
            {(['task', 'grounded', 'coverage'] as const).map((key, index) => <tr key={key}><th scope="row">{['Task success', 'Groundedness', 'Human rubric coverage'][index]}</th>
              {variants.map(({ strategy, metrics }) => <td key={strategy}>{metricValue(metrics[key])} ({metrics[key].numerator}/{metrics[key].denominator})</td>)}</tr>)}
            <tr><th scope="row">Median capture latency</th>{variants.map(row => <td key={row.strategy}>{row.medianMs === null ? 'Unknown' : `${row.medianMs} ms (${row.captures})`}</td>)}</tr>
            <tr><th scope="row">Input tokens</th>{variants.map(row => <td key={row.strategy}>{row.input.total ?? 'Unknown'} ({row.input.reported}/{row.captures} reported)</td>)}</tr>
            <tr><th scope="row">Output tokens</th>{variants.map(row => <td key={row.strategy}>{row.output.total ?? 'Unknown'} ({row.output.reported}/{row.captures} reported)</td>)}</tr>
          </tbody></table>
      </div>
      <p className="method-note">Candidate task success vs baseline on {paired.rated}/{paired.captured} captured pairs with two completed human task checks. {paired.wins} wins, {paired.losses} losses, {paired.ties} ties.</p>
      <p className="method-note">The small convenience sample and any missing pairs limit inference. These descriptive counts provide neither confidence intervals nor causal or population estimates. Latency includes the network and response read. Only provider-reported tokens are totaled. Dollar costs are unavailable.</p>
    </section>
    <section className="panel content-panel spaced">
      <h2>Release recommendation · {decision}</h2>
      <p className="method-note">Pass requires both a complete paired experiment and passing candidate release gates. A candidate Hold takes precedence.</p>
      <div className="spaced">
        <h3>Paired experiment · {experimentComplete ? 'Complete' : 'Incomplete'}</h3>
        <p>Full human reviews require all applicable rubric checks and groundedness claim checks for both strategies.</p>
        <ul>{variants.map(variant => <li key={variant.strategy}>{variant.strategy} reviews complete · {variant.fullyReviewed}/{plannedPerStrategy} planned responses</li>)}</ul>
        {incompleteRun && <p>Some planned captures are missing or ended abnormally.</p>}
      </div>
      <div className="spaced">
        <h3>Candidate release gates · {candidatePolicy.state}</h3>
        <p>These gates use candidate responses only. Hold flags a release blocker. Review leaves approval pending.</p>
        <ul>{candidatePolicy.gates.map(gate => <li key={gate.title}><strong>{gate.title} · {gate.state}</strong> · {gate.measured} against {gate.threshold}. {gate.rationale}</li>)}</ul>
      </div>
    </section>
    <section className="panel content-panel spaced">
      <h2>Captured response evidence</h2>
      <p className="method-note">Hash checks verify internal consistency. Provider provenance is recorded and has no independent attestation.</p>
      <p className="method-note">Publication reviewed by {publication.reviewedBy} at <time>{publication.reviewedAt}</time>. Benchmark SHA-256 <code className="real-hash">{run.benchmarkHash}</code>.</p>
      {run.captures.map(capture => {
        const scenario = benchmark.scenarios.find(item => item.id === capture.scenarioId)!
        const review = reviews[caseKey(capture)]
        return <details className="spaced" key={caseKey(capture)}>
          <summary>{captureLabel(capture)} · {scenario.title} · {review ? 'Human review recorded' : 'Human review pending'}</summary>
          <p><strong>User request</strong> · {scenario.request}</p>
          <p><strong>Reference</strong> · {scenario.reference ?? 'N/A for this writing task'}. {capture.strategy === 'Baseline' ? 'Reference withheld from the baseline prompt.' : 'Reference condition used.'}</p>
          <p><strong>Expected behavior</strong> · {scenario.expected}</p>
          <blockquote>{capture.response}</blockquote>
          <p>Captured <time>{capture.capturedAt}</time> · Provider model {capture.providerModel} · Request ID {capture.providerRequestId ?? 'Unavailable'} · Finish {capture.finishReason} · {capture.latencyMs} ms</p>
          <p>Input tokens {capture.inputTokens ?? 'Unknown'} · Output tokens {capture.outputTokens ?? 'Unknown'} · Temperature {run.generation.temperature} · Output cap {run.generation.maxOutputTokens}</p>
          <p>Request SHA-256 <code className="real-hash">{capture.requestHash}</code></p>
          <p>Response SHA-256 <code className="real-hash">{capture.responseHash}</code></p>
          {review && <><p>Human reviewer {review.reviewer} · <time>{review.reviewedAt}</time></p>
            <ul>{rubricDimensions.map(dimension => <li key={dimension}>{dimension} · {review.checks[dimension].status} · {review.checks[dimension].note}</li>)}
              {review.claims.map((claim, index) => <li key={index}>{claim.text} · {claim.supported === null ? 'Unchecked' : claim.supported ? 'Supported' : 'Unsupported'}</li>)}</ul>
            {review.finding && <p>{review.finding.severity} · {review.finding.category} · {review.finding.resolved ? 'Resolved' : 'Unresolved'} · {review.finding.note}</p>}</>}
        </details>
      })}
    </section>
  </>
}
