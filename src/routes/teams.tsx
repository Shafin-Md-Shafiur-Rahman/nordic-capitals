import { createFileRoute, Link } from "@tanstack/react-router";

import { Initials } from "@/components/site/Initials";
import { PageHeader, SectionHeading } from "@/components/site/ui";
import { textLink } from "@/components/site/styles";
import type { Enums } from "@/integrations/supabase/types";
import { leadershipLabels, squadPhotoUrl } from "@/lib/players";
import { squadQuery, type SquadPlayer } from "@/lib/site-content";

const title = "Squad — Nordic Capitals Cricket Club";
const description =
  "Meet the Nordic Capitals squad: batters, all-rounders and bowlers playing cricket in Finland.";

export const Route = createFileRoute("/teams")({
  head: () => ({
    meta: [
      { title },
      { name: "description", content: description },
      { property: "og:title", content: title },
      { property: "og:description", content: description },
    ],
  }),
  // Only approved, active players are in the squad table (kept in sync by the database).
  loader: ({ context }) => context.queryClient.fetchQuery(squadQuery),
  component: SquadPage,
});

const groups: { role: Enums<"playing_role">; heading: string }[] = [
  { role: "batter", heading: "Batters" },
  { role: "all_rounder", heading: "All-rounders" },
  { role: "bowler", heading: "Bowlers" },
];

// Captain before vice-captain.
function byLeadership(a: SquadPlayer, b: SquadPlayer) {
  const rank = (p: SquadPlayer) => (p.leadership === "captain" ? 0 : 1);
  return rank(a) - rank(b) || byName(a, b);
}

function byName(a: SquadPlayer, b: SquadPlayer) {
  return a.display_name.localeCompare(b.display_name);
}

function SquadPage() {
  const squad = Route.useLoaderData();
  // Captain and vice-captain first, then everyone else by playing role.
  const leaders = squad.filter((player) => player.leadership).sort(byLeadership);
  const rest = squad.filter((player) => !player.leadership);

  return (
    <div>
      <PageHeader title="Squad">
        {squad.length > 0
          ? `${squad.length} ${squad.length === 1 ? "player" : "players"} in the Nordic Capitals squad.`
          : "The squad list is being updated. Check back soon."}
      </PageHeader>

      <div className="mx-auto max-w-6xl px-4 pb-24">
        {leaders.length > 0 && (
          <section className="mt-16">
            <SectionHeading title="Team leaders" />
            <ul className="grid sm:grid-cols-2 lg:grid-cols-3">
              {leaders.map((player) => (
                <PlayerCard key={player.player_id} player={player} />
              ))}
            </ul>
          </section>
        )}

        {groups.map(({ role, heading }) => {
          const players = rest.filter((player) => player.playing_role === role).sort(byName);
          if (players.length === 0) return null;
          return (
            <section key={heading} className="mt-16">
              <SectionHeading title={heading} count={players.length} />
              <ul className="grid sm:grid-cols-2 lg:grid-cols-3">
                {players.map((player) => (
                  <PlayerCard key={player.player_id} player={player} />
                ))}
              </ul>
            </section>
          );
        })}

        <p className="mt-16 text-lg text-muted-foreground">
          Want to play for the club?{" "}
          <Link to="/register" className={textLink}>
            Register as a player
          </Link>
        </p>
      </div>
    </div>
  );
}

function PlayerCard({ player }: { player: SquadPlayer }) {
  const photo = squadPhotoUrl(player.photo_path);
  const style = [player.playing_style, player.is_wicketkeeper && "wicketkeeper"]
    .filter(Boolean)
    .join(", ");
  return (
    <li className="flex items-center gap-4 border-b border-border py-5 sm:pr-6">
      {photo ? (
        <img
          src={photo}
          alt=""
          loading="lazy"
          className="size-16 shrink-0 rounded-full object-cover"
        />
      ) : (
        <Initials name={player.display_name} className="size-16 text-xl" />
      )}
      <div className="min-w-0">
        <p className="font-display text-2xl leading-tight font-semibold text-navy">
          {player.display_name}
        </p>
        {style && <p className="text-muted-foreground">{style}</p>}
        {player.leadership && (
          <p className="mt-1 border-l-[3px] border-gold pl-2 text-sm font-semibold text-navy">
            {leadershipLabels[player.leadership]}
          </p>
        )}
      </div>
    </li>
  );
}
