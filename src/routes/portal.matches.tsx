import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { CalendarDays, Clock, MapPin, Navigation, Trophy } from "lucide-react";
import { useState } from "react";

import { allEventsQuery, type ClubEvent } from "@/lib/site-content";

export const Route = createFileRoute("/portal/matches")({
  component: MatchesPage,
});

/** Now in Helsinki as "YYYY-MM-DD HH:MM", comparable with a match's start. */
function helsinkiNow() {
  return new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Europe/Helsinki",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  })
    .format(new Date())
    .replace(",", "");
}

/** A match counts as past once its start time has passed (end of day if no time). */
function startsAt(event: ClubEvent) {
  return `${event.starts_on} ${event.start_time ? event.start_time.slice(0, 5) : "23:59"}`;
}

const day = new Intl.DateTimeFormat("en-GB", { day: "numeric", timeZone: "UTC" });
const month = new Intl.DateTimeFormat("en-GB", { month: "short", timeZone: "UTC" });
const full = new Intl.DateTimeFormat("en-GB", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

function daysUntil(date: string, today: string) {
  const ms = Date.parse(`${date}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`);
  return Math.round(ms / 86_400_000);
}

export function MatchesPage() {
  const { data, isPending, error } = useQuery(allEventsQuery);
  const [tab, setTab] = useState<"upcoming" | "past">("upcoming");

  if (isPending) return <p className="text-muted-foreground">Loading matches…</p>;
  if (error) return <p role="alert">Couldn't load matches: {error.message}</p>;

  const now = helsinkiNow();
  const today = now.slice(0, 10);
  const upcoming = data.filter((e) => startsAt(e) >= now);
  const past = data.filter((e) => startsAt(e) < now).reverse();
  const shown = tab === "upcoming" ? upcoming : past;
  const next = upcoming[0];

  return (
    <section aria-labelledby="matches-title">
      <h2 id="matches-title" className="text-3xl text-navy">
        Matches
      </h2>
      <p className="mt-1 text-muted-foreground">
        Where and when the club plays. A match moves to Past once it has started.
      </p>

      {next && (
        <div className="mt-5 overflow-hidden rounded-xl bg-[#04102e] p-6 text-white shadow-card">
          <p className="text-sm font-semibold tracking-wide text-gold uppercase">Up next</p>
          <p className="mt-1 font-display text-3xl font-semibold">{next.name}</p>
          <p className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-white/80">
            <span className="inline-flex items-center gap-1.5">
              <CalendarDays className="size-4 text-gold" aria-hidden />
              {full.format(new Date(`${next.starts_on}T00:00:00Z`))}
            </span>
            {next.start_time && (
              <span className="inline-flex items-center gap-1.5">
                <Clock className="size-4 text-gold" aria-hidden /> {next.start_time.slice(0, 5)}
              </span>
            )}
            {next.location && (
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="size-4 text-gold" aria-hidden /> {next.location}
              </span>
            )}
          </p>
          <p className="mt-3 inline-block rounded-full bg-white/10 px-3 py-1 text-sm font-semibold ring-1 ring-white/20">
            {(() => {
              const d = daysUntil(next.starts_on, today);
              return d <= 0 ? "Today" : d === 1 ? "Tomorrow" : `In ${d} days`;
            })()}
          </p>
        </div>
      )}

      <div
        role="tablist"
        aria-label="Matches"
        className="mt-6 inline-flex gap-1 rounded-xl bg-muted p-1 ring-1 ring-border"
      >
        {(
          [
            ["upcoming", `Upcoming (${upcoming.length})`],
            ["past", `Past (${past.length})`],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={tab === key}
            onClick={() => setTab(key)}
            className={`rounded-lg px-4 py-2 text-sm font-semibold transition-colors ${tab === key ? "bg-card text-navy shadow-card" : "text-muted-foreground hover:text-navy"}`}
          >
            {label}
          </button>
        ))}
      </div>

      {shown.length === 0 ? (
        <p className="mt-6 rounded-xl border border-border bg-card p-6 text-muted-foreground">
          {tab === "upcoming"
            ? "No upcoming matches yet. They appear here as soon as the club adds them."
            : "No past matches yet."}
        </p>
      ) : (
        <ul className="mt-4 space-y-3">
          {shown.map((e) => (
            <li
              key={e.id}
              className={`flex gap-4 rounded-xl border border-border bg-card p-4 shadow-card ${tab === "past" ? "opacity-80" : ""}`}
            >
              <div
                className={`flex w-16 shrink-0 flex-col items-center justify-center rounded-lg py-2 ${tab === "upcoming" ? "bg-navy text-white" : "bg-muted text-navy"}`}
              >
                <span className="font-display text-2xl leading-none font-bold">
                  {day.format(new Date(`${e.starts_on}T00:00:00Z`))}
                </span>
                <span className="text-xs font-semibold uppercase">
                  {month.format(new Date(`${e.starts_on}T00:00:00Z`))}
                </span>
              </div>
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-2 font-semibold text-navy">
                  {e.name}
                  {e.kind === "tournament" && (
                    <span className="inline-flex items-center gap-1 rounded bg-gold/20 px-2 py-0.5 text-xs font-semibold text-navy">
                      <Trophy className="size-3" aria-hidden /> Tournament
                    </span>
                  )}
                </p>
                <p className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
                  <span>
                    {full.format(new Date(`${e.starts_on}T00:00:00Z`))}
                    {e.ends_on && e.ends_on !== e.starts_on
                      ? ` – ${full.format(new Date(`${e.ends_on}T00:00:00Z`))}`
                      : ""}
                  </span>
                  {e.start_time && (
                    <span className="inline-flex items-center gap-1">
                      <Clock className="size-3.5" aria-hidden /> {e.start_time.slice(0, 5)}
                    </span>
                  )}
                  {e.location && (
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="size-3.5" aria-hidden /> {e.location}
                    </span>
                  )}
                </p>
                {e.notes && <p className="mt-2 text-sm whitespace-pre-line">{e.notes}</p>}
              </div>
              {e.map_url && (
                <a
                  href={e.map_url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex shrink-0 items-center gap-1 self-start rounded-md border border-border px-3 py-1.5 text-sm font-semibold text-navy hover:bg-secondary"
                >
                  <Navigation className="size-3.5" aria-hidden /> Map
                </a>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
