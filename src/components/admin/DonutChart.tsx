import { useId, useState } from "react";

import { formatMoney } from "@/lib/admin";

// Categorical colours in a fixed order (validated for colour-blind separation).
// A category keeps its colour by its place in the category list, never by rank.
export const CATEGORY_COLORS = [
  "#257de0",
  "#f47230",
  "#00b894",
  "#f2a600",
  "#ee7fac",
  "#008a17",
  "#6a4ce2",
  "#ec4647",
] as const;
const OTHER_COLOR = "#9aa3b2";

/** Colour for each category name, by its position in the full list of categories. */
export function categoryColors(allCategories: string[]) {
  const sorted = [...allCategories].sort((a, b) => a.localeCompare(b));
  return (name: string) => {
    const index = sorted.indexOf(name);
    return index >= 0 && index < CATEGORY_COLORS.length ? CATEGORY_COLORS[index] : OTHER_COLOR;
  };
}

type Slice = { name: string; amount: number; color: string };

const SIZE = 220;
const RADIUS = 84;
const STROKE = 26;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;
// Gap between slices, in the same units as the circle (about 2px at this size).
const GAP = 2.5;
// More slices than colours fold into "Other".
const MAX_SLICES = CATEGORY_COLORS.length;

/**
 * Ring chart of amounts by category with the total in the middle. Slices sweep
 * in once when it appears (not with reduced motion). Hovering or focusing a
 * slice or its legend row shows that category in the middle.
 */
export function DonutChart({
  title,
  rows,
  colorOf,
  emptyText,
}: {
  title: string;
  rows: { name: string; amount: number }[];
  colorOf: (name: string) => string;
  emptyText: string;
}) {
  const maskId = useId();
  const [active, setActive] = useState<string | null>(null);

  const positive = rows.filter((r) => r.amount > 0).sort((a, b) => b.amount - a.amount);
  const total = positive.reduce((sum, r) => sum + r.amount, 0);

  let slices: Slice[] = positive.map((r) => ({ ...r, color: colorOf(r.name) }));
  if (slices.length > MAX_SLICES) {
    const kept = slices.slice(0, MAX_SLICES - 1);
    const rest = slices.slice(MAX_SLICES - 1).reduce((sum, r) => sum + r.amount, 0);
    slices = [...kept, { name: "Everything else", amount: rest, color: OTHER_COLOR }];
  }

  const share = (amount: number) => (total ? (amount / total) * 100 : 0);
  const focus = slices.find((s) => s.name === active) ?? null;

  let offset = 0;
  const arcs = slices.map((slice) => {
    const length = (slice.amount / total) * CIRCUMFERENCE;
    const visible = slices.length > 1 ? Math.max(length - GAP, 0.5) : length;
    const arc = { ...slice, dash: `${visible} ${CIRCUMFERENCE - visible}`, offset: -offset };
    offset += length;
    return arc;
  });

  return (
    <figure className="rounded-md border border-border bg-card p-5">
      <figcaption className="font-display text-xl font-semibold text-navy">{title}</figcaption>
      {total === 0 ? (
        <p className="mt-6 text-sm text-muted-foreground">{emptyText}</p>
      ) : (
        <div className="mt-4 grid items-center gap-6 sm:grid-cols-[13.75rem_1fr]">
          <div className="relative mx-auto size-[13.75rem]">
            <svg
              viewBox={`0 0 ${SIZE} ${SIZE}`}
              className="size-full -rotate-90"
              role="img"
              aria-label={`${title}: ${slices
                .map((s) => `${s.name} ${formatMoney(s.amount)}`)
                .join(", ")}. Total ${formatMoney(total)}.`}
            >
              <defs>
                {/* The sweep: a ring that draws itself once, revealing the slices. */}
                <mask id={maskId}>
                  <circle
                    cx={SIZE / 2}
                    cy={SIZE / 2}
                    r={RADIUS}
                    fill="none"
                    stroke="white"
                    strokeWidth={STROKE + 12}
                    strokeDasharray={CIRCUMFERENCE}
                    className="animate-donut-sweep"
                    style={{ ["--donut-length" as string]: CIRCUMFERENCE }}
                  />
                </mask>
              </defs>
              <circle
                cx={SIZE / 2}
                cy={SIZE / 2}
                r={RADIUS}
                fill="none"
                stroke="var(--secondary)"
                strokeWidth={STROKE}
              />
              <g mask={`url(#${maskId})`}>
                {arcs.map((arc) => (
                  <circle
                    key={arc.name}
                    cx={SIZE / 2}
                    cy={SIZE / 2}
                    r={RADIUS}
                    fill="none"
                    stroke={arc.color}
                    strokeWidth={active === arc.name ? STROKE + 8 : STROKE}
                    strokeDasharray={arc.dash}
                    strokeDashoffset={arc.offset}
                    opacity={active && active !== arc.name ? 0.3 : 1}
                    className="cursor-pointer transition-[stroke-width,opacity] duration-200"
                    onMouseEnter={() => setActive(arc.name)}
                    onMouseLeave={() => setActive(null)}
                  >
                    <title>{`${arc.name}: ${formatMoney(arc.amount)} (${share(arc.amount).toFixed(1)}%)`}</title>
                  </circle>
                ))}
              </g>
            </svg>
            <div
              className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-10 text-center"
              aria-hidden
            >
              <span className="line-clamp-2 text-xs text-muted-foreground">
                {focus ? focus.name : "Total"}
              </span>
              <span className="font-display text-2xl leading-tight font-semibold text-navy tabular-nums">
                {formatMoney(focus ? focus.amount : total)}
              </span>
              {focus && (
                <span className="text-xs text-muted-foreground tabular-nums">
                  {share(focus.amount).toFixed(1)}%
                </span>
              )}
            </div>
          </div>

          <ul className="space-y-1" aria-label={`${title}, by category`}>
            {slices.map((slice) => (
              <li key={slice.name}>
                <button
                  type="button"
                  onMouseEnter={() => setActive(slice.name)}
                  onMouseLeave={() => setActive(null)}
                  onFocus={() => setActive(slice.name)}
                  onBlur={() => setActive(null)}
                  className={`grid w-full grid-cols-[0.75rem_1fr_auto_3.25rem] items-center gap-2.5 rounded px-2 py-1.5 text-left text-sm transition-colors focus-visible:outline-2 focus-visible:outline-ring ${active === slice.name ? "bg-muted" : ""}`}
                >
                  <span
                    aria-hidden
                    className="size-3 rounded-[3px]"
                    style={{ backgroundColor: slice.color }}
                  />
                  <span className="truncate">{slice.name}</span>
                  <span className="tabular-nums">{formatMoney(slice.amount)}</span>
                  <span className="text-right text-muted-foreground tabular-nums">
                    {share(slice.amount).toFixed(0)}%
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </figure>
  );
}
