import { createFileRoute, Link } from "@tanstack/react-router";

import { Initials } from "@/components/site/Initials";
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

const groups: { role: Enums<"playing_role"> | null; heading: string }[] = [
  { role: "batter", heading: "Batters" },
  { role: "all_rounder", heading: "All-rounders" },
  { role: "bowler", heading: "Bowlers" },
  { role: null, heading: "Players" },
];

// Captain first, then vice-captain, then everyone else by name.
function byLeadership(a: SquadPlayer, b: SquadPlayer) {
  const rank = (p: SquadPlayer) =>
    p.leadership === "captain" ? 0 : p.leadership === "vice_captain" ? 1 : 2;
  return rank(a) - rank(b) || a.display_name.localeCompare(b.display_name);
}

function SquadPage() {
  const squad = Route.useLoaderData();

  return (
    <div className="mx-auto max-w-6xl px-4 py-16">
      <h1 className="text-4xl text-navy sm:text-5xl">Squad</h1>
      <p className="mt-4 max-w-2xl text-lg text-muted-foreground">
        {squad.length > 0
          ? `${squad.length} ${squad.length === 1 ? "player" : "players"} in the Nordic Capitals squad.`
          : "The squad list is being updated. Check back soon."}{" "}
        Want to play?{" "}
        <Link to="/register" className="font-semibold text-primary underline underline-offset-4">
          Register as a player
        </Link>
        .
      </p>

      {groups.map(({ role, heading }) => {
        const players = squad.filter((player) => player.playing_role === role).sort(byLeadership);
        if (players.length === 0) return null;
        return (
          <section key={heading} className="mt-14">
            <h2 className="flex items-baseline gap-3 border-b-4 border-navy pb-2 text-3xl text-navy">
              {heading}
              <span className="text-2xl text-muted-foreground">{players.length}</span>
            </h2>
            <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {players.map((player) => (
                <PlayerCard key={player.player_id} player={player} />
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

function PlayerCard({ player }: { player: SquadPlayer }) {
  const photo = squadPhotoUrl(player.photo_path);
  const style = [player.playing_style, player.is_wicketkeeper && "wicketkeeper"]
    .filter(Boolean)
    .join(", ");
  return (
    <li className="flex items-center gap-4 rounded-xl border border-border bg-card shadow-card transition-all hover:-translate-y-0.5 hover:shadow-lg p-4">
      {photo ? (
        <img
          src={photo}
          alt=""
          loading="lazy"
          className="size-16 shrink-0 rounded-full object-cover ring-2 ring-sky"
        />
      ) : (
        <Initials name={player.display_name} className="size-16 text-xl" />
      )}
      <div className="min-w-0">
        <p className="font-semibold text-navy">{player.display_name}</p>
        {style && <p className="text-sm text-muted-foreground">{style}</p>}
        {player.leadership && (
          <p className="mt-1.5 inline-block rounded bg-gold px-2 py-0.5 text-xs font-bold text-navy">
            {leadershipLabels[player.leadership]}
          </p>
        )}
      </div>
    </li>
  );
}
