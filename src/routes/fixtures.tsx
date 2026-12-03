import { createFileRoute } from "@tanstack/react-router";
import { MapPin } from "lucide-react";

import { ListRow, PageHeader, ResultTag, SectionHeading } from "@/components/site/ui";
import { textLink } from "@/components/site/styles";
import { clubContact, useClubProfile } from "@/lib/club-profile";
import { club, results } from "@/lib/club-data";
import {
  achievementsQuery,
  eventsQuery,
  formatEventWhen,
  upcomingEvents,
} from "@/lib/site-content";

const title = "Matches — Nordic Capitals Cricket Club";
const description =
  "Nordic Capitals matches and tournaments, including runner-up at the Finn-Bangla Cricket Tournament 2026.";

export const Route = createFileRoute("/fixtures")({
  head: () => ({
    meta: [
      { title },
      { name: "description", content: description },
      { property: "og:title", content: title },
      { property: "og:description", content: description },
    ],
  }),
  loader: async ({ context }) => {
    const [events, achievements] = await Promise.all([
      context.queryClient.fetchQuery(eventsQuery),
      context.queryClient.fetchQuery(achievementsQuery),
    ]);
    return { fixtures: upcomingEvents(events), achievements };
  },
  component: MatchesPage,
});

function MatchesPage() {
  const facebook = clubContact(useClubProfile()).facebookUrl ?? undefined;
  const { fixtures, achievements } = Route.useLoaderData();
  return (
    <div>
      <PageHeader title="Matches">Fixtures, tournaments and results for {club.name}.</PageHeader>

      <div className="mx-auto max-w-6xl px-4 pb-24">
        <section className="mt-16">
          <SectionHeading title="Coming up" />
          {fixtures.length === 0 ? (
            <p className="py-8 text-lg text-muted-foreground">
              The 2027 fixtures haven't been announced yet. Follow the club on{" "}
              <a href={facebook} target="_blank" rel="noreferrer" className={textLink}>
                Facebook
              </a>{" "}
              for the first dates.
            </p>
          ) : (
            <ol>
              {fixtures.map((event) => (
                <ListRow
                  key={event.id}
                  upcoming
                  when={formatEventWhen(event)}
                  title={event.kind === "tournament" ? `${event.name} (tournament)` : event.name}
                  detail={
                    (event.location || event.notes || event.map_url) && (
                      <div className="space-y-1.5">
                        {event.location && <p>{event.location}</p>}
                        {event.notes && <p>{event.notes}</p>}
                        {event.map_url && (
                          <a
                            href={event.map_url}
                            target="_blank"
                            rel="noreferrer"
                            className={`${textLink} inline-flex items-center gap-1.5`}
                          >
                            <MapPin className="size-4" aria-hidden />
                            Open in maps
                          </a>
                        )}
                      </div>
                    )
                  }
                />
              ))}
            </ol>
          )}
        </section>

        {achievements.length > 0 && (
          <section className="mt-16">
            <SectionHeading title="Achievements" />
            <ol>
              {achievements.map((a) => (
                <ListRow
                  key={a.id}
                  when={a.season ?? a.achieved_on.slice(0, 4)}
                  title={a.competition}
                  detail={a.notes}
                  aside={<ResultTag>{a.title}</ResultTag>}
                />
              ))}
            </ol>
          </section>
        )}

        <section className="mt-16">
          <SectionHeading title="Played" />
          <ol>
            {results.map((match) => (
              <ListRow
                key={match.title + match.when}
                when={match.when}
                title={match.opponent ? `${club.name} v ${match.opponent}` : match.title}
                detail={
                  match.opponent
                    ? [match.title, match.venue].filter(Boolean).join(", ")
                    : match.venue
                }
                aside={match.outcome && <ResultTag>{match.outcome}</ResultTag>}
              />
            ))}
          </ol>
          <p className="mt-6 text-sm text-muted-foreground">
            Scores weren't posted for these matches.
          </p>
        </section>
      </div>
    </div>
  );
}
