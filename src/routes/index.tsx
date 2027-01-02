import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, Medal, Quote, Trophy } from "lucide-react";
import { useState } from "react";

import { FacebookPosts } from "@/components/site/FacebookPosts";
import { HomeHero } from "@/components/site/HomeHero";
import { Initials } from "@/components/site/Initials";
import { PartnerList } from "@/components/site/PartnerList";
import { ListRow, SectionHeading } from "@/components/site/ui";
import { button, textLink } from "@/components/site/styles";
import { club } from "@/lib/club-data";
import { clubContact, formatFounded, useClubProfile } from "@/lib/club-profile";
import { leadershipLabels, squadPhotoUrl } from "@/lib/players";
import {
  achievementsQuery,
  eventsQuery,
  formatEventWhen,
  homePicturesQuery,
  homeSpeeches,
  managementQuery,
  newsDate,
  newsQuery,
  partnersQuery,
  speechesQuery,
  sponsorsQuery,
  squadQuery,
  upcomingEvents,
  type ShownSpeech,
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
    const [squad, partners, events, achievements, news, pictures, sponsors, speeches, management] =
      await Promise.all([
        context.queryClient.fetchQuery(squadQuery),
        context.queryClient.fetchQuery(partnersQuery),
        context.queryClient.fetchQuery(eventsQuery),
        context.queryClient.fetchQuery(achievementsQuery),
        context.queryClient.fetchQuery(newsQuery),
        context.queryClient.fetchQuery(homePicturesQuery),
        context.queryClient.fetchQuery(sponsorsQuery),
        context.queryClient.fetchQuery(speechesQuery),
        context.queryClient.fetchQuery(managementQuery),
      ]);
    return {
      squad,
      partners,
      sponsors,
      upcoming: upcomingEvents(events),
      best: achievements.find((a) => a.is_best) ?? achievements[0] ?? null,
      achievements,
      news: news.slice(0, 3),
      pictures,
      speeches: homeSpeeches(speeches, management),
    };
  },
  component: Index,
});

function Index() {
  const { squad, partners, sponsors, upcoming, best, news, pictures, speeches, achievements } =
    Route.useLoaderData();
  const next = upcoming[0];
  const leaders = squad
    .filter((player) => player.leadership)
    .sort((a, b) => (a.leadership === "captain" ? 0 : 1) - (b.leadership === "captain" ? 0 : 1));
  const profile = useClubProfile();
  // This season's top three achievements, in the order set in the admin.
  const season = profile?.activeSeason ?? new Date().getFullYear();
  const seasonAchievements = achievements
    .filter((a) => a.achieved_on.startsWith(String(season)))
    .slice(0, 3);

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

      {speeches.president && (
        <section aria-label="From the club's president" className="mx-auto max-w-6xl px-4 pt-24">
          <PresidentCard speech={speeches.president} />
        </section>
      )}

      {seasonAchievements.length > 0 && (
        <section className="mx-auto max-w-6xl px-4 pt-24">
          <SectionHeading
            title={`${season} achievements`}
            action={
              <Link to="/achievements" className={textLink}>
                All achievements
              </Link>
            }
          />
          <ul className="mt-8 grid gap-5 md:grid-cols-3">
            {seasonAchievements.map((a, i) => (
              <li
                key={a.id}
                className="flex flex-col rounded-2xl border border-border border-t-4 border-t-gold bg-card p-6 shadow-card"
              >
                <div className="flex items-center justify-between gap-3">
                  <span className="grid size-12 place-items-center rounded-xl bg-gold/15 text-gold">
                    {i === 0 ? (
                      <Trophy className="size-6" aria-hidden />
                    ) : (
                      <Medal className="size-6" aria-hidden />
                    )}
                  </span>
                  <span className="text-sm text-muted-foreground">
                    {a.season ?? a.achieved_on.slice(0, 4)}
                  </span>
                </div>
                <p className="mt-4 font-display text-2xl font-semibold text-navy">{a.title}</p>
                <p className="mt-1 font-medium">{a.competition}</p>
              </li>
            ))}
          </ul>
        </section>
      )}

      {speeches.others.length > 0 && (
        <section aria-label="Wishes for Nordic Capitals" className="mx-auto max-w-6xl px-4 pt-24">
          <SectionHeading title="Wishes for Nordic Capitals" />
          <p className="mt-3 max-w-2xl text-muted-foreground">
            Words of support from the people and partners who cheer the club on.
          </p>
          <ul className="mt-8 grid gap-6 md:grid-cols-3">
            {speeches.others.map((s) => (
              <SpeechCard key={s.slot} speech={s} />
            ))}
          </ul>
        </section>
      )}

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

      <FacebookPosts pageUrl={clubContact(profile).facebookUrl} />

      {leaders.length > 0 && (
        <section className="mx-auto max-w-6xl px-4 pt-24">
          <SectionHeading
            title="Leading the Team"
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

function SpeechPhoto({ speech, className }: { speech: ShownSpeech; className: string }) {
  return speech.photoUrl ? (
    <img
      src={speech.photoUrl}
      alt=""
      className={`shrink-0 rounded-full object-cover ${className}`}
    />
  ) : (
    <Initials name={speech.name} className={`shrink-0 ${className}`} />
  );
}

/** The President's message, in the deep navy card, with a way to the management. */
function PresidentCard({ speech }: { speech: ShownSpeech }) {
  return (
    <article className="relative overflow-hidden rounded-3xl bg-navy text-white shadow-card">
      <Quote
        className="pointer-events-none absolute -top-4 -right-4 size-48 text-gold/10 sm:size-64"
        aria-hidden
      />
      <div className="relative grid gap-8 p-7 sm:p-10 md:grid-cols-[auto_1fr] md:items-center">
        <div className="flex flex-col items-center text-center md:w-56">
          <SpeechPhoto
            speech={speech}
            className="size-40 text-5xl ring-4 ring-gold/70 sm:size-48"
          />
          <p className="mt-4 font-display text-2xl leading-tight font-semibold">{speech.name}</p>
          <p className="mt-1 text-sm font-semibold tracking-[0.18em] text-gold uppercase">
            {speech.designation}
          </p>
        </div>
        <div>
          <p className="text-sm font-semibold tracking-[0.2em] text-gold uppercase">
            A message from our {speech.designation}
          </p>
          {/* The President's message is always shown in full. */}
          <blockquote className="mt-4 text-lg leading-relaxed whitespace-pre-line text-white/90 sm:text-xl">
            {speech.speech}
          </blockquote>
          <Link
            to="/about"
            className="mt-8 inline-flex items-center gap-3 rounded-2xl bg-white/10 px-5 py-4 ring-1 ring-white/20 transition-colors hover:bg-white/15"
          >
            <span>
              <span className="block font-semibold text-white">Meet the management</span>
              <span className="block text-sm text-white/70">Everyone who runs the club</span>
            </span>
            <ArrowRight className="size-5 text-gold" aria-hidden />
          </Link>
        </div>
      </div>
    </article>
  );
}

/**
 * One of the other speeches cut to its first characters (at a word break; how many is set on
 * the admin Public speech page, 300 to start) so the cards stay the same size,
 * with "See more" to read it all.
 */
function SpeechText({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  const limit = useClubProfile()?.speechPreviewChars ?? 300;
  const long = text.length > limit;
  const cut = text.slice(0, limit);
  const preview = `${cut.slice(0, Math.max(cut.lastIndexOf(" "), limit - 40)).trimEnd()}…`;
  return (
    <>
      <span>{long && !open ? preview : text}</span>
      {long && (
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          className="mt-3 self-start text-sm font-semibold text-gold underline-offset-4 hover:underline"
        >
          {open ? "See less" : "See more"}
        </button>
      )}
    </>
  );
}

/** One of the three other speeches, in a medium navy card. */
function SpeechCard({ speech }: { speech: ShownSpeech }) {
  return (
    <li className="flex flex-col rounded-2xl bg-[oklch(0.36_0.08_262)] p-6 text-white shadow-card">
      <div className="flex items-center gap-4">
        <SpeechPhoto speech={speech} className="size-20 text-2xl ring-2 ring-gold/60" />
        <div className="min-w-0">
          <p className="font-display text-xl leading-tight font-semibold">{speech.name}</p>
          <p className="mt-1 text-xs font-semibold tracking-[0.14em] text-gold uppercase">
            {speech.designation}
          </p>
        </div>
      </div>
      <blockquote className="mt-5 flex flex-1 flex-col leading-relaxed whitespace-pre-line text-white/85">
        <Quote className="mb-2 size-5 text-gold/70" aria-hidden />
        <SpeechText text={speech.speech} />
      </blockquote>
    </li>
  );
}
