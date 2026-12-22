/**
 * Splits the health log into sources the pipeline still calls and sources it
 * no longer does. v_data_source_health_latest keeps the last row of every
 * adapter that ever ran, so counting it directly reported retired adapters as
 * "active" and their months-old errors as current failures.
 *
 * Import-free so scripts/regression-check.cjs can run it.
 */

/** Every adapter runs daily; a week without an attempt means it was retired. */
const RETIRED_AFTER_DAYS = 7;

export function splitSources<T extends { source: string; last_attempt_at: string }>(
  rows: T[],
): { active: T[]; retired: T[] } {
  // Measured against the newest attempt, not the clock: if the whole pipeline
  // stops, every source must stay listed as active, not vanish as retired.
  const newest = Math.max(...rows.map(r => Date.parse(r.last_attempt_at)).filter(Number.isFinite));
  const isActive = (r: T) => newest - Date.parse(r.last_attempt_at) <= RETIRED_AFTER_DAYS * 86_400_000;
  return {
    active: rows.filter(isActive),
    retired: rows.filter(r => !isActive(r)).sort((a, b) => a.source.localeCompare(b.source)),
  };
}
