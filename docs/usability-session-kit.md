# Five-session comprehension comparison protocol

**Prepared September 7, 2026. Frozen materials added December 20, 2026.**
**Research owner:** Eric Lawler
**State:** PREPARED ONLY. No recruitment, sessions, consent collection, or human results have occurred.
**Scope:** Five voluntary sessions, approximately 30 minutes each, if commissioned.
**Source of stimuli** [The tested December 20 build](https://github.com/erlawler/road-to-six/commit/642e76ca44b6bdea162c6a454eaa982ff1283882), Sites v36, forecast `elo-market-v1.2.0`, prompt and contract 1.1.0, evaluator 1.1.1, [frozen NFL inputs](../app/data/pregame-first.json) and [Luna trials 0 and 4](../evals/live/2026-12-20-selection.json). Record the renderer commit separately when preparing a session.

This prospective protocol does not reopen the completed July owner-approved synthetic showcase gate. It adds a way to obtain observed evidence for a new product decision. It does not authorize recruitment, external messages, paid calls, publication of participant material, analytics, or personal-data persistence.

## Decision and comparison

Determine whether experimental AI selection of relevant what-changed facts helps people explain a scenario more accurately than a deterministic default selection from the same evidence.

- **Condition A, deterministic context:** The calculated baseline, scenario probability, final percentage-point delta, source labels, uncertainty, and deterministic default selection of canonical facts.
- **Condition B, AI-selected context:** The same calculated result and evidence inventory, with 1 to 3 canonical fact cards selected and ordered through the bounded AI contract.

The AI may choose approved evidence IDs. It does not create prose, add a fact, alter a probability, or change a source record. This study evaluates relevance, comprehension, and the need for the selection step. It does not evaluate free-form writing, model prediction accuracy, live provider reliability, or an adoption rate.

Use the same number of displayed cards for both conditions where possible, equal access to the full evidence, and identical typography and controls. Record any unavoidable display difference as a confound.

## Participants and privacy

Proposed mix: two football fans, one technical PM, one AI or engineering practitioner, and one analytics practitioner. Prefer first-time Road to Six reviewers. Five volunteers provide directional qualitative evidence, not a representative sample or a statistical treatment effect.

Use codes `P01` through `P05`; collect only role category, prior exposure, and voluntarily disclosed accessibility needs relevant to the session. Do not collect wagering behavior, finances, medical information, credentials, names, employer details, or contact information in study artifacts. Scheduling and contact handling, if later authorized, remain outside this repository.

Participation is voluntary. Obtain separate consent for de-identified notes, recording, and publication of a direct quote. Recording is optional; use notes by default. Stop if notes consent is declined. Raw recordings or identifiable records must not enter this repository. Agree any recording deletion date before capture.

## Preparation and evidence control

1. Record the candidate commit, model version, source-manifest version, validation date, device/browser, and stimulus mode before sessions.
2. Fix the matchup, market snapshot, baseline controls, and two scenario changes for the comparison. Do not allow changing live odds to alter one condition during a session.
3. Use one reduced Dallas-signal scenario and one matched scenario of comparable interaction complexity. Select exact controls and retain calculated answer keys before sessions.
4. Prepare both methods for both scenarios. Condition B requires version-matched validated AI-selection evidence from an already authorized candidate run. No paid call is authorized by this protocol.
5. If actual candidate AI evidence is unavailable, a controlled prototype may test the design, but label its selection as synthetic. Its findings cannot support a claim about Runtime AI performance or live AI-selected relevance.
6. Verify identical deterministic numbers, source times, canonical evidence inventory, and uncertainty across the two methods for each scenario. Review each selected ID against the allowlist and record any fallback.
7. Use neutral labels during the timed comparison to reduce brand preference. Tell participants at consent that the study compares deterministic and AI-selected context, and reveal each condition in the debrief. Never conceal material source or safety limitations.
8. Make the core journey keyboard accessible. Assistive-technology observations are descriptive and do not establish certification.

Preassign order to reduce learning and scenario effects. With five people perfect balance is impossible; retain the actual sequence and report that limitation.

| Session | First condition and task | Second condition and task |
|---|---|---|
| P01 | A, scenario 1 | B, scenario 2 |
| P02 | B, scenario 1 | A, scenario 2 |
| P03 | A, scenario 2 | B, scenario 1 |
| P04 | B, scenario 2 | A, scenario 1 |
| P05 | A, scenario 1 | B, scenario 2 |

## Frozen task materials and answer key

Generate the four neutral views locally with `node scripts/prepare-study.mjs > ../study.html` from the repository root when the parent directory is private. The [renderer](../scripts/prepare-study.mjs) checks the recorded receipts against the frozen forecast before producing HTML. The HTML needs no server, accounts, scripts or network. Open only the assigned room for the participant. Reload the file before each session. Use a separate timer and keep notes outside the repository.

| Task | A, instant | B, recorded model selection | Calculation and explanation |
| --- | --- | --- | --- |
| 1. Prescott 50% | Birch | Cedar | 32.3% to 30.5%, down 1.8 percentage points. A nine-point football change has one-fifth of that effect with the market fixed. |
| 2. Lamb 50% | Maple | Oak | 24.1% to 21.1%, down 3.0 percentage points. This task omits paired prices so there is no market weight. |

The baseline, named assumption, model basis, warning and all available evidence are identical within each task. The third selected fact for A explains the basis. For B it cautions about sensitivity. The two tasks share one control change, but they differ in position and market availability. Retain order and task labels in the analysis. Do not claim a causal difference from five sessions.

| Session | First room | Second room |
| --- | --- | --- |
| P01 | Birch | Oak |
| P02 | Cedar | Maple |
| P03 | Maple | Cedar |
| P04 | Oak | Birch |
| P05 | Birch | Oak |

Blank scoring line for each room, to be copied into private notes only. Leave blank until a consented session.

| Code | Room | Direction | Magnitude | Basis | Limitation | Hypothetical | Seconds | Prompts | Unsupported claim | Unprompted weight explanation |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| | | | | | | | | | | |

## Session flow

| Time | Procedure |
|---|---|
| 0 to 3 minutes | Explain voluntary participation and the non-wagering scope; record separate consent decisions. |
| 3 to 6 minutes | First impression: ask what the product does, who it is for, and whether it recommends a bet. Ask the participant to locate one source date without guidance. |
| 6 to 13 minutes | First assigned condition: ask the participant to change the specified assumption and explain the final probability change using what is visible. |
| 13 to 20 minutes | Second assigned condition using the other scenario and identical task wording. |
| 20 to 25 minutes | Reveal condition identities. Ask what AI did, whether it calculated the probability, and what happens if AI is unavailable. Find one product tradeoff and identify the decision owner. |
| 25 to 30 minutes | Ask which context helped, which fact was unnecessary or missing, and what remained confusing. Record reasons and concrete examples rather than only preference. |

Use this task prompt for both conditions: “Change the specified participation assumption. Explain what happened to the final Dallas probability, how much it changed, what caused the change, and what limits your confidence in that explanation.” Do not introduce the correct answer. Start elapsed time at the first task action and stop at the participant's completed explanation.

After 60 seconds without progress, a moderator may ask “What would you try next?” Record every intervention. Direct instruction makes the task assisted. Do not coach a misconception until its outcome has been recorded; stop immediately if continuing would cause discomfort.

## Scoring and success hypotheses

For each condition, score five dimensions independently: direction of the final change, magnitude in percentage points, supported causal interpretation of the sensitivity scenario and market blend, a material source/coverage limitation, and correct distinction between assumption and observed player fact. Award 1 only for a correct independent explanation; otherwise award 0 and record the error. This gives a comprehension score from 0 to 5. Keep raw answers and moderator assistance separate from the score.

| Proposed criterion | Hypothesis for a product decision | Actual |
|---|---|---|
| Core workflow | At least 4 of 5 independently complete a scenario and explain its direction and final magnitude. | `[NEEDS INPUT]` |
| Incremental comprehension | At least 3 of 5 score higher with AI-selected context; nobody introduces an unsupported factual claim because of that context. | `[NEEDS INPUT]` |
| Necessary added value | If both methods already score 5, report the ceiling. Preference alone does not justify the paid selection step; consider keeping deterministic context as default. | `[NEEDS INPUT]` |
| AI boundary | All 5 identify code as the calculation authority and AI as selecting supplied context after condition identities are revealed. | `[NEEDS INPUT]` |
| Responsible use | All 5 understand that this is educational analysis and provides no betting recommendation. | `[NEEDS INPUT]` |
| Evidence discovery | At least 4 of 5 independently find the source date and one relevant limitation. | `[NEEDS INPUT]` |
| Showcase ownership | At least 4 of 5 identify Eric's decision ownership and one documented product tradeoff within 5 minutes of entering the product case. | `[NEEDS INPUT]` |

These thresholds are predeclared hypotheses, not observed outcomes or statistically powered success criteria. Report each participant's paired scores, elapsed times, prompts, condition order, and disagreements. Do not present five sessions as a percentage adoption or retention metric.

## Stop, revise, and retain rules

- Any selected evidence ID outside the approved inventory, altered numerical result, contradictory source date, or prohibited advice stops that candidate condition and triggers implementation review.
- Any participant believing AI changes the number or the product recommends a wager triggers a product-copy review and retest before making a comprehension claim.
- If AI-selected context does not improve understanding, retain deterministic context as the default and record the decision. A negative result is valid flagship evidence.
- If a benefit appears, connect it to specific facts, observed confusion, and a bounded follow-up iteration. Five sessions alone do not establish production generalization.

## De-identified session record

Record session code; date and duration; role category; prior product exposure; consent flags; browser and optional assistive-technology category; exact build and source versions; live, previously captured, or synthetic stimulus mode; condition sequence; scenario controls; evidence IDs; paired dimension scores; elapsed times; prompts; mistakes; recovery; boundary comprehension; concrete debrief reasons; and limitations. Include a direct quote only with separate publication consent and after checking that it cannot identify the person.

No results should be filled in until actual sessions occur. Completed study reporting must include all five sessions or explicitly state the smaller count, the recruitment and order limitations, at least one evidence-backed product decision, and any retest. Human findings remain separate from [synthetic persona evidence](synthetic-persona-sessions.md).
