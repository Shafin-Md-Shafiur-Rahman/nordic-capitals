import { queryOptions, useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Cake, PartyPopper } from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import { unwrap } from "@/lib/admin";
import { squadPhotoUrl } from "@/lib/players";
import { cn } from "@/lib/utils";

export type UpcomingBirthday = {
  player_id: string;
  first_name: string;
  last_name: string;
  photo_path: string | null;
  date_of_birth: string;
  next_birthday: string;
  turning: number;
  days_until: number;
};

export const upcomingBirthdaysQuery = (limit: number) =>
  queryOptions({
    queryKey: ["upcoming-birthdays", limit],
    queryFn: async () =>
      unwrap(await supabase.rpc("upcoming_birthdays", { p_limit: limit })) as UpcomingBirthday[],
  });

/** "15 December" */
export function birthdayDate(date: string) {
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  }).format(new Date(`${date}T00:00:00Z`));
}

export function whenText(days: number) {
  if (days === 0) return "Today";
  if (days === 1) return "Tomorrow";
  return `In ${days} days`;
}

export function BirthdayAvatar({
  birthday,
  className,
}: {
  birthday: Pick<UpcomingBirthday, "first_name" | "last_name" | "photo_path">;
  className?: string;
}) {
  const url = squadPhotoUrl(birthday.photo_path);
  return url ? (
    <img
      src={url}
      alt=""
      className={cn("size-11 shrink-0 rounded-full object-cover ring-2 ring-white", className)}
    />
  ) : (
    <span
      aria-hidden
      className={cn(
        "grid size-11 shrink-0 place-items-center rounded-full bg-gold/20 font-bold text-navy ring-2 ring-white",
        className,
      )}
    >
      {birthday.first_name.charAt(0)}
      {birthday.last_name.charAt(0)}
    </span>
  );
}

/** The next three birthdays, for the dashboard. */
export function BirthdayCard({ linkToPage }: { linkToPage: boolean }) {
  const { data, isPending, error } = useQuery(upcomingBirthdaysQuery(3));

  return (
    <section
      aria-labelledby="birthday-card-title"
      className="relative overflow-hidden rounded-xl bg-gradient-to-br from-navy via-[#0b2364] to-[#122e7a] p-5 text-white shadow-md"
    >
      <Cake
        aria-hidden
        className="pointer-events-none absolute -top-3 -right-3 size-28 rotate-12 text-white/5"
      />
      <div className="relative flex items-center justify-between gap-3">
        <h2
          id="birthday-card-title"
          className="flex items-center gap-2 font-display text-lg font-bold"
        >
          <Cake className="size-5 text-gold" aria-hidden /> Upcoming birthdays
        </h2>
        {linkToPage && (
          <Link
            to="/admin/birthdays"
            className="text-sm text-white/70 underline-offset-4 hover:text-white hover:underline"
          >
            All birthdays
          </Link>
        )}
      </div>

      {isPending ? (
        <p className="relative mt-4 text-sm text-white/60">Loading…</p>
      ) : error ? (
        <p className="relative mt-4 text-sm text-white/70">Birthdays couldn't be loaded.</p>
      ) : data.length === 0 ? (
        <p className="relative mt-4 text-sm text-white/70">
          No birthdays yet. They come from the players' personal identity codes.
        </p>
      ) : (
        <ul className="relative mt-4 grid gap-3 md:grid-cols-3">
          {data.map((b) => (
            <li
              key={b.player_id}
              className={cn(
                "flex items-center gap-3 rounded-lg px-3 py-3",
                b.days_until === 0 ? "bg-gold text-navy" : "bg-white/10",
              )}
            >
              <BirthdayAvatar birthday={b} />
              <div className="min-w-0">
                <p className="truncate font-semibold">
                  {b.first_name} {b.last_name}
                </p>
                <p className={cn("text-sm", b.days_until === 0 ? "text-navy/80" : "text-white/70")}>
                  {birthdayDate(b.next_birthday)} · turns {b.turning}
                </p>
                <p
                  className={cn(
                    "mt-0.5 flex items-center gap-1 text-xs font-semibold tracking-wide uppercase",
                    b.days_until === 0 ? "text-navy" : "text-gold",
                  )}
                >
                  {b.days_until === 0 && <PartyPopper className="size-3.5" aria-hidden />}
                  {whenText(b.days_until)}
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
