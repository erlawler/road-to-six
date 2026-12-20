import type {ScenarioControls, ForecastGame} from "./forecast.mjs";
export type ScenarioReply = {kind:"refuse"; message:string} | {
  kind:"explain"|"adjust"|"compare"|"reset"; next:ScenarioControls; message:string; steps:string[]; mix:string; model:string;
};
export function answerScenario(text:string, input:{game:ForecastGame;ratings:Record<string,number>;controls:ScenarioControls}):ScenarioReply;
