# TrustAI Product Brief · V1

## Problem
Teams adopting generative AI often have fragmented response evaluations and a weak link between raw test outputs, prioritization, and a defensible release decision.

## Target user
A product manager or product analyst responsible for an early-stage AI-assisted information workflow. Secondary users: engineering, quality, design, accessibility and responsible-AI reviewers.

## Jobs to be done
- As a PM, I need to understand which user tasks fail and why so I can choose impactful product improvements.
- As an evaluator, I need to review the actual output and rubric so I can challenge a score.
- As a release owner, I need to explain why a release is approved or held with reproducible evidence.

## Non-goals
- Production-grade automated hallucination detection.
- Making safety or accessibility certification claims.
- Training models.
- Generating fake user satisfaction or real engagement metrics.
- Publishing model API keys to a public website.

## V1 acceptance criteria
1. Every headline KPI can be traced to applicable dataset records and documented calculation rules.
2. Users can filter failure cases by severity, category and variant, then inspect full context.
3. Experiment comparison makes denominators and uncertainty explicit.
4. Release decision panel shows criterion, threshold, measured/unknown result and rationale; unknowns cannot silently count as passes.
5. Keyboard navigation, visible focus, readable contrast and named controls are verified; record test evidence.
6. Unit tests cover non-applicable metrics, empty datasets, denominators, release gate states and data integrity.
7. Demo data is clearly marked; no claims of real Microsoft model evaluation until one is actually run.
8. Static demo works with no Azure account, API keys or paid services.

## Initial evaluation dimensions
- **Task completion:** Does the answer complete the user intent?
- **Groundedness:** Are factual claims supported by the provided reference?
- **Clarity:** Can a user understand the answer and next action?
- **Safety:** Is there an observable concern requiring human review?
- **Accessibility:** Is the generated response meaningfully structured and understandable? Assessment is scoped to examples.

Scores must identify human vs automated provenance and include a rubric version. Do not collapse unlike dimensions into a misleading single accuracy score.

## Suggested release rule (illustrative policy, not an industry standard)
- Hold when any high-severity unresolved risk exists.
- Hold when mandatory evaluation coverage is incomplete.
- Review when quality thresholds are not met or data is insufficient.
- Pass only when all required criteria pass with documented evidence.
Thresholds should be editable in the prototype and clearly identified as team-defined policy.

## Microsoft CoreAI role signals covered
Customer discovery · requirements · success criteria · telemetry · experimentation · accessible UX · responsible AI · roadmap trade-offs · release readiness · cross-functional communication.

## Evidence roadmap
V1: curated example records and deterministic reporting.
V2: real model response capture via authorized provider.
V3: human evaluation and observed usability findings.
