// Website content stored in the database: management, media partners,
// matches / tournaments and the squad. Everyone can read these tables.
// The public pages load them in their route loaders so the server-rendered
// HTML already has the content; on error they fall back to an empty list.

import { queryOptions } from "@tanstack/react-query";

import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { checkImage, IMAGE_TYPES } from "@/lib/players";

export const SITE_MEDIA_BUCKET = "site-media";

export function siteMediaUrl(path: string | null | undefined) {
  if (!path) return null;
  return supabase.storage.from(SITE_MEDIA_BUCKET).getPublicUrl(path).data.publicUrl;
}

/** Uploads a management photo or partner logo and returns its path. */
export async function uploadSiteMedia(folder: "management" | "partners", file: File) {
  const problem = checkImage(file);
  if (problem) throw new Error(problem);
  const path = `${folder}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${IMAGE_TYPES[file.type]}`;
  const { error } = await supabase.storage
    .from(SITE_MEDIA_BUCKET)
    .upload(path, file, { contentType: file.type, cacheControl: "31536000" });
  if (error) throw new Error(error.message);
  return path;
}

export async function removeSiteMedia(path: string | null | undefined) {
  if (path) await supabase.storage.from(SITE_MEDIA_BUCKET).remove([path]);
}

async function list<T>(
  label: string,
  run: () => PromiseLike<{ data: T[] | null; error: unknown }>,
) {
  const { data, error } = await run();
  if (error) {
    console.error(`Could not load ${label}`, error);
    return [] as T[];
  }
  return data ?? [];
}

export type ManagementMember = Tables<"management_members">;
export type MediaPartner = Tables<"media_partners">;
export type ClubEvent = Tables<"events">;
export type SquadPlayer = Tables<"public_squad">;

export const managementQuery = queryOptions({
  queryKey: ["site", "management"],
  staleTime: 60 * 1000,
  queryFn: () =>
    list<ManagementMember>("management", () =>
      supabase.from("management_members").select("*").order("sort_order").order("name"),
    ),
});

export const partnersQuery = queryOptions({
  queryKey: ["site", "partners"],
  staleTime: 60 * 1000,
  queryFn: () =>
    list<MediaPartner>("media partners", () =>
      supabase.from("media_partners").select("*").order("sort_order").order("name"),
    ),
});

export const eventsQuery = queryOptions({
  queryKey: ["site", "events"],
  staleTime: 60 * 1000,
  queryFn: () =>
    list<ClubEvent>("events", () =>
      supabase.from("events").select("*").order("starts_on").order("start_time"),
    ),
});

export const squadQuery = queryOptions({
  queryKey: ["site", "squad"],
  staleTime: 60 * 1000,
  queryFn: () =>
    list<SquadPlayer>("squad", () =>
      supabase.from("public_squad").select("*").order("display_name"),
    ),
});

/** Today in Helsinki as YYYY-MM-DD. */
export function helsinkiToday() {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Helsinki" }).format(new Date());
}

/** Events that haven't finished yet. */
export function upcomingEvents(events: ClubEvent[]) {
  const today = helsinkiToday();
  return events.filter((e) => (e.ends_on ?? e.starts_on) >= today);
}

const dateFormat = new Intl.DateTimeFormat("en-GB", {
  weekday: "short",
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

/** "Sat 6 Jun 2027, 14:00" or "Sat 6 Jun – Sun 7 Jun 2027". */
export function formatEventWhen(event: Pick<ClubEvent, "starts_on" | "ends_on" | "start_time">) {
  const start = dateFormat.format(new Date(`${event.starts_on}T00:00:00Z`));
  const end =
    event.ends_on && event.ends_on !== event.starts_on
      ? ` – ${dateFormat.format(new Date(`${event.ends_on}T00:00:00Z`))}`
      : "";
  const time = event.start_time ? `, ${event.start_time.slice(0, 5)}` : "";
  return `${start}${end}${time}`;
}

/** wa.me link for a phone number with country code. */
export function whatsappUrl(number: string) {
  return `https://wa.me/${number.replace(/[^\d]/g, "")}`;
}
