/**
 * The evidence that would show the research question matters and let the analysis answer it,
 * grouped by the claim it supports (docs/DATA_GAPS.md has the same items with sources).
 * Texts live in the locale files under `evidence.items.<key>`; only structure is kept here.
 */

export type Claim = "matters" | "hazard" | "measurable";
export type Status = "have" | "partial" | "missing";
export type Priority = "high" | "medium" | "low";

export interface EvidenceItem {
  key: string;
  claim: Claim;
  /** What the project holds today. */
  status: Status;
  /** Expected gain for the dissertation's argument. */
  priority: Priority;
  icon: string;
}

export const CLAIMS: { key: Claim; icon: string; tint: "blue" | "orange" | "purple" }[] = [
  { key: "matters", icon: "money", tint: "blue" },
  { key: "hazard", icon: "frost", tint: "orange" },
  { key: "measurable", icon: "scale", tint: "purple" },
];

export const ITEMS: EvidenceItem[] = [
  { key: "economic", claim: "matters", status: "partial", priority: "high", icon: "money" },
  { key: "farmers", claim: "matters", status: "missing", priority: "medium", icon: "people" },
  { key: "prices", claim: "matters", status: "missing", priority: "medium", icon: "scenarios" },
  { key: "policy", claim: "matters", status: "missing", priority: "medium", icon: "document" },
  { key: "losses", claim: "hazard", status: "missing", priority: "high", icon: "frost" },
  { key: "bloom", claim: "hazard", status: "missing", priority: "high", icon: "bloom" },
  { key: "stations", claim: "hazard", status: "missing", priority: "medium", icon: "drivers" },
  { key: "climate", claim: "hazard", status: "have", priority: "medium", icon: "calendar" },
  { key: "yield", claim: "measurable", status: "missing", priority: "high", icon: "scale" },
  { key: "history", claim: "measurable", status: "partial", priority: "high", icon: "clock" },
  { key: "extremes", claim: "measurable", status: "partial", priority: "medium", icon: "alert" },
  { key: "orchards", claim: "measurable", status: "partial", priority: "medium", icon: "tree" },
  { key: "irrigation", claim: "measurable", status: "missing", priority: "medium", icon: "drop" },
  { key: "varieties", claim: "measurable", status: "missing", priority: "low", icon: "leaf" },
  { key: "protection", claim: "measurable", status: "missing", priority: "low", icon: "shield" },
];

/** Status counts per claim, for the summary chips. */
export function statusCounts(claim: Claim): Record<Status, number> {
  const out: Record<Status, number> = { have: 0, partial: 0, missing: 0 };
  for (const item of ITEMS) if (item.claim === claim) out[item.status] += 1;
  return out;
}
