// The visitor query never selects spend. A separate aggregate is available to
// the authenticated operator only. Neither query reads individual request IDs.
type Day = { day:string; attempts:number; validated:number; fallbacks:number; medianMs:number; p95Ms:number|null };

export async function aiTrends(db: D1Database | undefined, now: number, operator = false) {
  if (!db) return null;
  const since = new Date(now - 7 * 86400000).toISOString();
  const until = new Date(now).toISOString();
  try {
    const costColumn = operator ? ", estimated_cost_micros" : "";
    const totalColumn = operator ? ", SUM(estimated_cost_micros) AS estimatedMicros" : "";
    const result = await db.prepare(`WITH daily AS (
      SELECT substr(created_at, 1, 10) AS day, mode, validation_status, latency_ms ${costColumn},
        row_number() OVER (PARTITION BY substr(created_at,1,10) ORDER BY latency_ms) AS place,
        count(*) OVER (PARTITION BY substr(created_at,1,10)) AS n
      FROM ai_run_ledger
      WHERE created_at >= ? AND created_at <= ? AND mode IN ('ai','deterministic')
    )
    SELECT day, COUNT(*) AS attempts,
      SUM(CASE WHEN mode='ai' AND validation_status='passed' THEN 1 ELSE 0 END) AS validated,
      SUM(CASE WHEN mode='deterministic' THEN 1 ELSE 0 END) AS fallbacks,
      AVG(CASE WHEN place IN ((n+1)/2, (n+2)/2) THEN latency_ms END) AS medianMs,
      MAX(CASE WHEN n >= 30 AND place = (95*n+99)/100 THEN latency_ms END) AS p95Ms
      ${totalColumn}
    FROM daily GROUP BY day ORDER BY day DESC LIMIT 8`).bind(since, until).all<Day & { estimatedMicros?:number }>();
    if (!Array.isArray(result.results)) return null;
    const rows = [];
    for (const item of result.results) {
      const {day, attempts, validated, fallbacks, medianMs, p95Ms} = item;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || day < since.slice(0,10) || day > until.slice(0,10)
        || ![attempts,validated,fallbacks].every(v => Number.isSafeInteger(v) && v >= 0)
        || attempts === 0 || attempts !== validated + fallbacks || !Number.isFinite(medianMs) || medianMs < 0
        || (attempts < 30 ? p95Ms !== null : p95Ms === null || !Number.isSafeInteger(p95Ms) || p95Ms < medianMs)) return null;
      const row = {day, attempts, validated, fallbacks, medianMs, p95Ms};
      if (!operator) rows.push(row);
      else {
        const cost = item.estimatedMicros;
        if (typeof cost !== "number" || !Number.isSafeInteger(cost) || cost < 0) return null;
        rows.push({ ...row, estimatedUsd: cost / 1e6, usdPerValidated: validated ? cost / 1e6 / validated : null });
      }
    }
    return rows;
  } catch {
    return null;
  }
}
