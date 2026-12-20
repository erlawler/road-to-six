import type {FootballState} from "./football-store.mjs";
export type Prospective = {
  games: {week:number; opponent:string; capturedAt:string; kickoffAt:string; dataVersion:string; model:string;
    football:number; market:number|null; blend:number; outcome:number|null}[];
  invalid:number; paired:number; football:number|null; market:number|null; blend:number|null; available:boolean;
};
export function readProspective(env:{DB?:D1Database}, state:FootballState, now:number):Promise<Prospective>;
