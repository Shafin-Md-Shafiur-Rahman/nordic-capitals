import { createFileRoute } from "@tanstack/react-router";
import { MapPin } from "lucide-react";

import { club, results } from "@/lib/club-data";
import { eventsQuery, formatEventWhen, upcomingEvents } from "@/lib/site-content";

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
  loader: async ({ context }) => upcomingEvents(await context.queryClient.fetchQuery(eventsQuery)),
  component: MatchesPage,
});

function MatchesPage() {
  const fixtures = Route.useLoaderData();
  return (
    <div className="mx-auto max-w-4xl px-4 py-16">
      <h1 className="text-4xl text-navy sm:text-5xl">Matches</h1>

      <section className="mt-12">
        <h2 className="text-3xl text-navy">Coming up</h2>
        {fixtures.length === 0 ? (
          <p className="mt-4 rounded-xl border border-dashed border-input bg-card p-6 text-muted-foreground">
            The 2027 fixtures haven't been announced yet. Follow the club on{" "}
            <a
              href={club.facebook}
              target="_blank"
              rel="noreferrer"
              className="font-semibold text-primary underline"
            >
              Facebook
            </a>{" "}
            for the first dates.
          </p>
        ) : (
          <ol className="mt-6 space-y-4">
            {fixtures.map((event) => (
              <li
                key={event.id}
                className="rounded-xl border border-border border-l-4 border-l-gold bg-card p-6"
              >
                <p className="text-sm font-semibold text-primary">
                  {event.kind === "tournament" ? "Tournament · " : ""}
                  {formatEventWhen(event)}
                </p>
                <p className="mt-1 font-display text-2xl text-navy">{event.name}</p>
                {event.location && (
                  <p className="mt-2 flex items-center gap-1.5 text-muted-foreground">
                    <MapPin className="size-4 shrink-0" aria-hidden />
                    {event.location}
                  </p>
                )}
                {event.notes && <p className="mt-2 text-muted-foreground">{event.notes}</p>}
                {event.map_url && (
                  <a
                    href={event.map_url}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-3 inline-flex items-center gap-1.5 font-semibold text-primary underline underline-offset-4"
                  >
                    <MapPin className="size-4" aria-hidden />
                    Open in maps
                  </a>
                )}
              </li>
            ))}
          </ol>
        )}
      </section>

      <section className="mt-14">
        <h2 className="text-3xl text-navy">Played</h2>
        <ol className="mt-6 space-y-4">
          {results.map((match) => (
            <li
              key={match.title + match.when}
              className="grid gap-3 rounded-xl border border-border bg-card shadow-card p-6 sm:grid-cols-[1fr_auto] sm:items-center"
            >
              <div>
                <p className="text-sm font-semibold text-primary">{match.when}</p>
                <p className="mt-1 font-display text-2xl text-navy">
                  {match.opponent ? `${club.name} v ${match.opponent}` : match.title}
                </p>
                {(match.opponent || match.venue) && (
                  <p className="mt-1 text-muted-foreground">
                    {[match.opponent && match.title, match.venue].filter(Boolean).join(", ")}
                  </p>
                )}
              </div>
              {match.outcome && (
                <p className="justify-self-start rounded-md bg-gold px-3 py-1.5 font-display text-xl text-navy sm:justify-self-end">
                  {match.outcome}
                </p>
              )}
            </li>
          ))}
        </ol>
        <p className="mt-6 text-sm text-muted-foreground">
          Scores weren't posted for these matches, so only finishing positions are shown.
        </p>
      </section>
    </div>
  );
}
