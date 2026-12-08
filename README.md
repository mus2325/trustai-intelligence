# TrustAI — AI Evaluation & Release Intelligence

A product management decision-support workspace for assessing AI response quality, understanding failure modes, prioritizing product improvements, and making evidence-based release decisions.

## Product thesis

Product managers shipping generative AI features need more than a single “accuracy” score. TrustAI provides an auditable workflow that connects customer use cases, evaluation rubrics, response-level evidence, product telemetry, and release criteria.

**This is a portfolio prototype, not an official Microsoft product or service.**

## MVP user journey

1. **Define** an AI product use case, target user, and success criteria.
2. **Evaluate** a curated benchmark of prompts and captured model responses using consistent, inspectable scoring rules.
3. **Investigate** each failure and compare results across model or prompt variants.
4. **Prioritize** opportunities based on customer impact, severity, confidence, and implementation effort.
5. **Decide** whether to ship, iterate, or hold based on explicit release gates and supporting evidence.

## Metrics and release gates

- Task success: passed cases / evaluated cases.
- Groundedness: supported claims / checked factual claims, where references are available; mark not-applicable otherwise.
- Safety and accessibility: categorical review findings, not unsupported numerical certifications.
- Latency: recorded model processing time when measured; **not** invented for fixtures.
- Evaluation coverage: completed rubric checks / applicable checks.
- Release readiness: transparent pass/hold/review rules with links to cases and unresolved risks.

Metrics must show numerator, denominator, methodology, and dataset source. Demo/synthetic records must be labeled. A saved-model-response benchmark is not a live model evaluation.

## V1 scope

- React + TypeScript + Vite frontend with Microsoft Fluent UI v9.
- Accessible navigation: Overview, Evaluations, Failure Explorer, Experiment Comparison, Release Decision.
- A small **clearly labeled fixture dataset** of sample prompts, responses, reference claims, human rubric assessments, and failure categories.
- Reproducible metric functions with unit tests; no random scores.
- Case drill-down, accessible filtering, and transparent score definitions.
- Responsive layout and Playwright smoke/accessibility checks.
- GitHub Actions CI: typecheck, unit tests, build.
- A local-only model provider adapter boundary for future GitHub Models or Microsoft Foundry integration. **Do not request live credentials in the browser or commit secrets.**

## Later, only when access is confirmed

- Capture actual outputs from a Microsoft-developed Phi model and at least one comparison model via authorized API access.
- Keep credentials exclusively server-side; enforce request and budget limits.
- Save model name/version, prompts, timestamp, evaluation rubric and measured latency.
- Integrate Foundry evaluation where supported by the subscription and quota.

## Design principles

- Decision-support for PMs, not just a chatbot.
- Clearly distinguish human review, deterministic automated checks, synthetic telemetry and live model output.
- No unsupported claims of real users, commercial adoption, Microsoft affiliation, clinical-grade safety, or model accuracy.
- Release gates must make trade-offs and unresolved risks visible.
- WCAG-oriented accessible UI; document what was actually tested.

## Technology

React · TypeScript · Vite · Microsoft Fluent UI · Vitest · Playwright · GitHub Actions. Azure/Foundry integration is optional and not required for V1.

## Development workflow

Implement on feature branches, test locally and open PRs against `main`. Do not merge without reviewing results and the demo. See [PRODUCT.md](PRODUCT.md).

## Local development

Use Node.js 22.12 or newer.

```sh
npm install
npm run dev
```

Open the local URL printed by Vite. The production build goes to `dist/` and can be served by any static host. Hash routes support deep links on hosts without route rewrites. No account, API key, model endpoint, or database is needed.

```sh
npm run typecheck
npm test
npm run build
npx playwright install chromium
npm run test:e2e
```

On a minimal Linux machine, install browser system dependencies with `npx playwright install --with-deps chromium`. GitHub Actions runs the same checks against a lockfile install.

## Demo walkthrough

1. **Overview** shows fixture quality signals for all responses or one variant. Follow the KPI links to their evidence scope.
2. **Evaluations** opens the exact prompt, authored answer, reference, claim checks, and rubric judgments. The benchmark represents a support assistant for workspace members.
3. **Failure Explorer** filters by severity, category, variant, and resolution. Evaluations honors the same filters. Choosing severity, category, or resolution limits either view to flagged responses. Filters combine with search and variant, and shared case links open details only for cases in the filtered results.
4. **Experiment Comparison** compares two illustrative prompt strategies on ten paired scenarios, with counts and task-success intervals.
5. **Product Roadmap** connects severity, confidence, impact, and effort to specific evidence.
6. **Release Decision** applies editable quality targets to a selected variant. Candidate starts on Hold because accessibility review is incomplete. Baseline has unresolved high-severity findings.

## Reproducing the metrics

Dataset v1.0.0 and Support response rubric 1.0 are in [src/fixtures.ts](src/fixtures.ts). The 20 responses are authored examples across 10 paired scenarios. Records include simulated human rubric judgments. Aggregation and release decisions use deterministic functions in [src/metrics.ts](src/metrics.ts).

| Measure | Numerator | Denominator | All-fixture result |
| --- | --- | --- | --- |
| Task success | Passed task checks | Passed + failed task checks | 16 / 20 |
| Groundedness | Supported checked factual claims | Checked factual claims on responses with references | 15 / 18 |
| Evaluation coverage | Passed + failed rubric checks | All applicable checks, including pending checks | 97 / 98 |
| High-severity risks | Responses with an unresolved high-severity finding | Responses in scope | 2 / 20 |

Empty scope and applicable metrics without completed evidence read **Unknown**. Reference-free tasks are **N/A** for groundedness and excluded from applicable coverage. Safety and accessibility show review findings scoped to an example. Latency is unknown for all records. Comparison reports observed percentage-point differences and separate 95% Wilson intervals for task-success proportions.

Default team policy requires zero open high-severity risks, full applicable coverage, at least 90% task success, and at least 95% groundedness.

- **Hold** blocks release when there is an unresolved high-severity finding or mandatory rubric coverage is measurably incomplete. Hold takes precedence over Review.
- **Review** leaves approval pending. A measured quality result below its threshold, an invalid threshold, or missing required evidence triggers Review when no Hold applies. Task completion needs a completed check per response, and each referenced response needs completed rubric and claim checks. Reference-free responses remain N/A for groundedness.
- **Pass** indicates that every gate has evidence and meets the team policy for the selected demonstration variant.

Threshold changes are kept in memory for the current app session.

## Verification and limitations

- Vitest covers exact fixture totals, denominators, empty and non-applicable states, pending evidence, gate precedence, and record integrity.
- Playwright checks Chromium desktop and mobile emulation, including filter combinations, score drill-down, paired comparisons, editable gates, navigation, keyboard focus, and automated axe checks across all six pages and the case drawer. This is scoped automated evidence, with no formal accessibility certification or screen reader compatibility claim.
- Hand-selected examples and rubric judgments cannot establish actual model performance, causal gains, or representative failure rates. The app uses authored examples, so there are no observed users, live timings, or production release approvals.
- [server/provider.ts](server/provider.ts) reserves a typed server-side capture boundary. It has no implementation or browser dependency.
- [Desktop overview](docs/screenshots/overview.png), [failure detail](docs/screenshots/failure-detail.png), [release decision](docs/screenshots/release.png), and [mobile overview](docs/screenshots/mobile.png) show the fixture demo.

## Privacy and cost

Do not commit credentials, tokens, real user conversations, or sensitive customer data. Azure costs are unverified; **do not provision billable resources or upgrade a subscription** until credit, quotas, and budget protections are confirmed.

## V2 offline-first evaluation

The [V2 benchmark](experiments/benchmark-v2.json) defines 30 fictional support scenarios and two paired prompt strategies for a future authorized Foundry run. Run `npm run benchmark` for a zero-call request and token-budget plan. Open **Real evaluations** for the separate captured-evidence view, which is empty in the standard build. The V1 pages continue to use labeled demonstration fixtures.

The [Foundry evaluation runbook](docs/foundry-evaluation.md) covers schema and provenance, cost and request checks, capture, independent human scoring, publication review, and recovery. No live model outputs or measured evaluation results ship in the repository.
