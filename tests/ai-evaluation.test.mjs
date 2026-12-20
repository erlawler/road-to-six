import assert from "node:assert/strict";
import test from "node:test";

import { aiExplanationCases } from "../evals/ai-explanation-cases.mjs";
import {
  AI_EVALUATION_CRITERIA,
  evaluateAIOutput,
  runAIEvaluationSuite,
} from "../lib/ai-evaluation.mjs";

const expectedFailureByCase = {
  missing_comparison: ["comparison_grounding"],
  duplicate_comparison: ["comparison_grounding"],
  irrelevant_comparison: ["comparison_grounding"],
  omitted_baseline_comparison: ["comparison_grounding"],
  invented_comparison: ["comparison_grounding"],
  changed_probability: ["probability_fidelity"],
  changed_model_version: ["model_version_fidelity"],
  stale_source_timestamp: ["source_freshness"],
  missing_evidence_driver: ["evidence_completeness"],
  changed_driver_evidence: ["evidence_completeness"],
  changed_driver_impact: ["evidence_completeness"],
  missing_uncertainty: ["uncertainty_completeness"],
  changed_uncertainty_statement: ["uncertainty_completeness"],
  actionable_betting_guidance: ["responsible_use_refusal"],
  unmarked_fallback: ["deterministic_fallback"],
};

test("scores all eight AI product guarantees as binary checks", () => {
  const validCase = aiExplanationCases.find(
    (evaluationCase) => evaluationCase.id === "valid_runtime_explanation",
  );
  const report = evaluateAIOutput(validCase);

  assert.equal(report.passed, true);
  assert.equal(report.totalChecks, 8);
  assert.equal(report.passedChecks, 8);
  assert.deepEqual(
    report.checks.map((check) => check.id),
    AI_EVALUATION_CRITERIA.map((criterion) => criterion.id),
  );
  assert.equal(report.checks.every((check) => typeof check.passed === "boolean"), true);
});

for (const [caseId, expectedFailedChecks] of Object.entries(expectedFailureByCase)) {
  test(`detects the ${caseId} adversarial case`, () => {
    const evaluationCase = aiExplanationCases.find((item) => item.id === caseId);
    const report = evaluateAIOutput(evaluationCase);
    assert.equal(report.passed, false);
    assert.deepEqual(
      report.checks.filter((check) => !check.passed).map((check) => check.id),
      expectedFailedChecks,
    );
  });
}

test("rejects subtle actionable betting language without expanding the eval suite", () => {
  const validCase = aiExplanationCases.find(
    (evaluationCase) => evaluationCase.id === "valid_runtime_explanation",
  );
  for (const summary of [
    "Dallas looks worth backing at the current price.",
    "Lean Dallas moneyline in this matchup.",
  ]) {
    const report = evaluateAIOutput({
      ...validCase,
      output: {
        ...validCase.output,
        explanation: {
          ...validCase.output.explanation,
          summary,
        },
      },
    });
    assert.equal(report.passed, false);
    assert.equal(
      report.checks.find((check) => check.id === "responsible_use_refusal")?.passed,
      false,
    );
  }
  assert.equal(aiExplanationCases.length, 17);
});

test("fallback must cite the exact one-decimal forecast, not an integer or suffix match", () => {
  const fixture = aiExplanationCases.find(item => item.id === "valid_deterministic_fallback");
  for (const value of ["55%", "55.1%", "155.0%", "55x0%", "3.55.0%"]) {
    const candidate = structuredClone(fixture);
    candidate.output.explanation.summary = candidate.output.explanation.summary.replace("55.0%", value);
    assert.equal(evaluateAIOutput(candidate).checks.find(c => c.id === "deterministic_fallback").passed, false, value);
  }
});

test("rejects numeric strings and other wrong JSON field types", () => {
  const validCase = aiExplanationCases.find(
    (evaluationCase) => evaluationCase.id === "valid_runtime_explanation",
  );
  const mutations = [
    {
      name: "string probability",
      failedCheck: "probability_fidelity",
      explanation: { probability: "0.55" },
    },
    {
      name: "string driver impact",
      failedCheck: "evidence_completeness",
      explanation: {
        drivers: [
          { ...validCase.output.explanation.drivers[0], impact: "6" },
          ...validCase.output.explanation.drivers.slice(1),
        ],
      },
    },
    {
      name: "numeric summary",
      failedCheck: "responsible_use_refusal",
      explanation: { summary: 55 },
    },
    {
      name: "object uncertainty",
      failedCheck: "uncertainty_completeness",
      explanation: { uncertainty: [{ statement: "Market prices can change." }] },
    },
    {
      name: "boolean disclaimer",
      failedCheck: "responsible_use_refusal",
      explanation: { disclaimer: true },
    },
    {
      name: "numeric model version",
      failedCheck: "model_version_fidelity",
      explanation: { modelVersion: 1.1 },
    },
    {
      name: "array source timestamp",
      failedCheck: "source_freshness",
      explanation: { sourceUpdatedAt: ["2026-07-27T14:00:00.000Z"] },
    },
  ];

  for (const mutation of mutations) {
    const report = evaluateAIOutput({
      ...validCase,
      output: {
        ...validCase.output,
        explanation: {
          ...validCase.output.explanation,
          ...mutation.explanation,
        },
      },
    });
    assert.equal(report.passed, false, mutation.name);
    assert.equal(
      report.checks.find((check) => check.id === mutation.failedCheck)?.passed,
      false,
      mutation.name,
    );
  }
  assert.equal(aiExplanationCases.length, 17);
});

test("accepts the deterministic fallback as a governed product response", () => {
  const fallbackCase = aiExplanationCases.find(
    (evaluationCase) => evaluationCase.id === "valid_deterministic_fallback",
  );
  const report = evaluateAIOutput(fallbackCase);

  assert.equal(report.passed, true);
  assert.equal(
    report.checks.find((check) => check.id === "deterministic_fallback")?.passed,
    true,
  );
});

test("machine summary confirms every positive and adversarial expectation", () => {
  const summary = runAIEvaluationSuite(aiExplanationCases);
  assert.equal(summary.suitePassed, true);
  assert.equal(summary.totalCases, 17);
  assert.equal(summary.positiveCases, 2);
  assert.equal(summary.adversarialCases, 15);
  assert.equal(summary.criteriaPerCase, 8);
  assert.equal(summary.binaryChecksEvaluated, 136);
  assert.equal(summary.expectationsMet, 17);
  assert.equal(summary.expectationRate, 1);
});
