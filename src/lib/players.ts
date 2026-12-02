// Player photos, cricket labels and helpers shared by the admin pages, the
// public squad page and the sign-up form.

import { supabase } from "@/integrations/supabase/client";
import type { Enums } from "@/integrations/supabase/types";

/** Public bucket: photos shown on the squad page. */
export const SQUAD_PHOTOS_BUCKET = "squad-photos";
/** Private bucket: sign-up photos and selfies (admins only). */
export const PLAYER_FILES_BUCKET = "player-files";

export const IMAGE_TYPES: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
};
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

export const playingRoleLabels: Record<Enums<"playing_role">, string> = {
  batter: "Batter",
  all_rounder: "All-rounder",
  bowler: "Bowler",
};

export const leadershipLabels: Record<Enums<"player_leadership">, string> = {
  captain: "Captain",
  vice_captain: "Vice-captain",
};

export function squadPhotoUrl(path: string | null | undefined) {
  if (!path) return null;
  return supabase.storage.from(SQUAD_PHOTOS_BUCKET).getPublicUrl(path).data.publicUrl;
}

/** Returns an error message for a file that can't be used as a photo, or null. */
export function checkImage(file: Blob) {
  if (!IMAGE_TYPES[file.type]) return "Use a PNG, JPG or WebP image.";
  if (file.size > MAX_IMAGE_BYTES) return "The image is bigger than 5 MB.";
  return null;
}

/** Uploads a public squad photo for a player and returns its path. */
export async function uploadSquadPhoto(playerId: string, file: Blob) {
  const problem = checkImage(file);
  if (problem) throw new Error(problem);
  const path = `${playerId}/${Date.now()}.${IMAGE_TYPES[file.type]}`;
  const { error } = await supabase.storage
    .from(SQUAD_PHOTOS_BUCKET)
    .upload(path, file, { contentType: file.type, cacheControl: "31536000" });
  if (error) throw new Error(error.message);
  return path;
}

/** A short-lived link to a private sign-up photo or selfie. */
export async function signedPlayerFileUrl(path: string | null | undefined) {
  if (!path) return null;
  const { data, error } = await supabase.storage
    .from(PLAYER_FILES_BUCKET)
    .createSignedUrl(path, 60 * 10);
  if (error) return null;
  return data.signedUrl;
}

/** Copies a private sign-up photo into the public squad photos. */
export async function publishRegistrationPhoto(playerId: string, registrationPath: string) {
  const { data, error } = await supabase.storage
    .from(PLAYER_FILES_BUCKET)
    .download(registrationPath);
  if (error) throw new Error(error.message);
  // Some browsers drop the type on downloads; take it from the file name.
  const ext = registrationPath.split(".").pop();
  const type =
    data.type || Object.entries(IMAGE_TYPES).find(([, e]) => e === ext)?.[0] || "image/jpeg";
  return uploadSquadPhoto(playerId, data.type ? data : new Blob([data], { type }));
}
