/**
 * Credit line for an indicator's catalog source. When the link goes to Our
 * World in Data, which republishes the series, say so: crediting only the
 * original survey next to an OWID link reads as a wrong link.
 */
export function catalogSourceLabel(org: string | null | undefined, url: string | null | undefined): string | null {
  if (!org) return null;
  const viaOwid = !!url && /^https?:\/\/(www\.)?ourworldindata\.org\//.test(url);
  return viaOwid && !/our world in data/i.test(org) ? `${org} via Our World in Data` : org;
}
