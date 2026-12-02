import { createFileRoute, Link } from "@tanstack/react-router";

import { Initials } from "@/components/site/Initials";
import { PartnerList } from "@/components/site/PartnerList";
import { club, honours, news, results } from "@/lib/club-data";
import { useClubProfile } from "@/lib/club-profile";
import { leadershipLabels, squadPhotoUrl } from "@/lib/players";
import { partnersQuery, squadQuery } from "@/lib/site-content";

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
    const [squad, partners] = await Promise.all([
      context.queryClient.fetchQuery(squadQuery),
      context.queryClient.fetchQuery(partnersQuery),
    ]);
    return { squad, partners };
  },
  component: Index,
});

const buttonPrimary =
  "inline-flex items-center rounded-full bg-primary px-6 py-3 font-semibold text-primary-foreground shadow-glow transition-all hover:-translate-y-0.5 hover:bg-primary/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";
const buttonSecondary =
  "inline-flex items-center rounded-full border border-navy/20 bg-card px-6 py-3 font-semibold text-navy shadow-sm transition-all hover:-translate-y-0.5 hover:border-navy/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";

function Index() {
  const honour = honours[0];
  const latest = results[0];
  const { squad, partners } = Route.useLoaderData();
  const leaders = squad
    .filter((player) => player.leadership)
    .sort((a, b) => (a.leadership === "captain" ? 0 : 1) - (b.leadership === "captain" ? 0 : 1));
  const profile = useClubProfile();

  return (
    <div>
      <section className="overflow-hidden">
        <div className="mx-auto grid max-w-6xl items-end gap-12 px-4 pt-16 pb-20 lg:grid-cols-[1.35fr_1fr] lg:pt-24">
          <div>
            <p className="font-semibold text-primary">
              Cricket club in Finland, founded {club.foundedLabel}
            </p>
            <h1 className="mt-5 text-[clamp(2.75rem,7vw,4.75rem)] text-navy">
              <span className="block">Nordic</span>{" "}
              <span className="brush-band inline-block pr-3">Capitals</span>
            </h1>
            <p className="mt-8 max-w-xl text-lg text-muted-foreground">{club.intro}</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link to="/teams" className={buttonPrimary}>
                Meet the squad
              </Link>
              <a href={club.facebook} target="_blank" rel="noreferrer" className={buttonSecondary}>
                Follow on Facebook
              </a>
            </div>
          </div>

          <aside className="relative rounded-xl bg-navy p-7 text-white shadow-glow">
            <span aria-hidden className="absolute top-0 right-7 h-full w-1.5 bg-gold" />
            <p className="font-semibold text-gold">{honour.season}</p>
            <p className="mt-3 font-display text-4xl">{honour.title}</p>
            <p className="mt-2 text-xl text-white/85">{honour.event}</p>
            <p className="mt-6 border-t border-white/15 pt-4 text-sm text-white/70">
              A podium finish in the club's first season.
            </p>
          </aside>
        </div>
      </section>

      {profile?.bannerUrl && (
        <img
          src={profile.bannerUrl}
          alt={`${profile.clubName} team photo`}
          className="aspect-[21/9] max-h-[32rem] w-full object-cover"
        />
      )}

      <section aria-label="Club motto" className="bg-navy">
        <ul className="mx-auto flex max-w-6xl flex-wrap justify-between gap-x-8 gap-y-2 px-4 py-6">
          {club.motto.map((line) => (
            <li key={line} className="font-display text-2xl text-white sm:text-3xl">
              {line}
            </li>
          ))}
        </ul>
      </section>

      <section className="mx-auto grid max-w-6xl gap-12 px-4 py-20 lg:grid-cols-2">
        <div>
          <h2 className="text-3xl text-navy">Latest match</h2>
          <article className="mt-6 rounded-xl border border-border bg-card shadow-card p-6">
            <p className="font-semibold text-primary">{latest.when}</p>
            <p className="mt-3 font-display text-3xl text-navy">
              {club.name} <span className="text-muted-foreground">v</span> {latest.opponent}
            </p>
            <p className="mt-2 text-muted-foreground">
              {latest.title}, {latest.venue}
            </p>
          </article>
          <Link
            to="/fixtures"
            className="mt-5 inline-block font-semibold text-primary hover:underline"
          >
            All matches
          </Link>
        </div>

        <div>
          <h2 className="text-3xl text-navy">Leading the side</h2>
          <ul className="mt-6 space-y-3">
            {leaders.map((player) => {
              const photo = squadPhotoUrl(player.photo_path);
              return (
                <li
                  key={player.player_id}
                  className="flex items-center gap-4 rounded-xl border border-border bg-card shadow-card p-4"
                >
                  {photo ? (
                    <img
                      src={photo}
                      alt=""
                      className="size-12 shrink-0 rounded-full object-cover"
                    />
                  ) : (
                    <Initials name={player.display_name} />
                  )}
                  <div>
                    <p className="font-semibold text-navy">{player.display_name}</p>
                    <p className="text-sm text-muted-foreground">
                      {player.leadership && leadershipLabels[player.leadership]}
                      {player.playing_style && `, ${player.playing_style.toLowerCase()}`}
                    </p>
                  </div>
                </li>
              );
            })}
          </ul>
          <Link
            to="/teams"
            className="mt-5 inline-block font-semibold text-primary hover:underline"
          >
            {squad.length > 0 ? `Full squad of ${squad.length}` : "Meet the squad"}
          </Link>
        </div>
      </section>

      <section className="bg-secondary">
        <div className="mx-auto max-w-6xl px-4 py-20">
          <h2 className="text-3xl text-navy">Club news</h2>
          <div className="mt-8 grid gap-x-10 gap-y-8 md:grid-cols-3">
            {news.slice(0, 3).map((item) => (
              <article key={item.title} className="border-t-4 border-navy pt-4">
                <p className="text-sm font-semibold text-primary">{item.date}</p>
                <h3 className="mt-2 text-xl text-navy">{item.title}</h3>
                <p className="mt-3 text-muted-foreground">{item.summary}</p>
              </article>
            ))}
          </div>
          <Link
            to="/news"
            className="mt-10 inline-block font-semibold text-primary hover:underline"
          >
            All club news
          </Link>
        </div>
      </section>

      {partners.length > 0 && (
        <section className="mx-auto max-w-6xl px-4 py-16">
          <h2 className="text-xl text-navy">Media partners for 2027</h2>
          <PartnerList partners={partners} className="mt-5" />
        </section>
      )}

      <section className="mx-auto max-w-6xl px-4 pb-20">
        <div className="relative flex flex-col items-start justify-between gap-6 overflow-hidden rounded-2xl bg-gradient-to-br from-navy to-primary p-8 text-primary-foreground shadow-card md:flex-row md:items-center md:p-10">
          <div>
            <h2 className="text-3xl">Want to play with us?</h2>
            <p className="mt-2 max-w-lg text-primary-foreground/85">
              New players are always welcome. Register online and the club will get back to you, or
              contact us with any questions.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link
              to="/register"
              className="rounded-full bg-white px-6 py-3 font-semibold text-navy shadow-sm transition-all hover:-translate-y-0.5"
            >
              Register as a player
            </Link>
            <Link
              to="/contact"
              className="rounded-full border border-white/40 px-6 py-3 font-semibold text-white transition-colors hover:bg-white/10"
            >
              Contact the club
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
