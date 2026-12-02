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
  batter: "Batsman",
  all_rounder: "All-rounder",
  bowler: "Bowler",
};

export const battingStyles = ["Right-hand bat", "Left-hand bat"] as const;

export const bowlingStyles = [
  "Right-arm fast",
  "Right-arm fast-medium",
  "Right-arm medium",
  "Right-arm off-spin",
  "Right-arm leg-spin",
  "Left-arm fast",
  "Left-arm fast-medium",
  "Left-arm medium",
  "Left-arm orthodox spin",
  "Left-arm wrist spin",
] as const;

/** "Right-hand bat" + "Right-arm fast" -> "Right-hand bat, right-arm fast". */
export function composePlayingStyle(batting: string | null, bowling: string | null) {
  const parts = [
    batting,
    bowling && (batting ? bowling[0].toLowerCase() + bowling.slice(1) : bowling),
  ];
  const text = parts.filter(Boolean).join(", ");
  return text === "" ? null : text;
}

/**
 * Splits a stored playing style back into the two lists. Text written before
 * the lists existed comes back as `other`, so forms can keep it.
 */
export function parsePlayingStyle(value: string | null | undefined) {
  const text = (value ?? "").trim();
  if (!text) return { batting: "", bowling: "", other: "" };
  // Ignore case, spaces and hyphens, so "Right Hand bat" matches "Right-hand bat".
  const key = (v: string) => v.toLowerCase().replace(/[\s-]+/g, "");
  const parts = text
    .split(",")
    .map((part) => key(part))
    .filter(Boolean);
  const batting = battingStyles.find((b) => key(b) === parts[0]) ?? "";
  const bowlingPart = batting ? parts[1] : parts[0];
  const bowling = bowlingPart ? (bowlingStyles.find((b) => key(b) === bowlingPart) ?? "") : "";
  const expected = (batting ? 1 : 0) + (bowling ? 1 : 0);
  return expected > 0 && expected === parts.length
    ? { batting, bowling, other: "" }
    : { batting: "", bowling: "", other: text };
}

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
