import { createFileRoute, Link } from "@tanstack/react-router";
import { Medal, Trophy } from "lucide-react";
import { useState } from "react";

import { PageHeader } from "@/components/site/ui";
import { textLink } from "@/components/site/styles";
import { club } from "@/lib/club-data";
import { useClubProfile } from "@/lib/club-profile";
import { achievementsQuery, achievementYears, type Achievement } from "@/lib/site-content";

const title = "Achievements — Nordic Capitals Cricket Club";
const description =
  "Titles and finishes won by Nordic Capitals, including runner-up at the Finn-Bangla Cricket Tournament 2026.";

export const Route = createFileRoute("/achievements")({
  head: () => ({
    meta: [
      { title },
      { name: "description", content: description },
      { property: "og:title", content: title },
      { property: "og:description", content: description },
    ],
  }),
  loader: ({ context }) => context.queryClient.fetchQuery(achievementsQuery),
  component: AchievementsPage,
});

function season(a: Achievement) {
  return a.season ?? a.achieved_on.slice(0, 4);
}

function AchievementsPage() {
  const achievements = Route.useLoaderData();
  const activeSeason = useClubProfile()?.activeSeason ?? new Date().getFullYear();
  const years = achievementYears(achievements, activeSeason);
  // Open on the active season when it has achievements, otherwise all years.
  const [year, setYear] = useState(() =>
    achievements.some((a) => a.achieved_on.startsWith(String(activeSeason)))
      ? String(activeSeason)
      : "all",
  );
  const shown =
    year === "all" ? achievements : achievements.filter((a) => a.achieved_on.startsWith(year));
  const best = shown.find((a) => a.is_best) ?? null;
  const rest = shown.filter((a) => a !== best);

  return (
    <div>
      <PageHeader title="Achievements">
        Titles, finals and finishes {club.name} has earned on the field.
      </PageHeader>

      <div className="mx-auto max-w-6xl px-4 pb-24">
        {achievements.length === 0 ? (
          <p className="mt-16 text-lg text-muted-foreground">
            The first achievements are on their way. See the{" "}
            <Link to="/fixtures" className={textLink}>
              upcoming matches
            </Link>
            .
          </p>
        ) : (
          <>
            <div className="mt-10 flex flex-wrap items-center gap-3">
              <label htmlFor="achievement-year" className="text-sm font-semibold text-navy">
                Year
              </label>
              <select
                id="achievement-year"
                value={year}
                onChange={(e) => setYear(e.target.value)}
                className="h-11 rounded-lg border border-border bg-card px-3 text-base font-medium shadow-sm focus-visible:ring-2 focus-visible:ring-gold focus-visible:outline-none"
              >
                <option value="all">All years</option>
                {years.map((y) => (
                  <option key={y} value={String(y)}>
                    {y}
                  </option>
                ))}
              </select>
              <p className="text-sm text-muted-foreground">
                {shown.length} {shown.length === 1 ? "achievement" : "achievements"}
              </p>
            </div>

            {shown.length === 0 && (
              <p className="mt-10 text-lg text-muted-foreground">No achievements in {year} yet.</p>
            )}

            {best && (
              <section className="mt-8" aria-label="Best finish">
                <div className="relative overflow-hidden rounded-3xl bg-navy px-7 py-10 text-white shadow-card sm:px-12 sm:py-14">
                  <Trophy
                    className="pointer-events-none absolute -right-6 -bottom-8 size-56 text-gold/15 sm:size-72"
                    aria-hidden
                  />
                  <p className="text-sm font-semibold tracking-[0.2em] text-gold uppercase">
                    Best finish
                  </p>
                  <p className="mt-3 font-display text-5xl font-semibold text-gold sm:text-6xl">
                    {best.title}
                  </p>
                  <p className="mt-3 max-w-2xl font-display text-2xl text-white sm:text-3xl">
                    {best.competition}
                  </p>
                  <p className="mt-2 text-white/70">{season(best)}</p>
                  {best.notes && <p className="mt-5 max-w-2xl text-white/85">{best.notes}</p>}
                </div>
              </section>
            )}

            {rest.length > 0 && (
              <ul className={`${best ? "mt-10" : "mt-8"} grid gap-5 sm:grid-cols-2 lg:grid-cols-3`}>
                {rest.map((a) => (
                  <li
                    key={a.id}
                    className="flex flex-col rounded-2xl border border-border bg-card p-6 shadow-card"
                  >
                    <span className="grid size-12 place-items-center rounded-xl bg-gold/15 text-gold">
                      <Medal className="size-6" aria-hidden />
                    </span>
                    <p className="mt-4 font-display text-2xl font-semibold text-navy">{a.title}</p>
                    <p className="mt-1 font-medium">{a.competition}</p>
                    <p className="mt-1 text-sm text-muted-foreground">{season(a)}</p>
                    {a.notes && <p className="mt-3 text-sm text-muted-foreground">{a.notes}</p>}
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </div>
    </div>
  );
}
