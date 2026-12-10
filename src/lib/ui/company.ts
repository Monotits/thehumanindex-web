/**
 * SEC EDGAR company names carry ticker suffixes and legal noise, e.g.
 * "Albemarle Corp (alb, Alb-pa)" or "Fiscalnote Holdings, Inc. (note, Notew)".
 * Strip the trailing ticker list for display; keep the legal name otherwise.
 */
export function displayCompany(name: string | null | undefined): string {
  if (!name) return '';
  return name
    .replace(/\s*\((?:[A-Za-z0-9.\-]{1,8})(?:\s*,\s*[A-Za-z0-9.\-]{1,10})*\)\s*$/, '')
    .trim();
}
