// Shared Performance views: match scorecard, team leaderboards and a player's own stats.

import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Download, ExternalLink, Trophy } from "lucide-react";
import { toast } from "sonner";
import { useMemo, useState, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { DataTable, Empty, Loading, LoadError, Stat, td, tdNum, th } from "@/components/admin/ui";
import {
  ballsToOvers,
  clubPlayersQuery,
  cricketMatchesQuery,
  cricketStatsQuery,
  dotsFaced,
  fmt,
  formatDate,
  OUR_TEAM,
  resultLabels,
  resultTone,
  safeLink,
  tournamentsQuery,
  totalsByPlayer,
  type CricketMatch,
  type PlayerStat,
  type Totals,
} from "@/lib/performance";
import { Initials } from "@/components/site/Initials";
import { leadershipLabels, playingRoleLabels, squadPhotoUrl } from "@/lib/players";
import { myPlayerQuery } from "@/lib/portal";
import { cn } from "@/lib/utils";

/** The tournament's name, linking to its page when a link is saved. */
const DOTS_FACED_NOTE =
  "Dot balls faced are worked out from the scorecard: balls not hit for 4 or 6, minus the runs scored off them, counting each run as a single. Twos and threes make the real number a little higher.";
const DOTS_BOWLED_NOTE =
  "Bowlers' dot balls come from CricClubs scorecards. CricHeroes files don't include them, so those matches aren't counted.";

export function TournamentLink({ name, className }: { name: string; className?: string }) {
  const { data } = useQuery(tournamentsQuery);
  const link = safeLink(data?.find((t) => t.name === name)?.link);
  if (!link) return <span className={className}>{name}</span>;
  return (
    <a
      href={link}
      target="_blank"
      rel="noreferrer"
      onClick={(e) => e.stopPropagation()}
      className={cn(
        "inline-flex items-center gap-1 font-medium text-primary underline-offset-2 hover:underline",
        className,
      )}
    >
      {name}
      <ExternalLink className="size-3" aria-hidden />
    </a>
  );
}

/** "Scorecard on CricHeroes" button for a match with a saved link. */
export function MatchLink({ url, compact = false }: { url: string | null; compact?: boolean }) {
  const link = safeLink(url);
  if (!link) return null;
  return (
    <a
      href={link}
      target="_blank"
      rel="noreferrer"
      onClick={(e) => e.stopPropagation()}
      title="Open the scorecard on CricHeroes"
      className={cn(
        "inline-flex items-center gap-1.5 text-sm font-medium text-primary underline-offset-2 hover:underline",
        !compact && "rounded-lg border border-border px-3 py-1.5 hover:bg-secondary",
      )}
    >
      <ExternalLink className="size-3.5" aria-hidden />
      {compact ? (
        <span className="sr-only">Scorecard on CricHeroes</span>
      ) : (
        "Scorecard on CricHeroes"
      )}
    </a>
  );
}

export function ResultBadge({ match }: { match: CricketMatch }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ring-1 ring-inset",
        resultTone(match.result),
      )}
    >
      {match.result_text || resultLabels[match.result]}
    </span>
  );
}

function Card({ title, children }: { title: ReactNode; children: ReactNode }) {
  return (
    <section className="mt-6">
      <h3 className="mb-3 text-lg font-semibold text-navy">{title}</h3>
      {children}
    </section>
  );
}

/** Player names: the club name when linked, otherwise the CricHeroes name. */
export function usePlayerNames() {
  const { data } = useQuery(clubPlayersQuery);
  return useMemo(() => new Map((data ?? []).map((p) => [p.id, p.name])), [data]);
}

const nameOf = (s: PlayerStat, names: Map<string, string>) =>
  (s.player_id && names.get(s.player_id)) || s.name;

function NameCell({
  s,
  names,
  highlight,
  onOpen,
}: {
  s: PlayerStat;
  names: Map<string, string>;
  highlight?: string | null;
  onOpen?: (playerId: string) => void;
}) {
  return (
    <td className={cn(td, highlight && s.player_id === highlight && "font-semibold text-navy")}>
      {onOpen && s.player_id ? (
        <button
          type="button"
          onClick={() => onOpen(s.player_id!)}
          className="text-left font-medium text-navy underline-offset-2 hover:underline"
        >
          {nameOf(s, names)}
        </button>
      ) : (
        nameOf(s, names)
      )}
      {s.is_captain && <span className="ml-1 text-xs text-muted-foreground">(c)</span>}
      {s.is_keeper && <span className="ml-1 text-xs text-muted-foreground">(wk)</span>}
      {!s.player_id && <span className="ml-1.5 text-xs text-muted-foreground">guest</span>}
    </td>
  );
}

/** Our scorecard for one match; the opponent only as a name and score. */
export function Scorecard({
  match,
  stats,
  onBack,
  backLabel = "All matches",
  actions,
  highlight,
  onOpenPlayer,
}: {
  match: CricketMatch;
  stats: PlayerStat[];
  onBack?: () => void;
  backLabel?: string;
  actions?: ReactNode;
  highlight?: string | null;
  onOpenPlayer?: (playerId: string) => void;
}) {
  const names = usePlayerNames();
  const batting = stats
    .filter((s) => s.batted)
    .sort((a, b) => b.runs - a.runs || a.balls_faced - b.balls_faced);
  const didNotBat = stats.filter((s) => !s.batted);
  const bowling = stats
    .filter((s) => s.bowled)
    .sort((a, b) => b.wickets - a.wickets || a.runs_conceded - b.runs_conceded);
  const fielding = stats
    .filter((s) => s.catches + s.caught_behind + s.run_outs + s.stumpings > 0)
    .sort(
      (a, b) =>
        b.catches +
        b.caught_behind +
        b.run_outs +
        b.stumpings -
        (a.catches + a.caught_behind + a.run_outs + a.stumpings),
    );

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-navy"
          >
            <ArrowLeft className="size-4" aria-hidden /> {backLabel}
          </button>
        )}
        {actions && <div className="ml-auto flex flex-wrap gap-2">{actions}</div>}
      </div>

      <div className="mt-4 overflow-hidden rounded-xl border border-border bg-card shadow-card">
        <div className="h-1 bg-gold" aria-hidden />
        <div className="p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm text-muted-foreground">
              <TournamentLink name={match.tournament} /> · {formatDate(match.match_date)}
            </p>
            <MatchLink url={match.source_reference} />
          </div>
          <div className="mt-3 flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="font-display text-xl text-navy">{OUR_TEAM}</p>
              <p className="font-display text-4xl leading-none text-navy tabular-nums">
                {fmt.score(match.our_runs, match.our_wickets)}{" "}
                {match.our_balls != null && (
                  <span className="text-base text-muted-foreground">
                    ({ballsToOvers(match.our_balls)} ov)
                  </span>
                )}
              </p>
            </div>
            <div className="text-right">
              <p className="text-sm text-muted-foreground">Opponent</p>
              <p className="font-semibold text-navy">
                {match.opponent}{" "}
                <span className="font-normal text-muted-foreground tabular-nums">
                  · {fmt.score(match.opp_runs, match.opp_wickets)}
                  {match.opp_balls != null && ` (${ballsToOvers(match.opp_balls)} ov)`}
                </span>
              </p>
            </div>
          </div>
          <div className="mt-4">
            <ResultBadge match={match} />
          </div>
        </div>
      </div>

      <Card title={`${OUR_TEAM} batting`}>
        {batting.length ? (
          <DataTable caption="Batting">
            <thead>
              <tr>
                <th className={th}>Batsman</th>
                <th className={cn(th, "text-right")}>R</th>
                <th className={cn(th, "text-right")}>B</th>
                <th className={cn(th, "text-right")}>4s</th>
                <th className={cn(th, "text-right")}>6s</th>
                <th className={cn(th, "text-right")} title={DOTS_FACED_NOTE}>
                  0s
                </th>
                <th className={cn(th, "text-right")}>SR</th>
              </tr>
            </thead>
            <tbody>
              {batting.map((s) => (
                <tr key={s.id} className="group">
                  <NameCell s={s} names={names} highlight={highlight} onOpen={onOpenPlayer} />
                  <td className={cn(tdNum, "font-semibold")}>
                    {s.runs}
                    {s.not_out && "*"}
                  </td>
                  <td className={tdNum}>{s.balls_faced}</td>
                  <td className={tdNum}>{s.fours}</td>
                  <td className={tdNum}>{s.sixes}</td>
                  <td className={tdNum}>{dotsFaced(s)}</td>
                  <td className={tdNum}>{fmt.sr(s.runs, s.balls_faced)}</td>
                </tr>
              ))}
            </tbody>
          </DataTable>
        ) : (
          <Empty>No batting in this match.</Empty>
        )}
        {didNotBat.length > 0 && (
          <p className="mt-2 text-sm text-muted-foreground">
            Did not bat: {didNotBat.map((s) => nameOf(s, names)).join(", ")}
          </p>
        )}
      </Card>

      <Card title={`${OUR_TEAM} bowling`}>
        {bowling.length ? (
          <DataTable caption="Bowling">
            <thead>
              <tr>
                <th className={th}>Bowler</th>
                <th className={cn(th, "text-right")}>O</th>
                <th className={cn(th, "text-right")}>M</th>
                <th className={cn(th, "text-right")}>R</th>
                <th className={cn(th, "text-right")}>W</th>
                <th className={cn(th, "text-right")} title="Dot balls bowled">
                  0s
                </th>
                <th className={cn(th, "text-right")}>Econ</th>
              </tr>
            </thead>
            <tbody>
              {bowling.map((s) => (
                <tr key={s.id} className="group">
                  <NameCell s={s} names={names} highlight={highlight} onOpen={onOpenPlayer} />
                  <td className={tdNum}>{ballsToOvers(s.balls_bowled)}</td>
                  <td className={tdNum}>{s.maidens}</td>
                  <td className={tdNum}>{s.runs_conceded}</td>
                  <td className={cn(tdNum, "font-semibold")}>{s.wickets}</td>
                  <td className={tdNum}>{s.dots_bowled ?? "–"}</td>
                  <td className={tdNum}>{fmt.econ(s.runs_conceded, s.balls_bowled)}</td>
                </tr>
              ))}
            </tbody>
          </DataTable>
        ) : (
          <Empty>No bowling in this match.</Empty>
        )}
      </Card>

      <Card title={`${OUR_TEAM} fielding`}>
        {fielding.length ? (
          <DataTable caption="Fielding">
            <thead>
              <tr>
                <th className={th}>Fielder</th>
                <th className={cn(th, "text-right")}>Catches</th>
                <th className={cn(th, "text-right")}>Caught behind</th>
                <th className={cn(th, "text-right")}>Run outs</th>
                <th className={cn(th, "text-right")}>Stumpings</th>
              </tr>
            </thead>
            <tbody>
              {fielding.map((s) => (
                <tr key={s.id} className="group">
                  <NameCell s={s} names={names} highlight={highlight} onOpen={onOpenPlayer} />
                  <td className={tdNum}>{s.catches}</td>
                  <td className={tdNum}>{s.caught_behind}</td>
                  <td className={tdNum}>{s.run_outs}</td>
                  <td className={tdNum}>{s.stumpings}</td>
                </tr>
              ))}
            </tbody>
          </DataTable>
        ) : (
          <Empty>No catches, run outs or stumpings recorded.</Empty>
        )}
      </Card>
    </div>
  );
}

/** Tournament filter shared by the leaderboards and the player tab. */
export function TournamentFilter({
  matches,
  value,
  onChange,
}: {
  matches: CricketMatch[];
  value: string;
  onChange: (v: string) => void;
}) {
  const tournaments = [...new Set(matches.map((m) => m.tournament))].sort();
  if (!tournaments.length) return null;
  return (
    <select
      aria-label="Tournament"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="field-control h-9 w-auto px-2 text-sm"
    >
      <option value="">All tournaments</option>
      {tournaments.map((t) => (
        <option key={t} value={t}>
          {t}
        </option>
      ))}
    </select>
  );
}

function useFiltered(tournament: string) {
  const matches = useQuery(cricketMatchesQuery);
  const stats = useQuery(cricketStatsQuery);
  const ids = useMemo(
    () =>
      new Set(
        (matches.data ?? [])
          .filter((m) => !tournament || m.tournament === tournament)
          .map((m) => m.id),
      ),
    [matches.data, tournament],
  );
  return {
    matches,
    stats,
    filteredMatches: (matches.data ?? []).filter((m) => ids.has(m.id)),
    filteredStats: (stats.data ?? []).filter((s) => ids.has(s.match_id)),
  };
}

/** Club leaderboards for batting, bowling and fielding. */
export function Leaderboards({ onOpenPlayer }: { onOpenPlayer?: (playerId: string) => void }) {
  const [tournament, setTournament] = useState("");
  const [guests, setGuests] = useState(false);
  const names = usePlayerNames();
  const { matches, stats, filteredMatches, filteredStats } = useFiltered(tournament);

  if (matches.isPending || stats.isPending) return <Loading />;
  if (matches.error || stats.error) return <LoadError error={matches.error ?? stats.error} />;
  if (!matches.data.length) return <Empty>No matches yet. Import one to see leaderboards.</Empty>;

  const totals = totalsByPlayer(filteredStats, names).filter((t) => guests || t.playerId);
  const won = filteredMatches.filter((m) => m.result === "won").length;
  const lost = filteredMatches.filter((m) => m.result === "lost").length;
  const batting = totals.filter((t) => t.innings > 0).sort((a, b) => b.runs - a.runs);
  const bowling = totals
    .filter((t) => t.ballsBowled > 0)
    .sort(
      (a, b) =>
        b.wickets - a.wickets ||
        a.runsConceded / Math.max(a.ballsBowled, 1) - b.runsConceded / Math.max(b.ballsBowled, 1),
    );
  const fielding = totals
    .filter((t) => t.dismissals > 0)
    .sort((a, b) => b.dismissals - a.dismissals);

  return (
    <div>
      <div className="flex flex-wrap items-center gap-3">
        <TournamentFilter matches={matches.data} value={tournament} onChange={setTournament} />
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            className="size-4"
            checked={guests}
            onChange={(e) => setGuests(e.target.checked)}
          />
          Include guest players
        </label>
      </div>
      <div className="mt-4 grid gap-4 sm:grid-cols-3">
        <Stat label="Matches" value={filteredMatches.length} />
        <Stat label="Won" value={won} tone="good" />
        <Stat label="Lost" value={lost} tone="bad" />
      </div>

      <Card title="Batting">
        <DataTable caption="Batting leaderboard">
          <thead>
            <tr>
              <th className={cn(th, "w-10")}>#</th>
              <th className={th}>Player</th>
              <th className={cn(th, "text-right")}>Inns</th>
              <th className={cn(th, "text-right")}>Runs</th>
              <th className={cn(th, "text-right")}>HS</th>
              <th className={cn(th, "text-right")}>Avg</th>
              <th className={cn(th, "text-right")}>SR</th>
              <th className={cn(th, "text-right")}>4s/6s</th>
              <th className={cn(th, "text-right")}>Dot balls</th>
              <th className={cn(th, "text-right")}>Dot %</th>
            </tr>
          </thead>
          <tbody>
            {batting.map((t, i) => (
              <tr key={t.key} className="group">
                <td className={cn(td, "text-muted-foreground")}>{i + 1}</td>
                <PlayerCell t={t} onOpen={onOpenPlayer} />
                <td className={tdNum}>{t.innings}</td>
                <td className={cn(tdNum, "font-semibold")}>{t.runs}</td>
                <td className={tdNum}>
                  {t.highest}
                  {t.highestNotOut && "*"}
                </td>
                <td className={tdNum}>{fmt.avg(t.runs, t.innings - t.notOuts)}</td>
                <td className={tdNum}>{fmt.sr(t.runs, t.ballsFaced)}</td>
                <td className={tdNum}>
                  {t.fours}/{t.sixes}
                </td>
                <td className={tdNum}>{t.dotsFacedOf ? t.dotsFaced : "–"}</td>
                <td className={tdNum}>{fmt.dotPct(t.dotsFaced, t.dotsFacedOf)}</td>
              </tr>
            ))}
          </tbody>
        </DataTable>
        <p className="mt-2 text-xs text-muted-foreground">{DOTS_FACED_NOTE}</p>
      </Card>

      <Card title="Bowling">
        {bowling.length ? (
          <>
            <DataTable caption="Bowling leaderboard">
              <thead>
                <tr>
                  <th className={cn(th, "w-10")}>#</th>
                  <th className={th}>Player</th>
                  <th className={cn(th, "text-right")}>Overs</th>
                  <th className={cn(th, "text-right")}>Wkts</th>
                  <th className={cn(th, "text-right")}>Runs given</th>
                  <th className={cn(th, "text-right")}>Best</th>
                  <th className={cn(th, "text-right")}>Econ</th>
                  <th className={cn(th, "text-right")}>Dot balls</th>
                  <th className={cn(th, "text-right")}>Dot %</th>
                </tr>
              </thead>
              <tbody>
                {bowling.map((t, i) => (
                  <tr key={t.key} className="group">
                    <td className={cn(td, "text-muted-foreground")}>{i + 1}</td>
                    <PlayerCell t={t} onOpen={onOpenPlayer} />
                    <td className={tdNum}>{ballsToOvers(t.ballsBowled)}</td>
                    <td className={cn(tdNum, "font-semibold")}>{t.wickets}</td>
                    <td className={tdNum}>{t.runsConceded}</td>
                    <td className={tdNum}>{t.best ? `${t.best.w}/${t.best.r}` : "–"}</td>
                    <td className={tdNum}>{fmt.econ(t.runsConceded, t.ballsBowled)}</td>
                    <td className={tdNum}>{t.dotsBowledOf ? t.dotsBowled : "–"}</td>
                    <td className={tdNum}>{fmt.dotPct(t.dotsBowled, t.dotsBowledOf)}</td>
                  </tr>
                ))}
              </tbody>
            </DataTable>
            <p className="mt-2 text-xs text-muted-foreground">{DOTS_BOWLED_NOTE}</p>
          </>
        ) : (
          <Empty>No bowling yet.</Empty>
        )}
      </Card>

      <Card title="Fielding">
        {fielding.length ? (
          <DataTable caption="Fielding leaderboard">
            <thead>
              <tr>
                <th className={cn(th, "w-10")}>#</th>
                <th className={th}>Player</th>
                <th className={cn(th, "text-right")}>Catches</th>
                <th className={cn(th, "text-right")}>Run outs</th>
                <th className={cn(th, "text-right")}>Stumpings</th>
                <th className={cn(th, "text-right")}>Dismissals</th>
              </tr>
            </thead>
            <tbody>
              {fielding.map((t, i) => (
                <tr key={t.key} className="group">
                  <td className={cn(td, "text-muted-foreground")}>{i + 1}</td>
                  <PlayerCell t={t} onOpen={onOpenPlayer} />
                  <td className={tdNum}>{t.catches}</td>
                  <td className={tdNum}>{t.runOuts}</td>
                  <td className={tdNum}>{t.stumpings}</td>
                  <td className={cn(tdNum, "font-semibold")}>{t.dismissals}</td>
                </tr>
              ))}
            </tbody>
          </DataTable>
        ) : (
          <Empty>No fielding dismissals yet.</Empty>
        )}
      </Card>
    </div>
  );
}

function PlayerCell({ t, onOpen }: { t: Totals; onOpen?: (playerId: string) => void }) {
  return (
    <td className={td}>
      {onOpen && t.playerId ? (
        <button
          type="button"
          onClick={() => onOpen(t.playerId!)}
          className="text-left font-medium text-navy underline-offset-2 hover:underline"
        >
          {t.name}
        </button>
      ) : (
        t.name
      )}
      {!t.playerId && <span className="ml-1.5 text-xs text-muted-foreground">guest</span>}
    </td>
  );
}

function battingRows(t: Totals): [string, string][] {
  return [
    ["Innings", String(t.innings)],
    ["Runs", String(t.runs)],
    ["Highest score", t.innings ? `${t.highest}${t.highestNotOut ? "*" : ""}` : "–"],
    ["Average", fmt.avg(t.runs, t.innings - t.notOuts)],
    ["Strike rate", fmt.sr(t.runs, t.ballsFaced)],
    ["4s / 6s", `${t.fours} / ${t.sixes}`],
    ["Dot balls faced", fmt.dots(t.dotsFaced, t.dotsFacedOf)],
    ["50s / 100s", `${t.fifties} / ${t.hundreds}`],
    ["Not outs", String(t.notOuts)],
  ];
}

function bowlingRows(t: Totals): [string, string][] {
  return [
    ["Overs", ballsToOvers(t.ballsBowled)],
    ["Wickets", String(t.wickets)],
    ["Runs given", String(t.runsConceded)],
    ["Dot balls bowled", fmt.dots(t.dotsBowled, t.dotsBowledOf)],
    ["Best", t.best ? `${t.best.w}/${t.best.r}` : "–"],
    ["Economy", fmt.econ(t.runsConceded, t.ballsBowled)],
    ["Average", t.wickets ? (t.runsConceded / t.wickets).toFixed(2) : "–"],
    ["Strike rate", t.wickets ? (t.ballsBowled / t.wickets).toFixed(2) : "–"],
    ["Maidens", String(t.maidens)],
    ["Run outs / stumpings", `${t.runOuts} / ${t.stumpings}`],
  ];
}

const bowlingText = (s: PlayerStat) =>
  s.bowled ? `${ballsToOvers(s.balls_bowled)}-${s.maidens}-${s.runs_conceded}-${s.wickets}` : "–";

/** Downloads this Performance page as an A4 PDF, with the header shown on screen. */
function PdfButton({
  playerId,
  totals: t,
  scope,
  rows,
}: {
  playerId: string;
  totals: Totals;
  scope: string;
  rows: { s: PlayerStat; m: CricketMatch }[];
}) {
  const { data: p } = useQuery(myPlayerQuery(playerId));
  const [busy, setBusy] = useState(false);

  async function download() {
    setBusy(true);
    try {
      const { downloadPerformancePdf } = await import("@/lib/performance-pdf");
      await downloadPerformancePdf({
        name: p ? `${p.first_name} ${p.last_name}` : t.name,
        details: p
          ? [
              p.leadership && leadershipLabels[p.leadership],
              p.playing_role && playingRoleLabels[p.playing_role],
              p.playing_style,
              p.jersey_number != null && `#${p.jersey_number}`,
            ]
              .filter(Boolean)
              .join(" · ")
          : "",
        photoUrl: squadPhotoUrl(p?.photo_path),
        scope,
        totals: [
          ["Matches", String(t.matches)],
          ["Runs", String(t.runs)],
          ["Wickets", String(t.wickets)],
          ["Catches", String(t.catches)],
        ],
        batting: battingRows(t),
        bowling: bowlingRows(t),
        matches: rows.map(({ s, m }) => [
          `vs ${m.opponent}\n${m.tournament}`,
          formatDate(m.match_date),
          m.result_text || resultLabels[m.result],
          battingText(s),
          bowlingText(s),
          fieldingText(s),
        ]),
      });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't make the PDF.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Button variant="outline" onClick={download} disabled={busy}>
      <Download aria-hidden /> {busy ? "Making PDF…" : "Download PDF"}
    </Button>
  );
}

/** Header card with the player's name, initials or photo, and playing role. */
function PlayerHeader({ playerId }: { playerId: string }) {
  const { data: p } = useQuery(myPlayerQuery(playerId));
  if (!p) return null;
  const name = `${p.first_name} ${p.last_name}`;
  const photo = squadPhotoUrl(p.photo_path);
  const details = [
    p.leadership && leadershipLabels[p.leadership],
    p.playing_role && playingRoleLabels[p.playing_role],
    p.playing_style,
  ].filter(Boolean);
  return (
    <div className="mb-6 flex items-center gap-5 rounded-xl bg-gradient-to-r from-[#04102e] to-navy p-6 text-white shadow-card">
      {photo ? (
        <img
          src={photo}
          alt=""
          className="size-20 shrink-0 rounded-full object-cover ring-4 ring-white/25"
        />
      ) : (
        <Initials name={name} className="size-20 bg-gold text-3xl text-navy" />
      )}
      <div className="min-w-0">
        <p className="truncate font-display text-3xl font-semibold">{name}</p>
        {details.length > 0 && <p className="truncate text-white/75">{details.join(" · ")}</p>}
      </div>
    </div>
  );
}

function StatList({ title, rows }: { title: string; rows: [string, ReactNode][] }) {
  return (
    <section className="overflow-hidden rounded-xl border border-border bg-card shadow-card">
      <div className="h-1 bg-gold" aria-hidden />
      <div className="p-5">
        <h3 className="text-xl font-semibold text-navy">{title}</h3>
        <dl className="mt-3">
          {rows.map(([label, value]) => (
            <div
              key={label}
              className="flex items-center justify-between gap-3 border-b border-border/70 px-1 py-2.5 last:border-b-0"
            >
              <dt className="text-sm">{label}</dt>
              <dd className="text-sm font-medium tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}

function fieldingText(s: PlayerStat) {
  const parts = [
    s.catches && `${s.catches} ct`,
    s.caught_behind && `${s.caught_behind} ct (wk)`,
    s.run_outs && `${s.run_outs} RO`,
    s.stumpings && `${s.stumpings} st`,
  ].filter(Boolean);
  return parts.length ? parts.join(", ") : "–";
}

function battingText(s: PlayerStat) {
  if (!s.batted) return "DNB";
  const boundaries = [s.fours && `${s.fours}×4`, s.sixes && `${s.sixes}×6`].filter(Boolean);
  return `${s.runs}${s.not_out ? "*" : ""} (${s.balls_faced})${boundaries.length ? ` · ${boundaries.join(" ")}` : ""}`;
}

/**
 * One player's performance: totals, batting and bowling details, match by match.
 * Used on the player page, in "View as player" and from the admin leaderboards.
 */
export function PlayerPerformance({
  playerId,
  withHeader = false,
  onBack,
}: {
  playerId: string | null;
  withHeader?: boolean;
  onBack?: () => void;
}) {
  const [tournament, setTournament] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);
  const names = usePlayerNames();
  const { matches, stats, filteredMatches, filteredStats } = useFiltered(tournament);

  if (!playerId) return <Empty>This account isn't linked to a player.</Empty>;
  if (matches.isPending || stats.isPending) return <Loading />;
  if (matches.error || stats.error) return <LoadError error={matches.error ?? stats.error} />;

  const open = openId && matches.data.find((m) => m.id === openId);
  if (open)
    return (
      <Scorecard
        match={open}
        stats={stats.data.filter((s) => s.match_id === open.id)}
        onBack={() => setOpenId(null)}
        backLabel="Back to performance"
        highlight={playerId}
      />
    );

  const mine = filteredStats.filter((s) => s.player_id === playerId);
  const t = totalsByPlayer(mine, names)[0];
  const matchById = new Map(filteredMatches.map((m) => [m.id, m]));
  const rows = mine
    .map((s) => ({ s, m: matchById.get(s.match_id)! }))
    .filter((r) => r.m)
    .sort((a, b) => (b.m.match_date ?? "").localeCompare(a.m.match_date ?? ""));

  return (
    <section aria-labelledby="perf-title">
      {onBack && (
        <button
          type="button"
          onClick={onBack}
          className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-navy"
        >
          <ArrowLeft className="size-4" aria-hidden /> Back to leaderboards
        </button>
      )}
      {withHeader && <PlayerHeader playerId={playerId} />}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="perf-title" className="text-3xl text-navy">
            Performance
          </h2>
          <p className="mt-1 text-muted-foreground">
            Batting, bowling and fielding from the club's matches.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <TournamentFilter matches={matches.data} value={tournament} onChange={setTournament} />
          {t && (
            <PdfButton
              playerId={playerId}
              totals={t}
              scope={tournament || "All tournaments"}
              rows={rows}
            />
          )}
        </div>
      </div>

      {!t ? (
        <div className="mt-6">
          <Empty>No match stats yet. They appear here once the club adds a match.</Empty>
        </div>
      ) : (
        <>
          <div className="mt-6 grid grid-cols-2 gap-4 md:grid-cols-4">
            <Stat label="Matches" value={t.matches} />
            <Stat label="Runs" value={t.runs} />
            <Stat label="Wickets" value={t.wickets} />
            <Stat label="Catches" value={t.catches} />
          </div>

          <div className="mt-6 grid gap-4 md:grid-cols-2">
            <StatList title="Batting" rows={battingRows(t)} />
            <StatList title="Bowling" rows={bowlingRows(t)} />
          </div>

          <Card title="Match by match">
            <DataTable caption="Match by match">
              <thead>
                <tr>
                  <th className={th}>Match</th>
                  <th className={th}>Result</th>
                  <th className={cn(th, "text-right")}>Batting</th>
                  <th className={cn(th, "text-right")}>Bowling (O-M-R-W)</th>
                  <th className={cn(th, "text-right")}>Fielding</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(({ s, m }) => (
                  <tr key={s.id} className="group">
                    <td className={td}>
                      <button
                        type="button"
                        onClick={() => setOpenId(m.id)}
                        className="text-left font-medium text-navy underline-offset-2 hover:underline"
                      >
                        vs {m.opponent}
                      </button>
                      <span className="block text-xs text-muted-foreground">
                        {formatDate(m.match_date)} · <TournamentLink name={m.tournament} />
                      </span>
                    </td>
                    <td className={td}>
                      <ResultBadge match={m} />
                    </td>
                    <td className={tdNum}>{battingText(s)}</td>
                    <td className={tdNum}>{bowlingText(s)}</td>
                    <td className={tdNum}>{fieldingText(s)}</td>
                  </tr>
                ))}
              </tbody>
            </DataTable>
          </Card>
        </>
      )}

      {!onBack && <TeamTopThree tournament={tournament} />}
    </section>
  );
}

/** Small club leaders strip on the player tab. */
function TeamTopThree({ tournament }: { tournament: string }) {
  const names = usePlayerNames();
  const { filteredStats } = useFiltered(tournament);
  const totals = totalsByPlayer(filteredStats, names).filter((t) => t.playerId);
  if (!totals.length) return null;
  const lists: [string, Totals[], (t: Totals) => ReactNode][] = [
    ["Most runs", [...totals].sort((a, b) => b.runs - a.runs), (t) => t.runs],
    ["Most wickets", [...totals].sort((a, b) => b.wickets - a.wickets), (t) => t.wickets],
    [
      "Most dismissals",
      [...totals].sort((a, b) => b.dismissals - a.dismissals),
      (t) => t.dismissals,
    ],
  ];
  return (
    <Card
      title={
        <span className="inline-flex items-center gap-2">
          <Trophy className="size-5 text-gold" aria-hidden /> Club leaders
        </span>
      }
    >
      <div className="grid gap-4 md:grid-cols-3">
        {lists.map(([label, list, value]) => (
          <div key={label} className="rounded-xl border border-border bg-card p-4 shadow-card">
            <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
              {label}
            </p>
            <ol className="mt-2 space-y-1.5">
              {list.slice(0, 3).map((t, i) => (
                <li key={t.key} className="flex items-center justify-between gap-2 text-sm">
                  <span className="truncate">
                    <span className="mr-2 text-muted-foreground">{i + 1}.</span>
                    {t.name}
                  </span>
                  <span className="font-semibold text-navy tabular-nums">{value(t)}</span>
                </li>
              ))}
            </ol>
          </div>
        ))}
      </div>
    </Card>
  );
}
