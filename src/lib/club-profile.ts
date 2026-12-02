// Club name, logo, favicon and banner, edited in the admin "Club" page and
// shown on the public site. Readable by everyone (see the club_profile table).

import { queryOptions } from "@tanstack/react-query";
import { useLoaderData } from "@tanstack/react-router";

import { supabase } from "@/integrations/supabase/client";

export const CLUB_ASSETS_BUCKET = "club-assets";

export type ClubProfile = {
  clubName: string;
  logoUrl: string | null;
  faviconUrl: string | null;
  bannerUrl: string | null;
};

export const DEFAULT_CLUB_NAME = "Nordic Capitals";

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
      .select("club_name, logo_path, favicon_path, banner_path")
      .eq("id", 1)
      .maybeSingle();
    // The public site must still render if this fails; fall back to defaults.
    if (error || !data) {
      if (error) console.error("Could not load the club profile", error);
      return { clubName: DEFAULT_CLUB_NAME, logoUrl: null, faviconUrl: null, bannerUrl: null };
    }
    return {
      clubName: data.club_name,
      logoUrl: assetUrl(data.logo_path),
      faviconUrl: assetUrl(data.favicon_path),
      bannerUrl: assetUrl(data.banner_path),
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
