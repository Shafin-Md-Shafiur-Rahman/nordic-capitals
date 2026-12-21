// Website content stored in the database: management, media partners,
// matches / tournaments and the squad. Everyone can read these tables.
// The public pages load them in their route loaders so the server-rendered
// HTML already has the content; on error they fall back to an empty list.

import { queryOptions } from "@tanstack/react-query";

import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { checkImage, IMAGE_TYPES, squadPhotoUrl } from "@/lib/players";

export const SITE_MEDIA_BUCKET = "site-media";

export function siteMediaUrl(path: string | null | undefined) {
  if (!path) return null;
  return supabase.storage.from(SITE_MEDIA_BUCKET).getPublicUrl(path).data.publicUrl;
}

/** Uploads a management photo or partner logo and returns its path. */
export async function uploadSiteMedia(
  folder: "management" | "partners" | "sponsors" | "home" | "news" | "forms" | "speeches",
  file: File,
) {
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

type PublicManagementRow = Tables<"management_public">;
/** A board member as the public site sees them: hidden details are empty. */
export type ManagementMember = Omit<
  PublicManagementRow,
  "id" | "name" | "role" | "sort_order" | "created_at" | "updated_at" | "photo_hidden"
> & {
  id: string;
  name: string;
  role: string;
  sort_order: number;
  created_at: string;
  updated_at: string;
  photo_hidden?: boolean | null;
};
/** The full row with its hide switches, for the admin Management page. */
export type AdminManagementMember = Tables<"management_members">;
export type MediaPartner = Tables<"media_partners">;
export type Sponsor = Tables<"sponsors">;
export type ClubEvent = Tables<"events">;
export type SquadPlayer = Tables<"public_squad">;
export type Achievement = Tables<"achievements">;

/** The placings an achievement can have, best first. */
export const PLACINGS = [
  "Champion",
  "Runner-Up",
  "Semi Finalist",
  "Knock out",
  "Group Stage",
] as const;

/** Years that have achievements, newest first, plus the active season. */
export function achievementYears(list: Achievement[], activeSeason?: number) {
  const years = new Set(list.map((a) => Number(a.achieved_on.slice(0, 4))));
  if (activeSeason) years.add(activeSeason);
  return [...years].sort((a, b) => b - a);
}
export type NewsPost = Tables<"news_posts">;
export type HomePicture = Tables<"home_pictures">;
export type MenuLink = Tables<"site_menu_links">;
export type PublicSpeech = Tables<"public_speeches">;

export const speechesQuery = queryOptions({
  queryKey: ["site", "speeches"],
  staleTime: 60 * 1000,
  queryFn: () =>
    list<PublicSpeech>("speeches", () =>
      supabase.from("public_speeches").select("*").order("position").order("slot"),
    ),
});

/** The President in Management: the first member whose role is "President". */
export function findPresident(members: ManagementMember[]) {
  return members.find((m) => m.role.trim().toLowerCase() === "president") ?? null;
}

/** A speech as shown on the home page. */
export type ShownSpeech = {
  slot: number;
  name: string;
  designation: string;
  speech: string;
  photoUrl: string | null;
};

/**
 * The home page speeches: slot 1 is always the President; slots 2-4 show the
 * member chosen for them. A slot without a person or a speech is left out.
 */
export function homeSpeeches(speeches: PublicSpeech[], members: ManagementMember[]) {
  const byId = new Map(members.map((m) => [m.id, m]));
  const president = findPresident(members);
  const shown = speeches
    .map((s): ShownSpeech | null => {
      const member = s.slot === 1 ? president : byId.get(s.management_member_id ?? "");
      // Speeches 2-4 can be from someone outside Management, by typed name.
      const name = member?.name ?? (s.slot === 1 ? null : s.person_name?.trim());
      if (!name || !s.speech?.trim()) return null;
      return {
        slot: s.slot,
        name,
        designation: s.designation?.trim() || member?.role || "",
        speech: s.speech.trim(),
        photoUrl:
          siteMediaUrl(s.photo_path) ??
          (member
            ? (siteMediaUrl(member.photo_path) ?? squadPhotoUrl(member.player_photo_path))
            : null),
      };
    })
    .filter((s): s is ShownSpeech => s !== null);
  // speeches arrive in their chosen order (position), so others keep it.
  return {
    president: shown.find((s) => s.slot === 1) ?? null,
    others: shown.filter((s) => s.slot !== 1),
  };
}

export const achievementsQuery = queryOptions({
  queryKey: ["site", "achievements"],
  staleTime: 60 * 1000,
  queryFn: () =>
    list<Achievement>("achievements", () =>
      supabase
        .from("achievements")
        .select("*")
        .order("sort_order")
        .order("achieved_on", { ascending: false }),
    ),
});

/** Published news, newest first. Admin pages load drafts separately. */
export const newsQuery = queryOptions({
  queryKey: ["site", "news"],
  staleTime: 60 * 1000,
  queryFn: () =>
    list<NewsPost>("news", () =>
      supabase
        .from("news_posts")
        .select("*")
        .eq("is_published", true)
        .order("published_on", { ascending: false })
        .order("created_at", { ascending: false }),
    ),
});

export const homePicturesQuery = queryOptions({
  queryKey: ["site", "home-pictures"],
  staleTime: 60 * 1000,
  queryFn: () =>
    list<HomePicture>("home pictures", () =>
      supabase.from("home_pictures").select("*").order("sort_order").order("created_at"),
    ),
});

const newsDateFormat = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

/** "30 November 2026", or the post's own label when only the month is known. */
/** One published post by its page address, or null. */
export function newsPostQuery(slug: string) {
  return queryOptions({
    queryKey: ["site", "news", slug],
    staleTime: 60 * 1000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("news_posts")
        .select("*")
        .eq("slug", slug)
        .eq("is_published", true)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });
}

export function newsDate(post: Pick<NewsPost, "published_on" | "date_label">) {
  return post.date_label ?? newsDateFormat.format(new Date(`${post.published_on}T00:00:00Z`));
}

export const managementQuery = queryOptions({
  queryKey: ["site", "management"],
  staleTime: 60 * 1000,
  queryFn: () =>
    list<ManagementMember>("management", () =>
      supabase
        .from("management_public")
        .select("*")
        .order("sort_order")
        .order("name")
        .returns<ManagementMember[]>(),
    ),
});

/** Admin only: every detail, with the hide switches. */
export const adminManagementQuery = queryOptions({
  queryKey: ["site", "management", "admin"],
  queryFn: () =>
    list<AdminManagementMember>("management", () =>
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

export const sponsorsQuery = queryOptions({
  queryKey: ["site", "sponsors"],
  staleTime: 60 * 1000,
  queryFn: () =>
    list<Sponsor>("sponsors", () =>
      supabase.from("sponsors").select("*").order("sort_order").order("name"),
    ),
});

/** Matches shown on the public website. */
export const eventsQuery = queryOptions({
  queryKey: ["site", "events"],
  staleTime: 60 * 1000,
  queryFn: () =>
    list<ClubEvent>("events", () =>
      supabase
        .from("events")
        .select("*")
        .eq("is_public", true)
        .order("starts_on")
        .order("start_time"),
    ),
});

/** Every match, including players-only ones (player panel and admin). */
export const allEventsQuery = queryOptions({
  queryKey: ["site", "events", "all"],
  staleTime: 60 * 1000,
  queryFn: async () => {
    const { data, error } = await supabase
      .from("events")
      .select("*")
      .order("starts_on")
      .order("start_time");
    if (error) throw error;
    return data;
  },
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

/** Extra links admins add to the main menu (Admin > Menu links). */
export const menuLinksQuery = queryOptions({
  queryKey: ["site", "menu-links"],
  staleTime: 5 * 60 * 1000,
  queryFn: () =>
    list<MenuLink>("menu links", () =>
      supabase
        .from("site_menu_links")
        .select("*")
        .eq("is_visible", true)
        .order("sort_order")
        .order("created_at"),
    ),
});
