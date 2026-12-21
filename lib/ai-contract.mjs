import { buildComparisonEvidence } from "./scenario-comparison.mjs";

export const AI_MAX_INITIAL_OUTPUT_TOKENS = 300;
export const AI_MAX_GROUNDED_OUTPUT_TOKENS = 1200;
export const AI_PROMPT_VERSION = "forecast-explanation-prompt-v1.1.0";
export const AI_CONTRACT_VERSION = "forecast-explanation-contract-v1.1.0";
export const AI_EVAL_VERSION = "1.1.1";
export const SELECTION_PROMPT_VERSION = "forecast-selection-prompt-v1.0.0";
export const SELECTION_CONTRACT_VERSION = "forecast-selection-contract-v1.0.0";
export const APPROVED_OPENAI_MODELS = Object.freeze([
  "gpt-5.6-luna",
  "gpt-5.6-terra",
  "gpt-5.6-sol",
  "gpt-5.6",
]);

export const AI_VALIDATION_STATUSES = Object.freeze([
  "passed",
  "failed",
  "not_run",
]);

export const AI_FALLBACK_REASON_CODES = Object.freeze([
  "ai_not_configured",
  "unsupported_model",
  "rate_limit_unavailable",
  "rate_limited",
  "budget_ledger_unavailable",
  "budget_exhausted",
  "provider_timeout",
  "provider_http_error",
  "provider_unavailable",
  "tool_contract_violation",
  "output_limit_reached",
  "output_incomplete",
  "output_refused",
  "output_parse_failed",
  "output_validation_failed",
  "runtime_error",
  "request_body_too_large",
  "unsupported_content_type",
  "invalid_json",
  "invalid_controls",
  "unknown_game",
  "game_not_upcoming",
  "football_version_changed",
  "football_snapshot_stale",
]);

export function isApprovedOpenAIModel(model) {
  return typeof model === "string" && APPROVED_OPENAI_MODELS.includes(model);
}

// The contract also covers the evaluation-only selector. Eligibility is
// checked separately by isApprovedOpenAIModel before serving visitor requests.
export function runtimeContract(model) {
  const selectionOnly = model === "gpt-5.6-luna" || model === "gpt-6-luna";
  return {
    selectionOnly,
    promptVersion: selectionOnly ? SELECTION_PROMPT_VERSION : AI_PROMPT_VERSION,
    contractVersion: selectionOnly ? SELECTION_CONTRACT_VERSION : AI_CONTRACT_VERSION,
  };
}

export function buildForecastExplanationTool() {
  return {
    type: "function",
    name: "get_forecast",
    description: "Return the versioned probability result that must be used without alteration.",
    parameters: {
      type: "object",
      properties: {},
      required: [],
      additionalProperties: false,
    },
    strict: true,
  };
}

export function buildForecastExplanationInput({ game, controls, selectionOnly = false }) {
  return [
    {
      role: "system",
      content: selectionOnly
        ? "Call get_forecast for this educational scenario. Return only one to three distinct comparisonEvidenceIds from its evidence. Always include baseline_change. Prioritize context relevant to the changed assumptions and limitations. Never invent IDs, add text or recommend a wager."
        : "Explain an educational football forecast. Call get_forecast before explaining. Preserve the exact probability, model version, source timestamp, driver labels, driver evidence, driver impacts, and uncertainty returned by the tool. Select one to three distinct comparisonEvidenceIds from the tool evidence, always including baseline_change. Prioritize context relevant to the changed assumptions and limitations. Do not invent IDs or new factual text. Never recommend a bet, stake, payout, sportsbook, or action.",
    },
    {
      role: "user",
      content: `Explain the Dallas scenario for Week ${game.week} against ${game.opponentName}. The scenario assumptions are ${JSON.stringify(controls)}.`,
    },
  ];
}

export function buildForecastExplanationSchema(comparisonEvidence = []) {
  return {
    type: "object",
    properties: {
      summary: { type: "string" },
      comparisonEvidenceIds: {
        type: "array",
        items: { type: "string", enum: comparisonEvidence.length ? comparisonEvidence.map(({ id }) => id) : ["baseline_change"] },
        minItems: 1,
        maxItems: 3,
      },
      drivers: {
        type: "array",
        items: {
          type: "object",
          properties: {
            label: { type: "string" },
            evidence: { type: "string" },
            impact: { type: "number" },
          },
          required: ["label", "evidence", "impact"],
          additionalProperties: false,
        },
      },
      uncertainty: { type: "array", items: { type: "string" } },
      disclaimer: { type: "string" },
      probability: { type: "number" },
      modelVersion: { type: "string" },
      sourceUpdatedAt: { type: "string" },
    },
    required: [
      "summary",
      "comparisonEvidenceIds",
      "drivers",
      "uncertainty",
      "disclaimer",
      "probability",
      "modelVersion",
      "sourceUpdatedAt",
    ],
    additionalProperties: false,
  };
}

// The strict tool call and ID list need no open-ended reasoning. Reasoning
// shares the output cap with the JSON. Keep the same cap and schema for both
// models. This changes neither the public allowlist nor the full response.
function selectionOptions(model, selectionOnly) {
  return selectionOnly && model === "gpt-6-luna" ? { reasoning: { effort: "none" } } : {};
}

export function buildInitialForecastExplanationRequest({
  model,
  game,
  controls,
  selectionOnly = false,
}) {
  return {
    model,
    ...selectionOptions(model, selectionOnly),
    input: buildForecastExplanationInput({ game, controls, selectionOnly }),
    tools: [buildForecastExplanationTool()],
    tool_choice: { type: "function", name: "get_forecast" },
    max_output_tokens: AI_MAX_INITIAL_OUTPUT_TOKENS,
    store: false,
  };
}

export function buildGroundedForecastExplanationRequest({
  model,
  game,
  controls,
  selectionOnly = false,
  firstOutput,
  callId,
  forecast,
  sourceUpdatedAt,
}) {
  const validatedFunctionCall = firstOutput.find((item) => (
    item?.type === "function_call"
    && item.name === "get_forecast"
    && item.call_id === callId
  ));
  if (!validatedFunctionCall) {
    throw new Error("The validated get_forecast call is required");
  }
  const comparisonEvidence = buildComparisonEvidence({ forecast, controls, opponentStarName: game.opponentStarName });
  const schema = buildForecastExplanationSchema(comparisonEvidence);
  if (selectionOnly) {
    schema.properties = { comparisonEvidenceIds: schema.properties.comparisonEvidenceIds };
    schema.required = ["comparisonEvidenceIds"];
  }
  return {
    model,
    ...selectionOptions(model, selectionOnly),
    input: [
      ...buildForecastExplanationInput({ game, controls, selectionOnly }),
      validatedFunctionCall,
      {
        type: "function_call_output",
        call_id: callId,
        output: JSON.stringify({ forecast, sourceUpdatedAt, comparisonEvidence }),
      },
    ],
    text: {
      format: {
        type: "json_schema",
        name: selectionOnly ? "forecast_selection" : "forecast_explanation",
        strict: true,
        schema,
      },
    },
    max_output_tokens: selectionOnly ? 300 : AI_MAX_GROUNDED_OUTPUT_TOKENS,
    store: false,
  };
}
