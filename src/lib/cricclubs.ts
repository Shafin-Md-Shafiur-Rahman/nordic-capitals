// CricClubs "scorecard" CSV (viewScorecardExcel.csv) → the same rows the
// CricHeroes leaderboard import uses, plus the match details it carries:
// tournament, date, teams, totals and result.

import type { ParsedFiles } from "@/lib/performance";

export type CricClubsMatch = {
  files: ParsedFiles;
  tournament: string;
  /** e.g. "Final", from the title line. */
  stage: string;
  date: string | null;
  teams: [string, string];
  totals: Record<string, { runs: number; wickets: number; balls: number }>;
  /** Winner's name and margin, e.g. { winner: "Domus…", margin: "4 Wickets" }. */
  result: { winner: string | null; margin: string; tied: boolean; noResult: boolean };
};

const clean = (s: string) => s.replace(/\s+/g, " ").trim();
const num = (s: string | undefined) => {
  const n = Number.parseFloat((s ?? "").trim());
  return Number.isFinite(n) ? n : 0;
};

/** "1.5" overs → 11 balls. */
function balls(overs: string) {
  const [w, p] = overs.trim().split(".");
  return (Number.parseInt(w, 10) || 0) * 6 + Math.min(Number.parseInt(p ?? "0", 10) || 0, 5);
}

/**
 * A stable ID from a name, so CricClubs players are remembered by name across matches.
 * Kept above 9e9, clear of CricHeroes player IDs.
 */
export function nameId(name: string) {
  let h = 0x811c9dc5;
  for (const c of name.toLowerCase().replace(/[^a-z]/g, "")) {
    h ^= c.charCodeAt(0);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return 9_000_000_000 + h;
}

/** Whether the text looks like a CricClubs scorecard export. */
export function isCricClubs(text: string) {
  return /BatsMan\s*,\s*How Out/i.test(text) && /\bBatting\s*$/im.test(text);
}

/**
 * Finds the full name a short fielder name means: "Md Mahmudur R" → "Md Mahmudur Rahman",
 * "Zihad H" → "Zihad Hossain".
 */
function fullName(short: string, names: string[]) {
  const s = clean(short).toLowerCase();
  const exact = names.find((n) => n.toLowerCase() === s);
  if (exact) return exact;
  const sw = s.split(" ");
  const found = names.filter((n) => {
    const nw = n.toLowerCase().split(" ");
    if (nw.length !== sw.length) return false;
    return sw.every((w, i) => (i === sw.length - 1 ? nw[i].startsWith(w) : nw[i] === w));
  });
  return found.length === 1 ? found[0] : clean(short);
}

export function parseCricClubs(text: string): CricClubsMatch | null {
  if (!isCricClubs(text)) return null;
  const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/);
  const cells = (line: string) => line.split(",").map(clean);

  const title = clean(lines[0] ?? "");
  const versus = clean(lines[1] ?? "").split(/\s+vs\.?\s+/i);
  if (versus.length !== 2) return null;
  const teams: [string, string] = [versus[0], versus[1]];

  type Bat = {
    name: string;
    how: string;
    fielder: string;
    bowler: string;
    runs: number;
    balls: number;
    fours: number;
    sixes: number;
  };
  type Bowl = {
    name: string;
    balls: number;
    maidens: number;
    runs: number;
    wickets: number;
    dots: string;
  };
  const batting: Record<string, Bat[]> = {};
  const bowling: Record<string, Bowl[]> = {};
  const totals: CricClubsMatch["totals"] = {};

  let section: { team: string; kind: "bat" | "bowl" | "other" } | null = null;
  for (const raw of lines.slice(2)) {
    const line = clean(raw.replace(/^[,\s]+/, ""));
    if (!line) continue;
    const head = /^(.*?)\s+(Batting|Bowling|Fall of Wickets)$/i.exec(
      line.replace(/,+$/, "").trim(),
    );
    if (head) {
      const kind = /batting/i.test(head[2]) ? "bat" : /bowling/i.test(head[2]) ? "bowl" : "other";
      section = { team: clean(head[1]), kind };
      continue;
    }
    if (!section || section.kind === "other") continue;
    const c = cells(line);
    if (/^(BatsMan|Bowler)$/i.test(c[0]) || /^Total$/i.test(c[0])) continue;

    if (/^Byes\s*:/i.test(line)) {
      // "Byes: 0 , Leg Byes: 0, Wickets : 9  Wides : 9, … Penalty : 0,122,10"
      const wickets = /Wickets\s*:\s*(\d+)/i.exec(line);
      const tail = c.slice(-2);
      totals[section.team] = {
        runs: num(tail[0]),
        wickets: wickets ? Number(wickets[1]) : 0,
        balls: balls(tail[1] ?? "0"),
      };
      continue;
    }

    if (section.kind === "bat" && c.length >= 8) {
      (batting[section.team] ??= []).push({
        name: c[0],
        how: c[1].toLowerCase(),
        fielder: c[2],
        bowler: c[3],
        runs: num(c[4]),
        balls: num(c[5]),
        fours: num(c[6]),
        sixes: num(c[7]),
      });
    } else if (section.kind === "bowl" && c.length >= 5) {
      (bowling[section.team] ??= []).push({
        name: c[0],
        balls: balls(c[1]),
        maidens: num(c[2]),
        runs: num(c[3]),
        wickets: num(c[4]),
        // Bowler, Overs, Maidens, Runs, Wickets, Wides, No Balls, Hattricks, Dot Balls
        dots: c.length >= 9 ? String(num(c[8])) : "",
      });
    }
  }

  // Rows in the CricHeroes leaderboard shape, for both teams.
  const files: ParsedFiles = { batting: [], bowling: [], fielding: [] };
  for (const team of teams) {
    const other = team === teams[0] ? teams[1] : teams[0];
    const ourNames = [
      ...new Set([
        ...(batting[team] ?? []).map((b) => b.name),
        ...(bowling[team] ?? []).map((b) => b.name),
      ]),
    ];
    const row = (name: string) => ({
      player_id: String(nameId(name)),
      name,
      team_id: team,
      team_name: team,
    });

    for (const b of batting[team] ?? []) {
      const batted = b.balls > 0 || b.runs > 0 || b.how !== "";
      files.batting!.push({
        ...row(b.name),
        innings: batted ? "1" : "0",
        total_runs: String(b.runs),
        ball_faced: String(b.balls),
        "4s": String(b.fours),
        "6s": String(b.sixes),
        not_out: batted && b.how === "" ? "1" : "0",
      });
    }
    for (const b of bowling[team] ?? []) {
      files.bowling!.push({
        ...row(b.name),
        innings: "1",
        balls: String(b.balls),
        overs: `${Math.floor(b.balls / 6)}.${b.balls % 6}`,
        maidens: String(b.maidens),
        runs: String(b.runs),
        total_wickets: String(b.wickets),
        dot_balls: b.dots,
      });
    }

    // Our fielding comes from how the other team's batsmen were out.
    const field = new Map<string, Record<string, number>>();
    const add = (short: string, key: string) => {
      if (!short) return;
      const name = fullName(short, ourNames);
      const f = field.get(name) ?? { catches: 0, caught_behind: 0, run_outs: 0, stumpings: 0 };
      f[key]++;
      field.set(name, f);
    };
    for (const b of batting[other] ?? []) {
      if (/^(ct|c)$/.test(b.how) || /^c\s*&\s*b$|^ct&b$/.test(b.how))
        add(b.fielder || b.bowler, "catches");
      else if (/^ctw$|^cw$/.test(b.how)) add(b.fielder, "caught_behind");
      else if (/^st/.test(b.how)) add(b.fielder, "stumpings");
      else if (/^(ro|run ?out)/.test(b.how)) add(b.fielder, "run_outs");
    }
    for (const [name, f] of field)
      files.fielding!.push({
        ...row(name),
        // "(wk)" marks the keeper; the shared CSV reader strips it from the name.
        name: f.caught_behind || f.stumpings ? `${name} (wk)` : name,
        catches: String(f.catches),
        caught_behind: String(f.caught_behind),
        run_outs: String(f.run_outs),
        stumpings: String(f.stumpings),
      });
  }

  // "Tampere Champions Cup 2026:  FinalDomus Tampere Sporting Club won by 4 Wickets (14-06-2026)"
  const date = /\((\d{1,2})-(\d{1,2})-(\d{4})\)\s*$/.exec(title);
  const [tournamentPart, ...restParts] = title.split(":");
  const rest = clean(restParts.join(":").replace(/\(\d{1,2}-\d{1,2}-\d{4}\)\s*$/, ""));
  const won = /^(.*?)won by\s+(.+)$/i.exec(rest);
  let winner: string | null = null;
  let stage = "";
  let margin = "";
  if (won) {
    margin = clean(won[2]);
    const before = won[1].trim();
    winner = teams.find((t) => before.toLowerCase().endsWith(t.toLowerCase())) ?? null;
    stage = winner ? clean(before.slice(0, before.length - winner.length)) : clean(before);
  }

  return {
    files,
    tournament: clean(tournamentPart),
    stage,
    date: date ? `${date[3]}-${date[2].padStart(2, "0")}-${date[1].padStart(2, "0")}` : null,
    teams,
    totals,
    result: {
      winner,
      margin,
      tied: /\btied?\b/i.test(rest) && !won,
      noResult: /no result|abandon/i.test(rest),
    },
  };
}
