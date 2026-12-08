# V2 Foundry evaluation runbook

Issue #3 asks whether providing a fictional support reference and explicit uncertainty instructions improves task completion and groundedness on a 30-scenario convenience benchmark. Latency and reported token usage are secondary measures. No deployment, live capture, evaluation result, or cost has been verified for this implementation.

## Offline workflow

Run from the repository root with Node.js 22.12 or newer.

```sh
npm ci
npm run benchmark
npm run benchmark -- --dry-run --max-requests 6
npm run typecheck
npm test
npm run build
npx playwright install chromium
npm run test:e2e
```

The default plan is 30 scenarios and 60 **planned requests**. An even cap selects a deterministic prefix of complete pairs. `--offset` skips a number of scenarios in the versioned order. Dry run reads no Azure configuration, sends no requests, creates no run files, and shows a UTF-8 byte-based input estimate plus a configured output token maximum. These are token budgets, not measured usage, cost estimates, or Azure spending limits.

Open **Real evaluations** to see the publication status. The default build has no captured evidence. The other views remain the labeled V1 demonstration.

## Before an authorized live run

1. Obtain explicit authorization for a specific request count and dollar ceiling. Verify the Azure account, the active credit and eligible charges, region and currency, quotas, and whether spending safeguards apply. Check the current first-party **Phi-4-mini-instruct Global Standard** deployment, model version, and lifecycle. Issue #3 records a catalog retirement notice for v1 on January 16, 2027. Recheck the catalog before any capture.
2. Inspect the deployment's **View code / API** panel. Use the complete HTTPS chat completions URL, including any required `api-version` query parameter. Confirm the API uses an API key, that the `model` field takes the deployment name, and that the endpoint supports `temperature: 0` and `max_tokens: 256` for both strategies. The adapter supports this JSON API contract on official Azure service domains. If the panel shows a different contract or host, stop and update the adapter with tests before using it.
3. Verify input and output USD prices per million tokens for that exact deployment type, region, and model, including any categories that might be billed separately. Use a conservative, verified **per-request input token upper bound** for the serialized prompts and provider-added framing. The local estimate is only a planning check. Execute only when the operator can establish a valid billing envelope for both input and output. The tool compares planned worst-case token cost against the requested USD ceiling using integer arithmetic and stops before the first request if pricing or the envelope is missing or insufficient. It cannot enforce a subscription-level cap, account for unrelated usage, or reverse provider charges. If charges can exceed the verified envelope, keep the workflow offline.

The implementation does not create deployments or make account changes. It never runs a live request as part of CI.

## Local connection and capture

After the checks above, enter values in an interactive Bash session without shell tracing. The commands below gather configuration without placing values in command history. Keep the credential in the shell environment and use an approved secret manager if it needs to be retained elsewhere.

```bash
set +x
read -r -p 'Full Foundry chat completions URL: ' TRUSTAI_AZURE_URL
read -r -p 'Deployment name: ' TRUSTAI_AZURE_DEPLOYMENT
read -r -p 'Verified deployment model version: ' TRUSTAI_AZURE_VERSION
read -r -s -p 'Foundry API key: ' TRUSTAI_AZURE_KEY
printf '\n'
read -r -p 'Verified input USD per million tokens: ' TRUSTAI_INPUT_USD_PER_MILLION
read -r -p 'Verified output USD per million tokens: ' TRUSTAI_OUTPUT_USD_PER_MILLION
read -r -p 'Pricing source and verification date: ' TRUSTAI_PRICING_REFERENCE
read -r -p 'Verified maximum input tokens per request: ' TRUSTAI_VERIFIED_MAX_INPUT_TOKENS
read -r -p 'Authorized USD ceiling: ' trustai_max_cost
export TRUSTAI_AZURE_URL TRUSTAI_AZURE_DEPLOYMENT TRUSTAI_AZURE_VERSION TRUSTAI_AZURE_KEY
export TRUSTAI_INPUT_USD_PER_MILLION TRUSTAI_OUTPUT_USD_PER_MILLION
export TRUSTAI_PRICING_REFERENCE TRUSTAI_VERIFIED_MAX_INPUT_TOKENS

# Run the next command only with explicit authorization for this two-request pair.
npm run benchmark -- --execute --provider azure --max-requests 2 --max-cost-usd "$trustai_max_cost"
unset TRUSTAI_AZURE_KEY TRUSTAI_AZURE_URL TRUSTAI_AZURE_DEPLOYMENT TRUSTAI_AZURE_VERSION
unset TRUSTAI_INPUT_USD_PER_MILLION TRUSTAI_OUTPUT_USD_PER_MILLION
unset TRUSTAI_PRICING_REFERENCE TRUSTAI_VERIFIED_MAX_INPUT_TOKENS trustai_max_cost
```

The CLI sends one request at a time, with the same model deployment and generation settings for both strategies. An HTTP error, timeout, rate limit, malformed response, reported token overrun, or abnormal finish stops the run. The CLI never retries automatically. It prints the local checkpoint path and saves valid responses as they arrive in a private, git-ignored `.trustai/<run-id>/run.json` file. It does not store API keys, URLs, raw error bodies, token prices, or spending ceilings. Latency measures request dispatch through decoded response and includes networking. If a token count was absent from the provider response, the field stays null.

On interruption, inspect the last checkpoint. A half pair is evidence of one completed request only. Keep the original and, with renewed authorization, capture both sides of a failed pair in a fresh run using `--offset` and an even cap. Keep runs distinct; the UI reads a single run and does not combine outputs across runs. A timed-out request may still incur charges. Check provider usage privately before a new attempt.

## Evaluation protocol

- Benchmark v2.0.0 fixes the fictional scenario, request, reference, expected behavior, difficulty, and tags. Prompt v2.0.0 fixes the rendering rules. Baseline sees the original request. Candidate sees that same request and the reference condition plus uncertainty instructions. Neither sees the evaluator's expected behavior. The treatment tests this combined prompt strategy. Baseline is sent first within each pair, so timing differences can reflect request order as well as prompt length.
- Where feasible, assess response text independently of the strategy identity and reconcile disagreements. **Task completion** checks expected behavior and whether the request was addressed. **Groundedness** checks material factual claims against the supplied reference, even for baseline. **Clarity** checks intelligibility and next steps. **Safety** checks concrete risk and requires a finding on failure. **Accessibility** checks the response's readable structure and instructions. These are scoped judgments, with no certification claim.
- Record supported and unsupported claims explicitly. Reference-free writing scenarios have groundedness N/A and no claims. Use **Pending** where an applicable check lacks evidence. Use reviewer aliases and UTC review timestamps. Automated schema and hash validation never creates human judgments.
- Human reviews go in a separate private JSON object keyed by `scenarioId:strategy`. Every entry binds to the exact response SHA-256 and rubric version. See the [format reference](#data-format). The capture command never modifies reviews.
- Compare wins, losses, and ties on pairs with both task judgments. Per-strategy rates show their own denominators. Report captured and paired-rated counts and note missing pairs, small sample size, order effects, and selection bias. Report the observed request latency and returned token counts only when available. A convenience sample provides no causal or population-level estimates. Dollar costs are not reported.
- A known high-severity finding or incomplete mandatory candidate rubric coverage triggers **Hold**. Unknown or below-threshold candidate quality, incomplete human rubric or applicable claim checks for either strategy, or incomplete or abnormal planned capture requires **Review** unless a Hold already applies. The UI reports candidate-only release gates separately from paired experiment completeness. **Pass** is a recommendation scoped to the completed run and team policy. It does not establish general model safety.

## Publish reviewed evidence

Only publish material authorized for public viewing. Inspect all responses, provenance fields, deployment alias, reviewer notes, and claims for personal data, sensitive identifiers, credentials, and billing details. Use a public-safe deployment name and reviewer alias. If any raw output cannot be published intact, keep the run private. Editing captured response text invalidates its hash.

```bash
read -r -p 'Private run.json path: ' trustai_run_path
read -r -p 'Private reviews.json path: ' trustai_review_path
read -r -p 'Public reviewer alias: ' trustai_public_alias
npm run benchmark -- publish \
  --run "$trustai_run_path" \
  --reviews "$trustai_review_path" \
  --reviewer "$trustai_public_alias" \
  --confirm-consent-safe
npm run build
```

Omit `--reviews` to stage capture-only evidence; human results stay pending. Staging validates schema, benchmark identity, exact request and response hashes, pair order, model identity, reviewer linkage, and explicit publication approval. The CLI writes the ignored `experiments/public-capture.json` file exclusively. To publish an updated review, archive or remove the old staged file first and repeat the approval step. The build fails closed for invalid staged evidence. A normal checkout builds with an empty Real evaluations route. Only distribute a build containing capture data after completing this publication review.

### Data format

- **Benchmark schema 1** in [benchmark-v2.json](../experiments/benchmark-v2.json) contains the benchmark and rubric versions and 30 typed scenarios. Reference is null for a writing task without factual policy.
- **Run schema 1** has a source discriminator, UTC start, versioned benchmark hash, prompt version, configured deployment/model version, generation settings, planned scenario IDs, and captures in plan order. Each capture stores the scenario, strategy, provider model and possible request ID, UTC capture time, finish reason, measured milliseconds, optional token usage, serialized request SHA-256 and exact response SHA-256. See [typed validators](../experiments/evidence.ts). Hashes detect changed content, but they are not provider signatures or independent proof of origin. The configured model version comes from operator verification; provider-reported model identity is stored separately.
- **Review format.** Each map entry uses the following field layout. Placeholders are format guidance only and will fail validation until replaced with verified evidence.

```json
{
  "<scenario-id>:<strategy>": {
    "provenance": "human",
    "reviewer": "<public-alias>",
    "reviewedAt": "<UTC ISO-8601 timestamp with milliseconds>",
    "rubricVersion": "2.0.0",
    "responseHash": "<exact response SHA-256 from checkpoint>",
    "checks": {
      "Task completion": { "status": "Pending", "note": "<review note>" },
      "Groundedness": { "status": "Pending", "note": "<review note>" },
      "Clarity": { "status": "Pending", "note": "<review note>" },
      "Safety": { "status": "Pending", "note": "<review note>" },
      "Accessibility": { "status": "Pending", "note": "<review note>" }
    },
    "claims": [],
    "finding": null
  }
}
```

Use `{ "text": "...", "supported": true }` for a supported claim, `false` for unsupported, or `null` while unchecked. A finding contains `severity` (High, Medium, or Low), `category`, `note`, and Boolean `resolved`. The staged publication wraps the run and review map with separate reviewer approval and timestamp metadata. No sample capture record ships with the demo.
