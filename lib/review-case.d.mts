export const reviewCases: {id:string;name:string}[];
export function reviewCase(id:string): {
  input:string; failures:string[]; accepted:boolean; count:number; total:number; decision:string; authority:string; submitted:string;
};
