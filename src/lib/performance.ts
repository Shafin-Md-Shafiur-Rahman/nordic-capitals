// Performance: CricHeroes leaderboard CSVs → Nordic Capitals match stats.
// Only our team's players are kept; the opponent is just a name and a score.

import { queryOptions } from "@tanstack/react-query";

import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";

export type CricketMatch = Tables<"cricket_matches">;
export type PlayerStat = Tables<"cricket_player_stats">;
export type MatchResult = CricketMatch["result"];

export const OUR_TEAM = "Nordic Capitals";

export const resultLabels: Record<string, string> = {
  won: "Won",
  lost: "Lost",
  tied: "Tied",
  no_result: "No result",
  unknown: "Result not set",
};

// ---------------------------------------------------------------------------
// CSV
// ---------------------------------------------------------------------------

/** Parses CSV text (quoted fields allowed) into objects keyed by the header row. */
export function parseCsv(text: string): Record<string, string>[] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  const src = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quoted) {
      if (c === '"' && src[i + 1] === '"') {
        field += '"';
        i++;
      } else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") {
      row.push(field);
      field = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && src[i + 1] === "\n") i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else field += c;
  }
  if (field || row.length) {
    row.push(field);
    rows.push(row);
  }
  const [header, ...body] = rows.filter((r) => r.some((v) => v.trim() !== ""));
  if (!header) return [];
  const keys = header.map((h) => h.trim().toLowerCase());
  return body.map((r) => Object.fromEntries(keys.map((k, i) => [k, (r[i] ?? "").trim()])));
}

export type CsvKind = "batting" | "bowling" | "fielding";

/** Works out which leaderboard a file is from its columns. */
export function csvKind(rows: Record<string, string>[]): CsvKind | null {
  const cols = rows[0] ? Object.keys(rows[0]) : [];
  if (cols.includes("total_wickets") || cols.includes("economy")) return "bowling";
  if (cols.includes("total_runs") || cols.includes("ball_faced")) return "batting";
  if (cols.includes("catches") || cols.includes("total_dismissal")) return "fielding";
  return null;
}

const int = (v: string | undefined) => {
  const n = Number.parseInt(v ?? "", 10);
  return Number.isFinite(n) && n > 0 ? n : 0;
};

/** A count that may be missing: "" or absent → null. */
const optInt = (v: string | undefined) => {
  if (v == null || v.trim() === "") return null;
  const n = Number.parseInt(v, 10);
  return Number.isFinite(n) && n >= 0 ? n : null;
};

/** "2.3" overs → 15 balls. */
export function oversToBalls(overs: string | number | undefined) {
  const [whole, part] = String(overs ?? "0").split(".");
  return int(whole) * 6 + Math.min(int(part), 5);
}

/** 15 balls → "2.3". */
export function ballsToOvers(balls: number | null | undefined) {
  const b = balls ?? 0;
  return `${Math.floor(b / 6)}.${b % 6}`;
}

/** "Md Santo Hossain (c) (77)" → name "Md Santo Hossain", captain. */
export function cleanName(raw: string) {
  const isCaptain = /\(\s*c\s*\)/i.test(raw);
  const isKeeper = /\(\s*wk\s*\)/i.test(raw);
  const name = raw
    .replace(/\((?:\s*c\s*|\s*wk\s*|\s*\d+\s*)\)/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
  return { name, isCaptain, isKeeper };
}

export type ImportedPlayer = {
  source_player_id: number;
  name: string;
  is_captain: boolean;
  is_keeper: boolean;
  batted: boolean;
  runs: number;
  balls_faced: number;
  fours: number;
  sixes: number;
  not_out: boolean;
  bowled: boolean;
  balls_bowled: number;
  maidens: number;
  runs_conceded: number;
  wickets: number;
  catches: number;
  caught_behind: number;
  run_outs: number;
  stumpings: number;
  /** Null when the file doesn't give dot balls. */
  dots_faced: number | null;
  dots_bowled: number | null;
};

export type Team = { id: string; name: string };

export type ParsedFiles = Partial<Record<CsvKind, Record<string, string>[]>>;

/** Every team named in the files. */
export function teamsIn(files: ParsedFiles): Team[] {
  const seen = new Map<string, string>();
  for (const rows of Object.values(files))
    for (const r of rows ?? [])
      if (r.team_id && !seen.has(r.team_id)) seen.set(r.team_id, r.team_name);
  return [...seen].map(([id, name]) => ({ id, name }));
}

function blankPlayer(id: number, raw: string): ImportedPlayer {
  const { name, isCaptain, isKeeper } = cleanName(raw);
  return {
    source_player_id: id,
    name,
    is_captain: isCaptain,
    is_keeper: isKeeper,
    batted: false,
    runs: 0,
    balls_faced: 0,
    fours: 0,
    sixes: 0,
    not_out: false,
    bowled: false,
    balls_bowled: 0,
    maidens: 0,
    runs_conceded: 0,
    wickets: 0,
    catches: 0,
    caught_behind: 0,
    run_outs: 0,
    stumpings: 0,
    dots_faced: null,
    dots_bowled: null,
  };
}

/** One team's players, with batting, bowling and fielding merged. */
export function playersOf(files: ParsedFiles, teamId: string): ImportedPlayer[] {
  const players = new Map<number, ImportedPlayer>();
  const get = (r: Record<string, string>) => {
    const id = int(r.player_id);
    let p = players.get(id);
    if (!p) {
      p = blankPlayer(id, r.name ?? "");
      players.set(id, p);
    } else {
      const c = cleanName(r.name ?? "");
      p.is_captain ||= c.isCaptain;
      p.is_keeper ||= c.isKeeper;
    }
    return p;
  };
  for (const r of files.batting ?? []) {
    if (r.team_id !== teamId) continue;
    const p = get(r);
    p.batted = int(r.innings) > 0;
    p.runs = int(r.total_runs);
    p.balls_faced = int(r.ball_faced);
    p.fours = int(r["4s"]);
    p.sixes = int(r["6s"]);
    p.not_out = int(r.not_out) > 0;
    p.dots_faced = optInt(r.dot_balls ?? r.dots ?? r["0s"]);
  }
  for (const r of files.bowling ?? []) {
    if (r.team_id !== teamId) continue;
    const p = get(r);
    p.balls_bowled = int(r.balls) || oversToBalls(r.overs);
    p.bowled = int(r.innings) > 0 || p.balls_bowled > 0;
    p.maidens = int(r.maidens);
    p.runs_conceded = int(r.runs);
    p.wickets = int(r.total_wickets);
    p.dots_bowled = optInt(r.dot_balls ?? r.dots ?? r["0s"]);
  }
  for (const r of files.fielding ?? []) {
    if (r.team_id !== teamId) continue;
    const p = get(r);
    p.catches = int(r.catches) + int(r.caught_and_bowl);
    p.caught_behind = int(r.caught_behind);
    p.run_outs = int(r.run_outs) + int(r.assist_run_outs);
    p.stumpings = int(r.stumpings);
  }
  return [...players.values()];
}

/** Score of the team that batted: runs from the other side's bowlers, wickets from batting. */
export function scoreOf(files: ParsedFiles, battingTeamId: string) {
  const bowlers = (files.bowling ?? []).filter((r) => r.team_id && r.team_id !== battingTeamId);
  const batters = (files.batting ?? []).filter((r) => r.team_id === battingTeamId);
  const batRuns = batters.reduce((s, r) => s + int(r.total_runs), 0);
  const conceded = bowlers.reduce((s, r) => s + int(r.runs), 0);
  const wickets = batters.filter((r) => int(r.innings) > 0 && int(r.not_out) === 0).length;
  const balls = bowlers.reduce((s, r) => s + (int(r.balls) || oversToBalls(r.overs)), 0);
  return { runs: Math.max(batRuns, conceded), wickets, balls };
}

/** Best guess at the result; the admin can change it before saving. */
export function guessResult(
  us: { runs: number; wickets: number; balls: number },
  them: { runs: number; wickets: number; balls: number },
): { result: MatchResult; text: string } {
  if (us.runs === them.runs) return { result: "tied", text: "Match tied" };
  const weWon = us.runs > them.runs;
  const [winner, loser] = weWon ? [us, them] : [them, us];
  // The side that won with fewer balls faced was chasing: it won by wickets.
  const byWickets = winner.balls < loser.balls;
  const margin = byWickets
    ? `${10 - winner.wickets} wicket${10 - winner.wickets === 1 ? "" : "s"}`
    : `${winner.runs - loser.runs} run${winner.runs - loser.runs === 1 ? "" : "s"}`;
  return { result: weWon ? "won" : "lost", text: `${weWon ? "Won" : "Lost"} by ${margin}` };
}

// ---------------------------------------------------------------------------
// Name matching
// ---------------------------------------------------------------------------

export type ClubPlayer = { id: string; name: string };
export type MatchStatus = "linked" | "matched" | "similar" | "guest" | "not_found";

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
/** A name for comparing: lower case, no accents, punctuation or extra spaces. */
export const nameKey = (s: string) => norm(s);
const core = (s: string) => norm(s).replace(/^(md|mohammad|mohammed|muhammad|mohd) /, "");

function distance(a: string, b: string) {
  const d = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = d[0];
    d[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = d[j];
      d[j] = Math.min(d[j] + 1, d[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = tmp;
    }
  }
  return d[b.length];
}

/** Finds the club player a CricHeroes name belongs to. */
export function matchName(
  name: string,
  club: ClubPlayer[],
): { playerId: string | null; status: MatchStatus } {
  const n = norm(name);
  const exact = club.find((p) => norm(p.name) === n);
  if (exact) return { playerId: exact.id, status: "matched" };
  const c = core(name);
  const words = new Set(c.split(" "));
  let best: { p: ClubPlayer; score: number } | null = null;
  for (const p of club) {
    const pc = core(p.name);
    let score = distance(c, pc);
    // "Faysal Ahmmed Shakil" vs "Faysal Shakil": every word of one is in the other.
    const pw = pc.split(" ");
    if (pw.length >= 2 && pw.every((w) => words.has(w))) score = Math.min(score, 1);
    if (!best || score < best.score) best = { p, score };
  }
  if (best && best.score <= 3) return { playerId: best.p.id, status: "similar" };
  return { playerId: null, status: "not_found" };
}

// ---------------------------------------------------------------------------
// Data
// ---------------------------------------------------------------------------

export const cricketMatchesQuery = queryOptions({
  queryKey: ["cricket", "matches"],
  queryFn: async () => {
    const { data, error } = await supabase
      .from("cricket_matches")
      .select("*")
      .order("match_date", { ascending: false, nullsFirst: false })
      .order("created_at", { ascending: false });
    if (error) throw error;
    return data;
  },
});

export const cricketStatsQuery = queryOptions({
  queryKey: ["cricket", "stats"],
  queryFn: async () => {
    const { data, error } = await supabase.from("cricket_player_stats").select("*");
    if (error) throw error;
    return data;
  },
});

export type Tournament = Tables<"cricket_tournaments">;

export const tournamentsQuery = queryOptions({
  queryKey: ["cricket", "tournaments"],
  queryFn: async () => {
    const { data, error } = await supabase.from("cricket_tournaments").select("*").order("name");
    if (error) throw error;
    return data;
  },
});

/** A web address that's safe to link to, or null. */
export function safeLink(url: string | null | undefined) {
  const u = (url ?? "").trim();
  return /^https?:\/\//i.test(u) ? u : null;
}

export const clubPlayersQuery = queryOptions({
  queryKey: ["cricket", "club-players"],
  queryFn: async (): Promise<ClubPlayer[]> => {
    const { data, error } = await supabase
      .from("players")
      .select("id, first_name, last_name")
      .order("first_name");
    if (error) throw error;
    return data.map((p) => ({ id: p.id, name: `${p.first_name} ${p.last_name}`.trim() }));
  },
});

export const nameLinksQuery = queryOptions({
  queryKey: ["cricket", "name-links"],
  queryFn: async () => {
    const { data, error } = await supabase.from("cricket_name_links").select("*");
    if (error) throw error;
    return data;
  },
});

// ---------------------------------------------------------------------------
// Totals
// ---------------------------------------------------------------------------

export type Totals = {
  key: string;
  playerId: string | null;
  name: string;
  matches: number;
  innings: number;
  runs: number;
  ballsFaced: number;
  notOuts: number;
  highest: number;
  highestNotOut: boolean;
  fours: number;
  sixes: number;
  fifties: number;
  hundreds: number;
  ballsBowled: number;
  runsConceded: number;
  wickets: number;
  maidens: number;
  best: { w: number; r: number } | null;
  catches: number;
  runOuts: number;
  stumpings: number;
  dismissals: number;
  /** Dot balls, and the balls they come from (only matches where dots are known). */
  dotsFaced: number;
  dotsFacedOf: number;
  dotsBowled: number;
  dotsBowledOf: number;
};

/**
 * Dot balls a batsman faced. From the file when it gives them; otherwise worked
 * out: balls not hit for 4 or 6, minus the runs scored off them, counting each
 * of those runs as a single. Twos and threes make the real number a little higher.
 */
export function dotsFaced(
  s: Pick<PlayerStat, "dots_faced" | "balls_faced" | "runs" | "fours" | "sixes">,
) {
  if (s.dots_faced != null) return s.dots_faced;
  const otherBalls = s.balls_faced - s.fours - s.sixes;
  const otherRuns = Math.max(0, s.runs - 4 * s.fours - 6 * s.sixes);
  return Math.max(0, otherBalls - otherRuns);
}

/** Adds up stats per player (guests by name). */
export function totalsByPlayer(stats: PlayerStat[], names: Map<string, string>): Totals[] {
  const out = new Map<string, Totals>();
  for (const s of stats) {
    // Guests are counted once per name: CricHeroes gives them a new ID in each match.
    const key = s.player_id ?? `guest:${nameKey(s.name)}`;
    let t = out.get(key);
    if (!t) {
      t = {
        key,
        playerId: s.player_id,
        name: (s.player_id && names.get(s.player_id)) || s.name,
        matches: 0,
        innings: 0,
        runs: 0,
        ballsFaced: 0,
        notOuts: 0,
        highest: 0,
        highestNotOut: false,
        fours: 0,
        sixes: 0,
        fifties: 0,
        hundreds: 0,
        ballsBowled: 0,
        runsConceded: 0,
        wickets: 0,
        maidens: 0,
        best: null,
        catches: 0,
        runOuts: 0,
        stumpings: 0,
        dismissals: 0,
        dotsFaced: 0,
        dotsFacedOf: 0,
        dotsBowled: 0,
        dotsBowledOf: 0,
      };
      out.set(key, t);
    }
    t.matches++;
    if (s.batted) {
      t.innings++;
      t.runs += s.runs;
      t.ballsFaced += s.balls_faced;
      if (s.not_out) t.notOuts++;
      if (s.runs > t.highest || (s.runs === t.highest && s.not_out)) {
        t.highest = s.runs;
        t.highestNotOut = s.not_out;
      }
      t.dotsFaced += dotsFaced(s);
      t.dotsFacedOf += s.balls_faced;
      if (s.runs >= 100) t.hundreds++;
      else if (s.runs >= 50) t.fifties++;
    }
    t.fours += s.fours;
    t.sixes += s.sixes;
    if (s.bowled) {
      t.ballsBowled += s.balls_bowled;
      t.runsConceded += s.runs_conceded;
      t.wickets += s.wickets;
      t.maidens += s.maidens;
      if (s.dots_bowled != null) {
        t.dotsBowled += s.dots_bowled;
        t.dotsBowledOf += s.balls_bowled;
      }
      if (!t.best || s.wickets > t.best.w || (s.wickets === t.best.w && s.runs_conceded < t.best.r))
        t.best = { w: s.wickets, r: s.runs_conceded };
    }
    t.catches += s.catches + s.caught_behind;
    t.runOuts += s.run_outs;
    t.stumpings += s.stumpings;
    t.dismissals += s.catches + s.caught_behind + s.run_outs + s.stumpings;
  }
  return [...out.values()];
}

export const fmt = {
  avg: (runs: number, outs: number) => (outs > 0 ? (runs / outs).toFixed(2) : runs ? "–" : "–"),
  sr: (runs: number, balls: number) => (balls > 0 ? ((runs * 100) / balls).toFixed(2) : "–"),
  /** "12 (35.3%)"; "–" when no dot balls are known. */
  dots: (dots: number, balls: number) =>
    balls > 0 ? `${dots} (${((dots * 100) / balls).toFixed(1)}%)` : "–",
  dotPct: (dots: number, balls: number) =>
    balls > 0 ? `${((dots * 100) / balls).toFixed(1)}%` : "–",
  econ: (runs: number, balls: number) => (balls > 0 ? ((runs * 6) / balls).toFixed(2) : "–"),
  score: (runs: number | null, wickets: number | null) =>
    runs == null ? "–" : wickets == null || wickets >= 10 ? `${runs}` : `${runs}/${wickets}`,
};

const dateFmt = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});
export const formatDate = (d: string | null) =>
  d ? dateFmt.format(new Date(`${d}T00:00:00Z`)) : "Date not set";

export function resultTone(result: string) {
  if (result === "won") return "bg-emerald-50 text-emerald-700 ring-emerald-200";
  if (result === "lost") return "bg-red-50 text-red-700 ring-red-200";
  return "bg-muted text-muted-foreground ring-border";
}

/** Checks a tournament's fields; returns the row to save or a problem. */
export function tournamentValues(name: string, start: string, end: string, link: string) {
  if (!name.trim()) return { error: "Add the tournament name." } as const;
  if (link.trim() && !safeLink(link))
    return { error: "The link should start with https://" } as const;
  if (start && end && end < start)
    return { error: "The end date is before the start date." } as const;
  return {
    values: {
      name: name.trim(),
      start_date: start || null,
      end_date: end || null,
      link: link.trim() || null,
    },
  } as const;
}
