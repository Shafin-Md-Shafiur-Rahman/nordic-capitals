// Club name, logo, favicon and banner, edited in the admin "Club" page and
// shown on the public site. Readable by everyone (see the club_profile table).

import { queryOptions } from "@tanstack/react-query";
import { useLoaderData } from "@tanstack/react-router";

import { supabase } from "@/integrations/supabase/client";

export const CLUB_ASSETS_BUCKET = "club-assets";

export type ClubContact = {
  email: string | null;
  phone: string | null;
  facebookUrl: string | null;
  instagramUrl: string | null;
  websiteUrl: string | null;
  businessId: string | null;
  /** "YYYY-MM-DD" */
  foundedOn: string | null;
};

export type ClubProfile = {
  clubName: string;
  logoUrl: string | null;
  faviconUrl: string | null;
  bannerUrl: string | null;
  contact: ClubContact;
  /** The season (year) the site shows first, set by admins. */
  activeSeason: number;
  /** Characters of a home page speech shown before "See more". */
  speechPreviewChars: number;
};

export const DEFAULT_CLUB_NAME = "Nordic Capitals";

// Used until the profile loads, or if it can't be loaded.
export const DEFAULT_CONTACT: ClubContact = {
  email: "nordiccapitals@gmail.com",
  phone: null,
  facebookUrl: "https://www.facebook.com/nordic.capitals",
  instagramUrl: null,
  websiteUrl: null,
  businessId: null,
  foundedOn: "2026-02-26",
};

const foundedFormat = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

/** "26 February 2026" */
export function formatFounded(date: string | null | undefined) {
  return date ? foundedFormat.format(new Date(`${date}T00:00:00Z`)) : null;
}

/** The club's contact details from the profile, or the defaults. */
export function clubContact(profile: ClubProfile | undefined): ClubContact {
  return profile?.contact ?? DEFAULT_CONTACT;
}

export function assetUrl(path: string | null | undefined) {
  if (!path) return null;
  return supabase.storage.from(CLUB_ASSETS_BUCKET).getPublicUrl(path).data.publicUrl;
}

export const clubProfileQuery = queryOptions({
  queryKey: ["club-profile"],
  staleTime: 5 * 60 * 1000,
  queryFn: async (): Promise<ClubProfile> => {
    const { data, error } = await supabase
      .from("club_profile")
      .select(
        "club_name, logo_path, favicon_path, banner_path, email, phone, facebook_url, instagram_url, website_url, business_id, founded_on, active_season, speech_preview_chars",
      )
      .eq("id", 1)
      .maybeSingle();
    // The public site must still render if this fails; fall back to defaults.
    if (error || !data) {
      if (error) console.error("Could not load the club profile", error);
      return {
        clubName: DEFAULT_CLUB_NAME,
        logoUrl: null,
        faviconUrl: null,
        bannerUrl: null,
        contact: DEFAULT_CONTACT,
        activeSeason: new Date().getFullYear(),
        speechPreviewChars: 300,
      };
    }
    return {
      clubName: data.club_name,
      logoUrl: assetUrl(data.logo_path),
      faviconUrl: assetUrl(data.favicon_path),
      bannerUrl: assetUrl(data.banner_path),
      contact: {
        email: data.email,
        phone: data.phone,
        facebookUrl: data.facebook_url,
        instagramUrl: data.instagram_url,
        websiteUrl: data.website_url,
        businessId: data.business_id,
        foundedOn: data.founded_on,
      },
      activeSeason: data.active_season,
      speechPreviewChars: data.speech_preview_chars,
    };
  },
});

/**
 * The profile loaded by the root route. Reading the loader data (not a client
 * query) keeps the server-rendered HTML and the first browser render the same.
 * After editing, call router.invalidate() to load it again.
 */
export function useClubProfile(): ClubProfile | undefined {
  return useLoaderData({ from: "__root__" });
}
