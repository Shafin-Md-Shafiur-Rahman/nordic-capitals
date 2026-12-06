import { createFileRoute, Link } from "@tanstack/react-router";

import { HomeHero } from "@/components/site/HomeHero";
import { Initials } from "@/components/site/Initials";
import { PartnerList } from "@/components/site/PartnerList";
import { ListRow, ResultTag, SectionHeading } from "@/components/site/ui";
import { button, textLink } from "@/components/site/styles";
import { club, results } from "@/lib/club-data";
import { clubContact, formatFounded, useClubProfile } from "@/lib/club-profile";
import { leadershipLabels, squadPhotoUrl } from "@/lib/players";
import {
  achievementsQuery,
  eventsQuery,
  formatEventWhen,
  homePicturesQuery,
  newsDate,
  newsQuery,
  partnersQuery,
  sponsorsQuery,
  squadQuery,
  upcomingEvents,
} from "@/lib/site-content";

const title = "Nordic Capitals Cricket Club, Finland";
const description =
  "Nordic Capitals is a cricket club from Finland's Bangladeshi community. Runner-up at the Finn-Bangla Cricket Tournament 2026.";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title },
      { name: "description", content: description },
      { property: "og:title", content: title },
      { property: "og:description", content: description },
    ],
  }),
  loader: async ({ context }) => {
    const [squad, partners, events, achievements, news, pictures, sponsors] = await Promise.all([
      context.queryClient.fetchQuery(squadQuery),
      context.queryClient.fetchQuery(partnersQuery),
      context.queryClient.fetchQuery(eventsQuery),
      context.queryClient.fetchQuery(achievementsQuery),
      context.queryClient.fetchQuery(newsQuery),
      context.queryClient.fetchQuery(homePicturesQuery),
      context.queryClient.fetchQuery(sponsorsQuery),
    ]);
    return {
      squad,
      partners,
      sponsors,
      upcoming: upcomingEvents(events),
      best: achievements.find((a) => a.is_best) ?? achievements[0] ?? null,
      news: news.slice(0, 3),
      pictures,
    };
  },
  component: Index,
});

function Index() {
  const { squad, partners, sponsors, upcoming, best, news, pictures } = Route.useLoaderData();
  const next = upcoming[0];
  const leaders = squad
    .filter((player) => player.leadership)
    .sort((a, b) => (a.leadership === "captain" ? 0 : 1) - (b.leadership === "captain" ? 0 : 1));
  const profile = useClubProfile();

  // The scoreboard under the hero: three facts about the club, read left to right.
  const scoreboard = [
    best
      ? { label: "Best finish", value: best.title, detail: best.competition }
      : { label: "Best finish", value: "First season", detail: "Achievements coming soon" },
    next
      ? { label: "Next match", value: next.name, detail: formatEventWhen(next) }
      : { label: "Next match", value: "2027 season", detail: "Fixtures to be announced" },
    {
      label: "Founded",
      value: formatFounded(clubContact(profile).foundedOn) ?? club.foundedLabel,
      detail: "Finland",
    },
  ];

  return (
    <div>
      <HomeHero
        pictures={pictures}
        logoUrl={profile?.logoUrl}
        clubName={profile?.clubName ?? club.name}
      />

      <section aria-label="Club at a glance" className="px-4">
        <dl className="relative mx-auto -mt-16 grid max-w-6xl border-t-4 border-gold bg-card shadow-[0_24px_48px_-24px_oklch(0.22_0.05_262/0.35)] ring-1 ring-border md:grid-cols-3">
          {scoreboard.map((cell) => (
            <div
              key={cell.label}
              className="border-b border-border px-7 py-6 last:border-b-0 md:border-r md:border-b-0 md:last:border-r-0"
            >
              <dt className="text-sm text-muted-foreground">{cell.label}</dt>
              <dd className="mt-1 font-display text-[2rem] leading-tight font-semibold text-navy">
                {cell.value}
              </dd>
              <dd className="mt-0.5 text-muted-foreground">{cell.detail}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="mx-auto max-w-6xl px-4 pt-24">
        <SectionHeading
          title="Matches"
          action={
            <Link to="/fixtures" className={textLink}>
              All matches
            </Link>
          }
        />
        <ol>
          {upcoming.slice(0, 2).map((event) => (
            <ListRow
              key={event.id}
              upcoming
              when={formatEventWhen(event)}
              title={event.name}
              detail={event.location}
            />
          ))}
          {results.slice(0, 3).map((match) => (
            <ListRow
              key={match.title + match.when}
              when={match.when}
              title={match.opponent ? `${club.name} v ${match.opponent}` : match.title}
              detail={
                match.opponent ? [match.title, match.venue].filter(Boolean).join(", ") : match.venue
              }
              aside={match.outcome && <ResultTag>{match.outcome}</ResultTag>}
            />
          ))}
        </ol>
      </section>

      <section className="mx-auto max-w-6xl px-4 pt-24">
        <SectionHeading
          title="Club news"
          action={
            <Link to="/news" className={textLink}>
              All news
            </Link>
          }
        />
        <ol>
          {news.map((post) => (
            <ListRow
              key={post.id}
              when={newsDate(post)}
              title={
                <Link
                  to="/news/$slug"
                  params={{ slug: post.slug }}
                  className="hover:text-primary hover:underline hover:underline-offset-4"
                >
                  {post.title}
                </Link>
              }
              detail={<p className="max-w-2xl">{post.summary}</p>}
            />
          ))}
        </ol>
      </section>

      {leaders.length > 0 && (
        <section className="mx-auto max-w-6xl px-4 pt-24">
          <SectionHeading
            title="Leading the side"
            action={
              <Link to="/teams" className={textLink}>
                Full squad
              </Link>
            }
          />
          <ul className="mt-8 grid gap-8 sm:grid-cols-2">
            {leaders.map((player) => {
              const photo = squadPhotoUrl(player.photo_path);
              return (
                <li key={player.player_id} className="flex items-center gap-5">
                  {photo ? (
                    <img
                      src={photo}
                      alt=""
                      className="size-20 shrink-0 rounded-full object-cover"
                    />
                  ) : (
                    <Initials name={player.display_name} className="size-20 text-2xl" />
                  )}
                  <div>
                    <p className="text-sm text-muted-foreground">
                      {player.leadership && leadershipLabels[player.leadership]}
                    </p>
                    <p className="font-display text-[1.75rem] leading-tight font-semibold text-navy">
                      {player.display_name}
                    </p>
                    {player.playing_style && (
                      <p className="text-muted-foreground">{player.playing_style}</p>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {partners.length > 0 && (
        <section className="mx-auto max-w-6xl px-4 pt-24">
          <SectionHeading title="Media partners" />
          <PartnerList partners={partners} className="mt-8" />
        </section>
      )}

      {sponsors.length > 0 && (
        <section className="mx-auto max-w-6xl px-4 pt-24">
          <SectionHeading title="Sponsorship" />
          <PartnerList partners={sponsors} className="mt-8" />
        </section>
      )}

      <section className="mt-24 bg-secondary">
        <div className="mx-auto grid max-w-6xl items-center gap-8 px-4 py-16 md:grid-cols-[1fr_auto]">
          <div>
            <h2 className="text-[clamp(2.25rem,5vw,3.25rem)] text-navy">Play cricket with us</h2>
            <p className="mt-3 max-w-xl text-lg text-muted-foreground">
              New players are welcome at every level. Register online and the club will get back to
              you, or send us a message first.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link to="/register" className={button.primary}>
              Register as a player
            </Link>
            <Link to="/contact" className={button.secondary}>
              Contact the club
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
