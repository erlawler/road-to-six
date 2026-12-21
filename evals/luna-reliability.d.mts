import type { selectionCases, selectionInput } from "./selection-benchmark.mjs";

export const lunaCases: typeof selectionCases;
type Arm = { model:"gpt-5.6-luna" | "gpt-6-luna"; effort:"default" | "none" };
export const lunaArms: Arm[];
export const trialCount: number;
export function lunaTrial(ordinal:number): Arm & { round:number; index:number; caseId:string };
export function lunaInput(index:number): Omit<ReturnType<typeof selectionInput>,"rules">;
export function scoreLuna(index:number,ids:unknown): {valid:boolean;matches:number;possible:number};
