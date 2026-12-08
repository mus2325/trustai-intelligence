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

Application scaffolding will be added in V1. Once present, follow the commands documented in `package.json`.

## Privacy and cost

Do not commit credentials, tokens, real user conversations, or sensitive customer data. Azure costs are unverified; **do not provision billable resources or upgrade a subscription** until credit, quotas, and budget protections are confirmed.
