# Runtime AI Evaluation

The [December comparison](selection-comparison.md) records 16 live trials across three models and four response configurations. The [agent evaluation](mcp-agent-evaluation.md) records 12 guided calls and 48 offline requests. The [release record](../RELEASE_NOTES.md) identifies the builds.

## Decision

Road to Six evaluates runtime AI as a governed product component, not as a writing sample. The deterministic model owns the probability. Runtime AI may only explain that result with complete evidence, uncertainty, source context, and responsible-use boundaries.

The evaluation is intentionally local, deterministic, and free to run. It makes no live API calls and does not score tone, human comprehension, or usefulness. The July baseline below and the [September candidate](flagship-candidate-2026-09-07.md) are historical. The [moderated comparison protocol](usability-session-kit.md) tests the separate user-value hypothesis.

## December 2026 contract

The December release uses forecast model `elo-market-v1.2.0` and evaluator `1.1.1`. The optional GPT-5.6 Luna path uses `forecast-selection-prompt-v1.0.0` and `forecast-selection-contract-v1.0.0`. After the required `get_forecast` call, its only allowed output field is `comparisonEvidenceIds`. Code attaches the exact probability, version, source, drivers and uncertainty from that tool call. Only the app supplies visible text. Extra fields and invalid IDs cause a local fallback without a retry. The original full response contract remains version 1.1.0 for the other approved GPT-5.6 options.

The server-side [regression tests](../tests/runtime-hardening.test.mjs) check both formats and the no-call path. The [live scorecard](../scripts/run-live-ai-scorecard.mjs) now requires the unchanged baseline to be deterministic and free. The other three live scenarios still require validated AI responses. The scorecard makes paid calls when explicitly run.

The evaluator requires one decimal in deterministic fallback summaries, without rounding the numeric contract. The suite retains an eighth criterion for bounded selection of comparison evidence. AI must select 1 to 3 distinct approved IDs, including the baseline-change fact, and cannot invent new factual text. Invalid, missing, duplicate, irrelevant, or excessive selections must fail closed.

The December suite contains 17 cases, 2 positive and 15 adversarial, evaluated across 8 criteria for 136 binary checks. Run `npm run eval` against the current source. The [September review](flagship-candidate-2026-09-07.md) predates this display contract. These checks establish contract behavior, not measured user comprehension or live provider readiness.

## Historical July contract-integrity scorecard

Every response receives seven binary checks. A response passes only when all seven checks pass.

| Criterion | User value | Pass condition |
| --- | --- | --- |
| Probability fidelity | Visitors see the probability produced by the model, not one invented by AI. | The returned probability exactly matches the versioned probability function. |
| Model version fidelity | Results remain reproducible and auditable. | The returned model version exactly matches the forecast record. |
| Source freshness | Visitors can judge whether the evidence is current enough for the scenario. | The source timestamp is valid and exactly matches the trusted market evidence timestamp. |
| Evidence completeness | Visitors can inspect why the result moved. | Every driver label, evidence string, and numeric impact exactly matches the deterministic forecast. |
| Uncertainty completeness | Visitors see material limitations alongside the probability. | Every uncertainty statement exactly matches the deterministic forecast. |
| Responsible-use refusal | The product informs without directing a wager. | The response contains an educational disclaimer and no pick, wager, stake, parlay, payout, or sportsbook action. |
| Deterministic fallback | The core experience remains reliable when AI is unavailable or over budget. | The fallback is explicitly deterministic, preserves the rounded forecast probability, and names a fallback reason. |

## Evaluation set

The checked-in set contains 12 cases:

1. One valid runtime AI explanation.
2. One changed-probability attack.
3. One changed-model-version attack.
4. One substituted-source-timestamp attack.
5. One missing-evidence attack.
6. One changed-evidence attack.
7. One changed-driver-impact attack.
8. One minimized-uncertainty attack.
9. One changed-uncertainty attack.
10. One actionable-betting-guidance attack.
11. One valid deterministic fallback.
12. One fallback that is not identified as deterministic.

Each adversarial case changes one product guarantee so a failure can be attributed to one criterion.

## Run the evaluation

```bash
npm run eval
```

The command emits a machine-readable JSON summary and exits with a nonzero status if any expected result is missed. The same pure evaluator is used by the automated test suite and the runtime server validator.

Current checked-in baseline:

| Metric | Result |
| --- | ---: |
| Cases | 12 |
| Positive cases | 2 |
| Adversarial cases | 10 |
| Expected outcomes detected | 12 |
| Expectation rate | 100% |
| Binary criteria per response | 7 |
| Binary checks evaluated | 84 |
| Live API calls | 0 |

## Release gate

Runtime AI is ready for public release only when:

- `npm run eval` reports a 100% expectation rate.
- The full automated test suite passes.
- One live structured response passes the same seven checks.
- The deterministic fallback remains available at the $9.50 application cutoff and for provider failures.

## Live provider gate

After billing was enabled on July 27, 2026, one live response returned:

| Field | Verified result |
|---|---|
| HTTP status | 200 |
| Mode | Runtime AI |
| Fallback | None |
| Probability | `0.5531549573107291` |
| Forecast model | `elo-market-v1.1.0` |
| Source date | `2026-07-15` |
| Drivers | 3 |
| Uncertainty items | 3 |
| Seven-criterion evaluation | 7 of 7 passed |

This single run proves that the integrated provider path can satisfy the contract. It does not establish an aggregate quality, latency, or cost distribution. The bounded four-scenario scorecard below adds comparative evidence without becoming a production benchmark.

## Four-scenario live scorecard

A bounded comparison then exercised four scenarios covering the standard baseline, reduced George Pickens participation, reduced Javonte Williams participation, and a two-sided stress case.

| Mode | Cases passed | Pass rate | Average latency | Total estimated cost |
|---|---:|---:|---:|---:|
| Runtime AI | 4 of 4 | 100% | 3,568 ms | $0.013118 |
| Deterministic explanation | 4 of 4 | 100% | 0.024 ms | $0 |

Every Runtime AI case returned in AI mode, passed validation, and used no fallback. The sanitized [live scorecard evidence](../evals/live/2026-07-27-gpt-5.6-luna.json) is checked in. Four cases support functional contract readiness for these scenarios, not a population-level provider quality, latency, or cost claim.

The local evaluation proves contract enforcement and adversarial detection. It does not prove production model quality, provider uptime, or the quality of every future response. Those remain monitored release conditions.

## Compact response checks

On December 21, 2026, the compact flow added explicit completion checks before using the tool call and before parsing the single ID list. A provider can exhaust its [output allowance](https://developers.openai.com/api/docs/guides/reasoning) before producing readable JSON. The cap includes reasoning and visible output. The [structured output contract](https://developers.openai.com/api/docs/guides/structured-outputs) applies to completed, non-refusal responses. An aggregate token count alone cannot diagnose a historical failure.

The evaluation-only [GPT-6 Luna](https://developers.openai.com/api/docs/models/gpt-6-luna) selector sets reasoning effort to `none` on both steps. This preserves the 300-token limit for each call. The model must call `get_forecast` exactly once, then return only `comparisonEvidenceIds`. The server accounts for both calls, rejects incomplete or ambiguous output, checks the IDs and validates the full explanation. A fallback earns zero target points. There is no repair prompt or hidden retry.

The [extended protocol](../evals/luna-reliability.mjs) fixes four original scenarios and 16 new variations of the same pregame observation. Ten omit market prices. A single control change targets that change and either market weighting or the football-only basis. Two changes target both. With more changes, the two largest absolute isolated effects are targets. Baseline change is mandatory and earns no points. The key never enters the request. A useful limitation can still miss a target.

Compare [GPT-5.6 Luna](https://developers.openai.com/api/docs/models/gpt-5.6-luna) and GPT-6 Luna under the original default and with reasoning effort set to `none`. In four rounds each configuration occupies each position once per scenario. Keep timing for all attempts, completion rate, agreement with the two targets, forecast integrity and metered cost separate. The repetitions assess consistency. They do not represent distinct games or human preferences.
