import { createFileRoute, Link } from "@tanstack/react-router";

import { ClubBadge } from "@/components/site/ClubBadge";
import { Initials } from "@/components/site/Initials";
import { PartnerList } from "@/components/site/PartnerList";
import { ListRow, ResultTag, SectionHeading } from "@/components/site/ui";
import { button, textLink } from "@/components/site/styles";
import { club, honours, news, results } from "@/lib/club-data";
import { useClubProfile } from "@/lib/club-profile";
import { leadershipLabels, squadPhotoUrl } from "@/lib/players";
import {
  eventsQuery,
  formatEventWhen,
  partnersQuery,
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
    const [squad, partners, events] = await Promise.all([
      context.queryClient.fetchQuery(squadQuery),
      context.queryClient.fetchQuery(partnersQuery),
      context.queryClient.fetchQuery(eventsQuery),
    ]);
    return { squad, partners, upcoming: upcomingEvents(events) };
  },
  component: Index,
});

function Index() {
  const honour = honours[0];
  const { squad, partners, upcoming } = Route.useLoaderData();
  const next = upcoming[0];
  const leaders = squad
    .filter((player) => player.leadership)
    .sort((a, b) => (a.leadership === "captain" ? 0 : 1) - (b.leadership === "captain" ? 0 : 1));
  const profile = useClubProfile();

  // The scoreboard under the hero: three facts about the club, read left to right.
  const scoreboard = [
    { label: "Best finish", value: honour.title, detail: honour.event },
    next
      ? { label: "Next match", value: next.name, detail: formatEventWhen(next) }
      : { label: "Next match", value: "2027 season", detail: "Fixtures to be announced" },
    { label: "Founded", value: club.foundedLabel, detail: "Finland" },
  ];

  return (
    <div>
      <section className="bg-navy text-white">
        <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 pt-14 pb-28 sm:pt-20 lg:grid-cols-[1.25fr_1fr] lg:pb-36">
          <div>
            <h1 className="text-[clamp(4rem,11vw,8.5rem)]">
              Nordic
              <br />
              Capitals
            </h1>
            <p className="mt-7 max-w-lg text-xl leading-relaxed text-white/75">{club.intro}</p>
            <div className="mt-9 flex flex-wrap gap-3">
              <Link to="/register" className={button.onDark}>
                Join the club
              </Link>
              <Link to="/fixtures" className={button.outlineOnDark}>
                See matches
              </Link>
            </div>
          </div>
          <div className="order-first flex justify-start lg:order-none lg:justify-end">
            <ClubBadge
              src={profile?.logoUrl}
              alt={`${profile?.clubName ?? club.name} badge`}
              className="size-36 drop-shadow-[0_20px_40px_rgb(0_0_0/0.35)] sm:size-48 lg:size-[26rem]"
            />
          </div>
        </div>
      </section>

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
          {news.slice(0, 3).map((item) => (
            <ListRow
              key={item.title}
              when={item.date}
              title={item.title}
              detail={<p className="max-w-2xl">{item.summary}</p>}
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
