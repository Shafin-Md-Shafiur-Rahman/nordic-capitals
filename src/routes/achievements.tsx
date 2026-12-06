import { createFileRoute, Link } from "@tanstack/react-router";
import { Medal, Trophy } from "lucide-react";

import { PageHeader } from "@/components/site/ui";
import { textLink } from "@/components/site/styles";
import { club } from "@/lib/club-data";
import { achievementsQuery, type Achievement } from "@/lib/site-content";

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
  const best = achievements.find((a) => a.is_best) ?? null;
  const rest = achievements.filter((a) => a !== best);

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
            {best && (
              <section className="mt-14" aria-label="Best finish">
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
              <ul className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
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
