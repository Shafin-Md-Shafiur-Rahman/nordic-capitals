import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { AlertTriangle, FileUp, Pencil, Plus, Trash2, Upload } from "lucide-react";
import { useMemo, useState, type FormEvent } from "react";
import { toast } from "sonner";

import {
  Badge,
  DataTable,
  Empty,
  Field,
  FormDialog,
  Loading,
  LoadError,
  ModuleOnly,
  PageHeader,
  td,
  th,
} from "@/components/admin/ui";
import {
  Leaderboards,
  MatchLink,
  PlayerPerformance,
  ResultBadge,
  Scorecard,
  TournamentFilter,
  TournamentLink,
} from "@/components/performance";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { describeError } from "@/lib/admin";
import {
  ballsToOvers,
  clubPlayersQuery,
  cricketMatchesQuery,
  cricketStatsQuery,
  csvKind,
  fmt,
  formatDate,
  guessResult,
  matchName,
  nameKey,
  nameLinksQuery,
  oversToBalls,
  OUR_TEAM,
  parseCsv,
  playersOf,
  resultLabels,
  safeLink,
  tournamentsQuery,
  tournamentValues,
  scoreOf,
  teamsIn,
  type ClubPlayer,
  type CricketMatch,
  type CsvKind,
  type ImportedPlayer,
  type MatchResult,
  type MatchStatus,
  type PlayerStat,
  type Tournament,
  type ParsedFiles,
} from "@/lib/performance";
import { parseCricClubs, type CricClubsMatch } from "@/lib/cricclubs";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/admin/performance")({
  head: () => ({ meta: [{ title: "Performance — Nordic Capitals" }] }),
  component: () => (
    <ModuleOnly module="performance">
      <PerformancePage />
    </ModuleOnly>
  ),
});

type Tab = "leaders" | "matches" | "import" | "tournaments" | "names";
const tabs: [Tab, string][] = [
  ["leaders", "Leaderboards"],
  ["matches", "Matches"],
  ["import", "Import a match"],
  ["tournaments", "Tournaments"],
  ["names", "Linked names"],
];

function PerformancePage() {
  const [tab, setTab] = useState<Tab>("leaders");
  const [openId, setOpenId] = useState<string | null>(null);
  const [playerId, setPlayerId] = useState<string | null>(null);

  return (
    <div className="max-w-5xl">
      <PageHeader
        title="Performance"
        description={`Match stats for ${OUR_TEAM} players from CricHeroes or CricClubs. Import the CricHeroes batting, bowling and fielding leaderboard CSVs, or a CricClubs scorecard CSV, for a match; players see their own stats on their player page.`}
        actions={
          tab !== "import" && (
            <Button onClick={() => setTab("import")}>
              <Upload aria-hidden /> Import a match
            </Button>
          )
        }
      />
      <div className="mt-6 inline-flex flex-wrap gap-1 rounded-lg border border-border bg-card p-1">
        {tabs.map(([t, label]) => (
          <button
            key={t}
            type="button"
            onClick={() => {
              setTab(t);
              setOpenId(null);
              setPlayerId(null);
            }}
            className={cn(
              "rounded-md px-3 py-1.5 text-sm font-medium transition-colors",
              tab === t ? "bg-navy text-white" : "text-muted-foreground hover:text-navy",
            )}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="mt-6">
        {tab === "leaders" &&
          (playerId ? (
            <PlayerPerformance
              key={playerId}
              playerId={playerId}
              withHeader
              onBack={() => setPlayerId(null)}
            />
          ) : (
            <Leaderboards onOpenPlayer={setPlayerId} />
          ))}
        {tab === "matches" && (
          <MatchesTab
            openId={openId}
            setOpenId={setOpenId}
            onOpenPlayer={(id) => {
              setPlayerId(id);
              setTab("leaders");
            }}
          />
        )}
        {tab === "import" && (
          <ImportMatch
            onSaved={(id) => {
              setOpenId(id);
              setTab("matches");
            }}
          />
        )}
        {tab === "tournaments" && <TournamentsTab />}
        {tab === "names" && <LinkedNames />}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Matches
// ---------------------------------------------------------------------------

function MatchesTab({
  openId,
  setOpenId,
  onOpenPlayer,
}: {
  openId: string | null;
  setOpenId: (id: string | null) => void;
  onOpenPlayer: (playerId: string) => void;
}) {
  const queryClient = useQueryClient();
  const matches = useQuery(cricketMatchesQuery);
  const stats = useQuery(cricketStatsQuery);
  const [tournament, setTournament] = useState("");

  if (matches.isPending || stats.isPending) return <Loading />;
  if (matches.error || stats.error) return <LoadError error={matches.error ?? stats.error} />;

  const open = openId ? matches.data.find((m) => m.id === openId) : null;
  const shown = matches.data.filter((m) => !tournament || m.tournament === tournament);

  async function remove(m: CricketMatch) {
    if (!window.confirm(`Delete the match against ${m.opponent} and all its stats?`)) return;
    const { error } = await supabase.from("cricket_matches").delete().eq("id", m.id);
    if (error) return toast.error(describeError(error));
    toast.success("Match deleted");
    setOpenId(null);
    void queryClient.invalidateQueries({ queryKey: ["cricket"] });
  }

  if (open)
    return (
      <Scorecard
        match={open}
        stats={stats.data.filter((s) => s.match_id === open.id)}
        onBack={() => setOpenId(null)}
        onOpenPlayer={onOpenPlayer}
        actions={
          <>
            <EditMatchDialog match={open} />
            <Button variant="outline" onClick={() => remove(open)} className="text-ball">
              <Trash2 aria-hidden /> Delete
            </Button>
          </>
        }
      />
    );

  if (!matches.data.length) return <Empty>No matches yet. Use “Import a match” to add one.</Empty>;

  const players = new Map<string, number>();
  for (const s of stats.data) players.set(s.match_id, (players.get(s.match_id) ?? 0) + 1);

  const won = shown.filter((m) => m.result === "won").length;
  const lost = shown.filter((m) => m.result === "lost").length;

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <TournamentFilter matches={matches.data} value={tournament} onChange={setTournament} />
        <p className="text-sm text-muted-foreground">
          {shown.length} {shown.length === 1 ? "match" : "matches"} · {won} won · {lost} lost
        </p>
      </div>
      <DataTable caption="Matches">
        <thead>
          <tr>
            <th className={th}>Date</th>
            <th className={th}>Match</th>
            <th className={cn(th, "text-right")}>Score</th>
            <th className={th}>Result</th>
            <th className={th}>
              <span className="sr-only">CricHeroes</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {shown.map((m) => (
            <tr key={m.id} className="group cursor-pointer" onClick={() => setOpenId(m.id)}>
              <td className={cn(td, "whitespace-nowrap")}>{formatDate(m.match_date)}</td>
              <td className={td}>
                <button type="button" className="text-left font-medium text-navy hover:underline">
                  vs {m.opponent}
                </button>
                <span className="block text-xs text-muted-foreground">
                  <TournamentLink name={m.tournament} /> · {players.get(m.id) ?? 0} players
                </span>
              </td>
              <td className={cn(td, "text-right whitespace-nowrap tabular-nums")}>
                {fmt.score(m.our_runs, m.our_wickets)}
                <span className="text-muted-foreground">
                  {" "}
                  v {fmt.score(m.opp_runs, m.opp_wickets)}
                </span>
              </td>
              <td className={td}>
                <ResultBadge match={m} />
              </td>
              <td className={td}>
                <MatchLink url={m.source_reference} compact />
              </td>
            </tr>
          ))}
        </tbody>
      </DataTable>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Match details form (shared by import and edit)
// ---------------------------------------------------------------------------

type Details = {
  tournament: string;
  /** Link for a tournament added while importing. */
  tournament_link: string;
  match_date: string;
  opponent: string;
  source_reference: string;
  our_runs: string;
  our_wickets: string;
  our_overs: string;
  opp_runs: string;
  opp_wickets: string;
  opp_overs: string;
  result: MatchResult;
  result_text: string;
};

function detailsToRow(d: Details) {
  const num = (v: string) => (v.trim() === "" ? null : Number.parseInt(v, 10));
  const balls = (v: string) => (v.trim() === "" ? null : oversToBalls(v.trim()));
  return {
    tournament: d.tournament.trim(),
    match_date: d.match_date || null,
    opponent: d.opponent.trim(),
    source_reference: d.source_reference.trim() || null,
    our_runs: num(d.our_runs),
    our_wickets: num(d.our_wickets),
    our_balls: balls(d.our_overs),
    opp_runs: num(d.opp_runs),
    opp_wickets: num(d.opp_wickets),
    opp_balls: balls(d.opp_overs),
    result: d.result,
    result_text: d.result_text.trim() || null,
  };
}

/** Choose a saved tournament, or add a new one with its link. */
function TournamentPicker({ d, set }: { d: Details; set: (patch: Partial<Details>) => void }) {
  const { data: tournaments = [] } = useQuery(tournamentsQuery);
  const known = tournaments.some((t) => t.name === d.tournament);
  const [adding, setAdding] = useState(false);
  const isNew = adding || (!known && d.tournament !== "" && tournaments.length > 0);
  const showInputs = isNew || tournaments.length === 0;

  return (
    <div className="space-y-2 sm:col-span-2">
      <Label htmlFor="m-tournament" className="text-sm font-semibold">
        Tournament
      </Label>
      {tournaments.length > 0 && (
        <select
          id="m-tournament"
          value={showInputs ? "__new" : d.tournament}
          onChange={(e) => {
            if (e.target.value === "__new") {
              setAdding(true);
              set({ tournament: "", tournament_link: "" });
            } else {
              setAdding(false);
              set({ tournament: e.target.value, tournament_link: "" });
            }
          }}
          className="field-control"
        >
          {!d.tournament && !showInputs && <option value="">Choose a tournament…</option>}
          {tournaments.map((t) => (
            <option key={t.name} value={t.name}>
              {t.name}
            </option>
          ))}
          <option value="__new">+ New tournament…</option>
        </select>
      )}
      {showInputs && (
        <div className="grid gap-3 rounded-lg border border-border bg-muted/30 p-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="m-tournament-name" className="text-xs font-semibold">
              New tournament name
            </Label>
            <Input
              id="m-tournament-name"
              required
              value={d.tournament}
              onChange={(e) => set({ tournament: e.target.value })}
              placeholder="e.g. Finn-Bangla Cricket Tournament 2027"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="m-tournament-link" className="text-xs font-semibold">
              Tournament link (optional)
            </Label>
            <Input
              id="m-tournament-link"
              type="url"
              value={d.tournament_link}
              onChange={(e) => set({ tournament_link: e.target.value })}
              placeholder="https://cricheroes.com/tournament/…"
            />
          </div>
        </div>
      )}
      <p className="text-xs text-muted-foreground">
        The tournament link opens the tournament's page; change links in the Tournaments tab.
      </p>
    </div>
  );
}

/** Saves the link of a tournament added in the match form. */
async function saveTournamentLink(d: Details) {
  const link = d.tournament_link.trim();
  if (!link || !d.tournament.trim()) return null;
  if (!safeLink(link)) return "The tournament link should start with https://";
  const { error } = await supabase
    .from("cricket_tournaments")
    .upsert({ name: d.tournament.trim(), link });
  return error ? describeError(error) : null;
}

function DetailsFields({ d, set }: { d: Details; set: (patch: Partial<Details>) => void }) {
  const input = (key: keyof Details, label: string, props: Record<string, unknown> = {}) => (
    <div className="space-y-1.5">
      <Label htmlFor={`m-${key}`} className="text-sm font-semibold">
        {label}
      </Label>
      <Input
        id={`m-${key}`}
        value={d[key]}
        onChange={(e) => set({ [key]: e.target.value } as Partial<Details>)}
        {...props}
      />
    </div>
  );
  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <TournamentPicker d={d} set={set} />
        {input("match_date", "Date", { type: "date" })}
        {input("opponent", "Opponent", { required: true })}
        {input("source_reference", "CricHeroes match link (optional)", {
          type: "url",
          placeholder: "https://cricheroes.com/scorecard/…",
        })}
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <fieldset className="rounded-lg border border-border p-3">
          <legend className="px-1 text-sm font-semibold">{OUR_TEAM} score</legend>
          <div className="grid grid-cols-3 gap-2">
            {input("our_runs", "Runs", { inputMode: "numeric" })}
            {input("our_wickets", "Wickets", { inputMode: "numeric" })}
            {input("our_overs", "Overs", { inputMode: "decimal" })}
          </div>
        </fieldset>
        <fieldset className="rounded-lg border border-border p-3">
          <legend className="px-1 text-sm font-semibold">Opponent score</legend>
          <div className="grid grid-cols-3 gap-2">
            {input("opp_runs", "Runs", { inputMode: "numeric" })}
            {input("opp_wickets", "Wickets", { inputMode: "numeric" })}
            {input("opp_overs", "Overs", { inputMode: "decimal" })}
          </div>
        </fieldset>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="m-result" className="text-sm font-semibold">
            Result
          </Label>
          <select
            id="m-result"
            value={d.result}
            onChange={(e) => set({ result: e.target.value as MatchResult })}
            className="field-control"
          >
            {Object.entries(resultLabels).map(([v, l]) => (
              <option key={v} value={v}>
                {v === "unknown" ? "Not set" : l}
              </option>
            ))}
          </select>
        </div>
        {input("result_text", "Result text", { placeholder: "Lost by 5 wickets" })}
      </div>
    </div>
  );
}

function EditMatchDialog({ match }: { match: CricketMatch }) {
  const queryClient = useQueryClient();
  const { data: matches } = useQuery(cricketMatchesQuery);
  const initial = (): Details => ({
    tournament: match.tournament,
    tournament_link: "",
    match_date: match.match_date ?? "",
    opponent: match.opponent,
    source_reference: match.source_reference ?? "",
    our_runs: match.our_runs?.toString() ?? "",
    our_wickets: match.our_wickets?.toString() ?? "",
    our_overs: match.our_balls != null ? ballsToOvers(match.our_balls) : "",
    opp_runs: match.opp_runs?.toString() ?? "",
    opp_wickets: match.opp_wickets?.toString() ?? "",
    opp_overs: match.opp_balls != null ? ballsToOvers(match.opp_balls) : "",
    result: match.result,
    result_text: match.result_text ?? "",
  });
  const [d, setD] = useState<Details>(initial);

  return (
    <FormDialog
      title="Edit match details"
      trigger={
        <Button variant="outline" onClick={() => setD(initial())}>
          <Pencil aria-hidden /> Edit details
        </Button>
      }
      submitLabel="Save"
      onSubmit={async () => {
        const linkProblem = await saveTournamentLink(d);
        if (linkProblem) return linkProblem;
        const { error } = await supabase
          .from("cricket_matches")
          .update(detailsToRow(d))
          .eq("id", match.id);
        if (error) throw new Error(describeError(error));
        toast.success("Match updated");
        void queryClient.invalidateQueries({ queryKey: ["cricket"] });
        return null;
      }}
    >
      <DetailsFields d={d} set={(p) => setD((x) => ({ ...x, ...p }))} />
    </FormDialog>
  );
}

// ---------------------------------------------------------------------------
// Import
// ---------------------------------------------------------------------------

const kindLabels: Record<CsvKind, string> = {
  batting: "Batting",
  bowling: "Bowling",
  fielding: "Fielding",
};

type Choice = { playerId: string | null; status: MatchStatus };

const statusBadge: Record<
  MatchStatus,
  { tone: "good" | "warn" | "bad" | "neutral"; label: string }
> = {
  linked: { tone: "good", label: "Remembered" },
  matched: { tone: "good", label: "Matched" },
  similar: { tone: "warn", label: "Check: similar name" },
  guest: { tone: "neutral", label: "Guest (remembered)" },
  not_found: { tone: "bad", label: "Not found – guest?" },
};

function ImportMatch({ onSaved }: { onSaved: (id: string) => void }) {
  const queryClient = useQueryClient();
  const club = useQuery(clubPlayersQuery);
  const links = useQuery(nameLinksQuery);
  const { data: matches } = useQuery(cricketMatchesQuery);
  const [files, setFiles] = useState<ParsedFiles>({});
  const [fileNames, setFileNames] = useState<Partial<Record<CsvKind, string>>>({});
  const [teamId, setTeamId] = useState("");
  const [d, setD] = useState<Details | null>(null);
  const [choices, setChoices] = useState<Record<number, Choice>>({});
  const [saving, setSaving] = useState(false);
  const [saveAnyway, setSaveAnyway] = useState(false);
  const { data: savedStats } = useQuery(cricketStatsQuery);

  const teams = useMemo(() => teamsIn(files), [files]);
  const ours = useMemo(() => (teamId ? playersOf(files, teamId) : []), [files, teamId]);
  const duplicate = useMemo(
    () => findDuplicate(ours, d, matches ?? [], savedStats ?? []),
    [ours, d, matches, savedStats],
  );

  function prepare(next: ParsedFiles, team: string) {
    const all = teamsIn(next);
    const other = all.find((t) => t.id !== team);
    const us = scoreOf(next, team);
    const them = other ? scoreOf(next, other.id) : { runs: 0, wickets: 0, balls: 0 };
    const guess = other ? guessResult(us, them) : { result: "unknown" as const, text: "" };
    setD((prev) => ({
      tournament: prev?.tournament ?? matches?.[0]?.tournament ?? "",
      tournament_link: prev?.tournament_link ?? "",
      match_date: prev?.match_date ?? "",
      source_reference: prev?.source_reference ?? "",
      opponent: other?.name ?? "",
      our_runs: String(us.runs),
      our_wickets: String(us.wickets),
      our_overs: ballsToOvers(us.balls),
      opp_runs: other ? String(them.runs) : "",
      opp_wickets: other ? String(them.wickets) : "",
      opp_overs: other ? ballsToOvers(them.balls) : "",
      result: guess.result,
      result_text: guess.text,
    }));
    const known = new Map((links.data ?? []).map((l) => [Number(l.source_player_id), l]));
    // CricHeroes often gives the same person a new ID per match, so also remember by name.
    const byName = new Map(
      [...(links.data ?? [])]
        .sort((a, b) => a.updated_at.localeCompare(b.updated_at))
        .map((l) => [nameKey(l.source_name), l]),
    );
    const picks: Record<number, Choice> = {};
    for (const p of playersOf(next, team)) {
      const link = known.get(p.source_player_id) ?? byName.get(nameKey(p.name));
      picks[p.source_player_id] = link
        ? { playerId: link.player_id, status: link.is_guest ? "guest" : "linked" }
        : matchName(p.name, club.data ?? []);
    }
    setChoices(picks);
  }

  async function addFiles(list: FileList | null) {
    if (!list) return;
    let next: ParsedFiles = { ...files };
    let names = { ...fileNames };
    let scorecard: CricClubsMatch | null = null;
    for (const file of Array.from(list)) {
      const text = await file.text();
      // A CricClubs scorecard holds the whole match, so it replaces any other files.
      const cc = parseCricClubs(text);
      if (cc) {
        scorecard = cc;
        next = cc.files;
        names = { batting: file.name, bowling: file.name, fielding: file.name };
        continue;
      }
      const rows = parseCsv(text);
      const kind = csvKind(rows);
      if (!kind) {
        toast.error(
          `${file.name} doesn't look like a CricHeroes leaderboard CSV or a CricClubs scorecard.`,
        );
        continue;
      }
      next[kind] = rows;
      names[kind] = file.name;
    }
    setFiles(next);
    setFileNames(names);
    const all = teamsIn(next);
    const team =
      (teamId && all.some((t) => t.id === teamId) && teamId) ||
      all.find((t) => t.name.trim().toLowerCase() === OUR_TEAM.toLowerCase())?.id ||
      all.find((t) => /nordic/i.test(t.name))?.id ||
      "";
    setTeamId(team);
    if (!team) return;
    prepare(next, team);
    if (scorecard) applyScorecard(scorecard, team);
  }

  /** Fills the match details from a CricClubs scorecard: exact totals, date and result. */
  function applyScorecard(m: CricClubsMatch, team: string) {
    const opponent = m.teams.find((t) => t !== team) ?? "";
    const us = m.totals[team];
    const them = m.totals[opponent];
    const result: MatchResult = m.result.noResult
      ? "no_result"
      : m.result.tied
        ? "tied"
        : m.result.winner === team
          ? "won"
          : m.result.winner
            ? "lost"
            : "unknown";
    const margin = m.result.margin.toLowerCase();
    const text =
      (result === "won" ? `Won by ${margin}` : result === "lost" ? `Lost by ${margin}` : "") +
      (m.stage ? `${result === "won" || result === "lost" ? " " : ""}(${m.stage})` : "");
    setD((prev) =>
      prev
        ? {
            ...prev,
            tournament: m.tournament || prev.tournament,
            match_date: m.date ?? prev.match_date,
            opponent,
            ...(us && {
              our_runs: String(us.runs),
              our_wickets: String(us.wickets),
              our_overs: ballsToOvers(us.balls),
            }),
            ...(them && {
              opp_runs: String(them.runs),
              opp_wickets: String(them.wickets),
              opp_overs: ballsToOvers(them.balls),
            }),
            result,
            result_text: text.trim() || prev.result_text,
          }
        : prev,
    );
  }

  function reset() {
    setFiles({});
    setFileNames({});
    setTeamId("");
    setD(null);
    setChoices({});
    setSaveAnyway(false);
  }

  async function save(e: FormEvent) {
    e.preventDefault();
    if (!d) return;
    const row = detailsToRow(d);
    if (!row.tournament || !row.opponent) return toast.error("Add the tournament and opponent.");
    if (duplicate && !saveAnyway)
      return toast.error("This match is already saved. See the warning above.");
    setSaving(true);
    const linkProblem = await saveTournamentLink(d);
    if (linkProblem) {
      setSaving(false);
      return toast.error(linkProblem);
    }
    const players = ours.map((p: ImportedPlayer) => ({
      ...p,
      player_id: choices[p.source_player_id]?.playerId ?? null,
    }));
    const { data, error } = await supabase.rpc("import_cricket_match", {
      p_match: row,
      p_players: players,
    });
    setSaving(false);
    if (error) return toast.error(describeError(error));
    toast.success(`Match saved with ${players.length} ${OUR_TEAM} players`);
    void queryClient.invalidateQueries({ queryKey: ["cricket"] });
    reset();
    onSaved(data);
  }

  if (club.isPending || links.isPending) return <Loading />;
  if (club.error || links.error) return <LoadError error={club.error ?? links.error} />;

  const counts = { linked: 0, matched: 0, similar: 0, guest: 0, not_found: 0 };
  for (const c of Object.values(choices)) counts[c.status]++;
  const kinds: CsvKind[] = ["batting", "bowling", "fielding"];

  return (
    <form onSubmit={save} className="space-y-6">
      <section className="overflow-hidden rounded-xl border border-border bg-card shadow-card">
        <div className="h-1 bg-gold" aria-hidden />
        <div className="space-y-4 p-5">
          <div>
            <h2 className="text-lg font-semibold text-navy">1. Choose the CSV files</h2>
            <p className="text-sm text-muted-foreground">
              <strong>CricHeroes:</strong> open the match, then Leaderboard, and download Batting,
              Bowling and Fielding. You can choose all three at once. <strong>CricClubs:</strong>{" "}
              open the match scorecard and download it as CSV (one file with both innings).
            </p>
          </div>
          <label className="flex cursor-pointer flex-col items-center gap-2 rounded-lg border border-dashed border-input bg-muted/40 px-4 py-6 text-center hover:bg-muted">
            <FileUp className="size-6 text-muted-foreground" aria-hidden />
            <span className="text-sm font-medium text-navy">Choose CSV files</span>
            <input
              type="file"
              accept=".csv,text/csv"
              multiple
              className="sr-only"
              onChange={(e) => {
                void addFiles(e.target.files);
                e.target.value = "";
              }}
            />
          </label>
          <ul className="grid gap-2 sm:grid-cols-3">
            {kinds.map((k) => {
              const n = teamId
                ? new Set(
                    (files[k] ?? []).filter((r) => r.team_id === teamId).map((r) => r.player_id),
                  ).size
                : 0;
              return (
                <li
                  key={k}
                  className={cn(
                    "rounded-lg border px-3 py-2 text-sm",
                    files[k] ? "border-emerald-200 bg-emerald-50/60" : "border-border",
                  )}
                >
                  <p className="font-semibold text-navy">{kindLabels[k]}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    {files[k]
                      ? `${fileNames[k]} · ${n} ${OUR_TEAM} players`
                      : "Not chosen yet (optional)"}
                  </p>
                </li>
              );
            })}
          </ul>
          {teams.length > 0 && (
            <div className="max-w-sm space-y-1.5">
              <Label htmlFor="team" className="text-sm font-semibold">
                Our team in these files
              </Label>
              <select
                id="team"
                value={teamId}
                onChange={(e) => {
                  setTeamId(e.target.value);
                  if (e.target.value) prepare(files, e.target.value);
                }}
                className="field-control"
              >
                <option value="">Choose…</option>
                {teams.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
              <p className="text-xs text-muted-foreground">
                Only this team's players are saved. Other teams in the files are skipped.
              </p>
            </div>
          )}
        </div>
      </section>

      {d && teamId && (
        <>
          {duplicate && (
            <div
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800"
            >
              <p className="flex items-center gap-2 font-semibold">
                <AlertTriangle className="size-4" aria-hidden /> Duplicate: this match is already
                saved
              </p>
              <p className="mt-1">
                vs {duplicate.match.opponent} · {formatDate(duplicate.match.match_date)} ·{" "}
                {duplicate.match.tournament}. {duplicate.reason}
              </p>
              <label className="mt-3 flex items-center gap-2">
                <input
                  type="checkbox"
                  className="size-4"
                  checked={saveAnyway}
                  onChange={(e) => setSaveAnyway(e.target.checked)}
                />
                It's a different match, save it anyway
              </label>
            </div>
          )}
          <section className="rounded-xl border border-border bg-card p-5 shadow-card">
            <h2 className="text-lg font-semibold text-navy">2. Match details</h2>
            <p className="mb-4 text-sm text-muted-foreground">
              Scores and the result are worked out from the files. Check them; extras such as byes
              aren't in the CSVs, so you may need to adjust the runs.
            </p>
            <DetailsFields d={d} set={(p) => setD((x) => (x ? { ...x, ...p } : x))} />
          </section>

          <section className="rounded-xl border border-border bg-card p-5 shadow-card">
            <h2 className="text-lg font-semibold text-navy">3. Match {OUR_TEAM} players</h2>
            <p className="mb-4 text-sm text-muted-foreground">
              {ours.length} players: {counts.matched + counts.linked} matched, {counts.similar} to
              check, {counts.not_found} not found
              {counts.guest ? `, ${counts.guest} guests` : ""}. Your choices are remembered for the
              next import.
            </p>
            <DataTable caption="Name matching">
              <thead>
                <tr>
                  <th className={th}>Name in CricHeroes</th>
                  <th className={th}>Club player</th>
                  <th className={th}>Status</th>
                </tr>
              </thead>
              <tbody>
                {ours.map((p) => {
                  const c = choices[p.source_player_id] ?? { playerId: null, status: "not_found" };
                  return (
                    <tr key={p.source_player_id} className="group">
                      <td className={td}>
                        {p.name}
                        {p.is_captain && (
                          <span className="ml-1 text-xs text-muted-foreground">(c)</span>
                        )}
                        {p.is_keeper && (
                          <span className="ml-1 text-xs text-muted-foreground">(wk)</span>
                        )}
                      </td>
                      <td className={td}>
                        <PlayerSelect
                          label={`Club player for ${p.name}`}
                          club={club.data}
                          value={c.playerId}
                          onChange={(playerId) =>
                            setChoices((x) => ({
                              ...x,
                              [p.source_player_id]: {
                                playerId,
                                status: playerId ? "matched" : "guest",
                              },
                            }))
                          }
                        />
                      </td>
                      <td className={td}>
                        <Badge tone={statusBadge[c.status].tone}>
                          {statusBadge[c.status].label}
                        </Badge>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </DataTable>
          </section>

          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={reset}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving || !ours.length || (!!duplicate && !saveAnyway)}>
              {saving ? "Saving…" : "Save match"}
            </Button>
          </div>
        </>
      )}
    </form>
  );
}

/**
 * Finds a saved match that these files repeat: the same CricHeroes players with the
 * same runs, balls, wickets and runs conceded, or the same link, or the same date and
 * opponent.
 */
function findDuplicate(
  ours: ImportedPlayer[],
  d: Details | null,
  matches: CricketMatch[],
  stats: PlayerStat[],
): { match: CricketMatch; reason: string } | null {
  if (!ours.length) return null;
  const byMatch = new Map<string, PlayerStat[]>();
  for (const s of stats) byMatch.set(s.match_id, [...(byMatch.get(s.match_id) ?? []), s]);
  const key = (p: {
    source_player_id: number | null;
    runs: number;
    balls_faced: number;
    balls_bowled: number;
    runs_conceded: number;
    wickets: number;
  }) =>
    [p.source_player_id, p.runs, p.balls_faced, p.balls_bowled, p.runs_conceded, p.wickets].join(
      ":",
    );
  const mine = new Set(ours.map(key));
  for (const m of matches) {
    const saved = (byMatch.get(m.id) ?? []).filter((s) => s.source_player_id != null);
    if (!saved.length) continue;
    const same = saved.filter((s) =>
      mine.has(key({ ...s, source_player_id: Number(s.source_player_id) })),
    );
    if (same.length === saved.length && same.length === ours.length)
      return { match: m, reason: "Every player's runs, balls and wickets are the same." };
  }
  if (d) {
    const link = d.source_reference.trim();
    const byLink = link && matches.find((m) => m.source_reference === link);
    if (byLink) return { match: byLink, reason: "The CricHeroes match link is the same." };
    const byDay =
      d.match_date &&
      matches.find(
        (m) =>
          m.match_date === d.match_date &&
          m.opponent.trim().toLowerCase() === d.opponent.trim().toLowerCase(),
      );
    if (byDay) return { match: byDay, reason: "The date and opponent are the same." };
  }
  return null;
}

function PlayerSelect({
  label,
  club,
  value,
  onChange,
}: {
  label: string;
  club: ClubPlayer[];
  value: string | null;
  onChange: (id: string | null) => void;
}) {
  return (
    <select
      aria-label={label}
      value={value ?? ""}
      onChange={(e) => onChange(e.target.value || null)}
      className="field-control h-9 w-auto max-w-full px-2 text-sm"
    >
      <option value="">— Guest player (not a club member) —</option>
      {club.map((p) => (
        <option key={p.id} value={p.id}>
          {p.name}
        </option>
      ))}
    </select>
  );
}

// ---------------------------------------------------------------------------
// Linked names
// ---------------------------------------------------------------------------

function LinkedNames() {
  const queryClient = useQueryClient();
  const club = useQuery(clubPlayersQuery);
  const links = useQuery(nameLinksQuery);

  if (club.isPending || links.isPending) return <Loading />;
  if (club.error || links.error) return <LoadError error={club.error ?? links.error} />;
  if (!links.data.length) return <Empty>Names are remembered here after the first import.</Empty>;

  const clubName = new Map(club.data.map((p) => [p.id, p.name]));
  // One row per club player, and one per guest name.
  const groups = new Map<
    string,
    { playerId: string | null; title: string; names: Set<string>; ids: number[] }
  >();
  for (const l of links.data) {
    const key = l.player_id ?? `guest:${nameKey(l.source_name)}`;
    let g = groups.get(key);
    if (!g) {
      g = {
        playerId: l.player_id,
        title: (l.player_id && clubName.get(l.player_id)) || l.source_name,
        names: new Set(),
        ids: [],
      };
      groups.set(key, g);
    }
    g.names.add(l.source_name);
    g.ids.push(Number(l.source_player_id));
  }
  const rows = [...groups.values()].sort(
    (a, b) => Number(!a.playerId) - Number(!b.playerId) || a.title.localeCompare(b.title),
  );

  async function change(ids: number[], playerId: string | null) {
    const results = await Promise.all(
      ids.map((id) =>
        supabase.rpc("set_cricket_name_link", {
          p_source_player_id: id,
          p_player_id: playerId as string,
        }),
      ),
    );
    const failed = results.find((r) => r.error);
    if (failed?.error) return toast.error(describeError(failed.error));
    toast.success("Updated in every match");
    void queryClient.invalidateQueries({ queryKey: ["cricket"] });
  }

  return (
    <div>
      <p className="mb-4 text-sm text-muted-foreground">
        Who each CricHeroes name is: one row per club player, then guests. Changing one here also
        fixes every match already imported.
      </p>
      <DataTable caption="Linked names">
        <thead>
          <tr>
            <th className={th}>Player</th>
            <th className={th}>Names in CricHeroes</th>
            <th className={th}>Club player</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((g) => (
            <tr key={g.playerId ?? `guest:${g.title}`} className="group">
              <td className={cn(td, "font-medium")}>
                {g.title}
                {!g.playerId && <span className="ml-1.5 text-xs text-muted-foreground">guest</span>}
              </td>
              <td className={cn(td, "text-muted-foreground")}>{[...g.names].join(", ")}</td>
              <td className={td}>
                <PlayerSelect
                  label={`Club player for ${g.title}`}
                  club={club.data}
                  value={g.playerId}
                  onChange={(id) => void change(g.ids, id)}
                />
              </td>
            </tr>
          ))}
        </tbody>
      </DataTable>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Tournaments
// ---------------------------------------------------------------------------

function TournamentsTab() {
  const tournaments = useQuery(tournamentsQuery);
  const matches = useQuery(cricketMatchesQuery);
  if (tournaments.isPending || matches.isPending) return <Loading />;
  if (tournaments.error || matches.error)
    return <LoadError error={tournaments.error ?? matches.error} />;

  const counts = new Map<string, Record_>();
  for (const m of matches.data) {
    const c = counts.get(m.tournament) ?? { played: 0, won: 0, lost: 0 };
    c.played++;
    if (m.result === "won") c.won++;
    if (m.result === "lost") c.lost++;
    counts.set(m.tournament, c);
  }
  // Newest first; tournaments without a date last.
  const list = [...tournaments.data].sort(
    (a, b) =>
      (b.start_date ?? "").localeCompare(a.start_date ?? "") || a.name.localeCompare(b.name),
  );

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <p className="max-w-2xl text-sm text-muted-foreground">
          Each tournament's name, dates and link (for example its CricHeroes page). The name links
          to it on match scorecards and on players' Performance tab. Renaming one renames it on its
          matches too.
        </p>
        <AddTournamentDialog />
      </div>
      {list.length === 0 ? (
        <Empty>No tournaments yet. Add one, or import a match.</Empty>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {list.map((t) => (
            <TournamentCard
              key={t.name}
              tournament={t}
              record={counts.get(t.name) ?? { played: 0, won: 0, lost: 0 }}
            />
          ))}
        </ul>
      )}
    </div>
  );
}

function AddTournamentDialog() {
  const queryClient = useQueryClient();
  return (
    <FormDialog
      title="Add tournament"
      description="Add a tournament before its matches, with its dates and link."
      submitLabel="Add tournament"
      trigger={
        <Button>
          <Plus aria-hidden /> Add tournament
        </Button>
      }
      onSubmit={async (form) => {
        const v = tournamentValues(
          String(form.get("name") ?? ""),
          String(form.get("start_date") ?? ""),
          String(form.get("end_date") ?? ""),
          String(form.get("link") ?? ""),
        );
        if ("error" in v) return v.error ?? null;
        const { error } = await supabase.from("cricket_tournaments").insert(v.values);
        if (error)
          return error.code === "23505"
            ? "A tournament with this name already exists."
            : describeError(error);
        toast.success("Tournament added");
        void queryClient.invalidateQueries({ queryKey: ["cricket"] });
        return null;
      }}
    >
      <Field
        label="Tournament name"
        name="name"
        required
        maxLength={200}
        placeholder="e.g. Finn-Bangla Cricket Tournament 2027"
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Start date" name="start_date" type="date" />
        <Field label="End date (optional)" name="end_date" type="date" />
      </div>
      <Field
        label="Tournament link (optional)"
        name="link"
        type="url"
        placeholder="https://cricheroes.com/tournament/…"
      />
    </FormDialog>
  );
}

const dateRange = (start: string | null, end: string | null) =>
  !start
    ? "No dates"
    : end && end !== start
      ? `${formatDate(start)} – ${formatDate(end)}`
      : formatDate(start);

type Record_ = { played: number; won: number; lost: number };

/** A tournament's summary; its details are edited in a dialog. */
function TournamentCard({ tournament: t, record }: { tournament: Tournament; record: Record_ }) {
  const queryClient = useQueryClient();
  const link = safeLink(t.link);

  async function remove() {
    if (!window.confirm(`Delete the tournament “${t.name}”?`)) return;
    const { error } = await supabase.from("cricket_tournaments").delete().eq("name", t.name);
    if (error) return toast.error(describeError(error));
    toast.success("Tournament deleted");
    void queryClient.invalidateQueries({ queryKey: ["cricket"] });
  }

  return (
    <li className="flex flex-col rounded-xl border border-t-4 border-border border-t-gold bg-card shadow-card">
      <div className="flex-1 p-4">
        <p className="font-display text-lg leading-snug font-semibold text-navy">
          <TournamentLink name={t.name} />
        </p>
        <p className="mt-1 text-sm text-muted-foreground">{dateRange(t.start_date, t.end_date)}</p>
        <dl className="mt-3 grid grid-cols-3 gap-2 text-center">
          {(
            [
              ["Matches", record.played, "text-navy"],
              ["Won", record.won, "text-emerald-700"],
              ["Lost", record.lost, "text-ball"],
            ] as const
          ).map(([label, value, tone]) => (
            <div key={label} className="rounded-lg bg-secondary/60 px-2 py-1.5">
              <dt className="text-xs text-muted-foreground">{label}</dt>
              <dd className={cn("font-display text-xl font-bold tabular-nums", tone)}>{value}</dd>
            </div>
          ))}
        </dl>
        {link ? (
          <a
            href={link}
            target="_blank"
            rel="noreferrer"
            className="mt-3 block truncate text-sm text-muted-foreground underline-offset-4 hover:text-navy hover:underline"
          >
            {link.replace(/^https?:\/\/(www\.)?/i, "")}
          </a>
        ) : (
          <p className="mt-3 text-sm text-muted-foreground">No link yet</p>
        )}
      </div>
      <div className="flex items-center gap-1 border-t border-border bg-secondary/40 px-3 py-2">
        <EditTournamentDialog tournament={t} />
        {record.played === 0 && (
          <Button
            variant="ghost"
            size="sm"
            className="ml-auto text-ball hover:text-ball"
            onClick={remove}
            aria-label={`Delete ${t.name}`}
          >
            <Trash2 aria-hidden />
          </Button>
        )}
      </div>
    </li>
  );
}

function EditTournamentDialog({ tournament: t }: { tournament: Tournament }) {
  const queryClient = useQueryClient();
  return (
    <FormDialog
      title="Edit tournament"
      description="Renaming it renames it on its matches too."
      submitLabel="Save"
      trigger={
        <Button variant="ghost" size="sm" aria-label={`Edit ${t.name}`}>
          <Pencil aria-hidden /> Edit
        </Button>
      }
      onSubmit={async (form) => {
        const v = tournamentValues(
          String(form.get("name") ?? ""),
          String(form.get("start_date") ?? ""),
          String(form.get("end_date") ?? ""),
          String(form.get("link") ?? ""),
        );
        if ("error" in v) return v.error ?? null;
        const { error } = await supabase
          .from("cricket_tournaments")
          .update(v.values)
          .eq("name", t.name);
        if (error)
          return error.code === "23505"
            ? "A tournament with this name already exists."
            : describeError(error);
        toast.success("Tournament saved");
        void queryClient.invalidateQueries({ queryKey: ["cricket"] });
        return null;
      }}
    >
      <Field label="Tournament name" name="name" required maxLength={200} defaultValue={t.name} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Start date" name="start_date" type="date" defaultValue={t.start_date ?? ""} />
        <Field
          label="End date (optional)"
          name="end_date"
          type="date"
          defaultValue={t.end_date ?? ""}
        />
      </div>
      <Field
        label="Tournament link (optional)"
        name="link"
        type="url"
        placeholder="https://cricheroes.com/tournament/…"
        defaultValue={t.link ?? ""}
      />
    </FormDialog>
  );
}
