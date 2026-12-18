// Management hierarchy: the club page lists the board by role, President first.
// Roles are free text, so they're matched by the words they contain.

import type { ManagementMember } from "@/lib/site-content";

export type Tier = { key: string; heading: string };

const tiers = [
  { key: "president", heading: "President", match: (r: string) => /^president\b/.test(r) },
  { key: "vice", heading: "Vice presidents", match: (r: string) => /vice[\s-]*president/.test(r) },
  {
    key: "officers",
    heading: "Club officers",
    match: (r: string) => /secretary|treasurer/.test(r),
  },
  {
    key: "team",
    heading: "Team leadership",
    match: (r: string) => /captain|coach/.test(r),
  },
  {
    key: "club-managers",
    heading: "Club managers",
    match: (r: string) => /club\s*manager/.test(r),
  },
  {
    key: "event-managers",
    heading: "Event managers",
    match: (r: string) => /event\s*(manager|coordinator)/.test(r),
  },
  {
    key: "managers",
    heading: "Managers",
    match: (r: string) => /manager|coordinator/.test(r),
  },
  { key: "advisers", heading: "Advisers", match: (r: string) => /advis/.test(r) },
] as const;

const otherTier = { key: "other", heading: "Board members" };

function tierIndex(role: string) {
  const r = role.trim().toLowerCase();
  const i = tiers.findIndex((t) => t.match(r));
  return i === -1 ? tiers.length : i;
}

// Within a tier: captain before vice-captain, then the admin's order, then name.
function withinTier(a: ManagementMember, b: ManagementMember) {
  const vice = (m: ManagementMember) => (/vice/i.test(m.role) ? 1 : 0);
  return vice(a) - vice(b) || a.sort_order - b.sort_order || a.name.localeCompare(b.name);
}

/** All members in hierarchy order. */
export function sortByHierarchy<T extends ManagementMember>(members: T[]) {
  return [...members].sort((a, b) => tierIndex(a.role) - tierIndex(b.role) || withinTier(a, b));
}

/** Members grouped into tiers, top of the hierarchy first. Empty tiers are left out. */
export function groupByHierarchy<T extends ManagementMember>(members: T[]) {
  const groups: { tier: Tier; members: T[] }[] = [];
  for (const member of sortByHierarchy(members)) {
    const i = tierIndex(member.role);
    const tier = i < tiers.length ? tiers[i] : otherTier;
    const last = groups[groups.length - 1];
    if (last && last.tier.key === tier.key) last.members.push(member);
    else groups.push({ tier: { key: tier.key, heading: tier.heading }, members: [member] });
  }
  return groups;
}
