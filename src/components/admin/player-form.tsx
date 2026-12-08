import { useState } from "react";

import { PlayingStyleFields, readPlayingStyle } from "@/components/PlayingStyleFields";
import type { Enums, Tables } from "@/integrations/supabase/types";
import { supabase } from "@/integrations/supabase/client";
import { emptyToNull } from "@/lib/admin";
import { leadershipLabels, playingRoleLabels } from "@/lib/players";

import { Field, SelectField } from "./ui";

type Player = Tables<"players">;

/** Checks a henkilötunnus the same way the database does (format + control character). */
export function isValidHetu(code: string) {
  const match =
    /^(0[1-9]|[12]\d|3[01])(0[1-9]|1[0-2])\d{2}[-+A-FU-Y](\d{3})([0-9A-FHJ-NPR-Y])$/.exec(code);
  if (!match) return false;
  const n = Number(code.slice(0, 6) + code.slice(7, 10));
  return "0123456789ABCDEFHJKLMNPRSTUVWXY"[n % 31] === code[10];
}

/** The editable player fields, used by "Add player" and the profile edit form. */
export function PlayerFields({ player }: { player?: Player }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field
        label="First name"
        name="first_name"
        placeholder="e.g. Rakib"
        required
        autoComplete="off"
        defaultValue={player?.first_name}
      />
      <Field
        label="Last name"
        name="last_name"
        placeholder="e.g. Hasan"
        required
        autoComplete="off"
        defaultValue={player?.last_name}
      />
      <Field
        label="Email"
        name="email"
        placeholder="name@example.com"
        type="email"
        autoComplete="off"
        defaultValue={player?.email ?? ""}
      />
      <Field
        label="Phone"
        name="phone"
        placeholder="+358 40 123 4567"
        type="tel"
        autoComplete="off"
        defaultValue={player?.phone ?? ""}
      />
      <Field
        label="WhatsApp"
        name="whatsapp"
        placeholder="+358 40 123 4567"
        type="tel"
        autoComplete="off"
        help="With country code, e.g. +358 40 123 4567"
        defaultValue={player?.whatsapp ?? ""}
      />
      <Field
        label="Suomi Sports ID"
        name="suomi_sports_id"
        placeholder="Optional"
        autoComplete="off"
        defaultValue={player?.suomi_sports_id ?? ""}
      />
      <Field
        label="SSN (henkilötunnus)"
        name="ssn"
        placeholder="DDMMYY-XXXX"
        autoComplete="off"
        spellCheck={false}
        help="e.g. 131052-308T"
        defaultValue={player?.ssn ?? ""}
      />
      <BirthdayField player={player} />
      <Field
        label="Address"
        name="address"
        placeholder="Street and number"
        autoComplete="off"
        defaultValue={player?.address ?? ""}
      />
      <Field
        label="Postal code"
        name="postal_code"
        placeholder="00100"
        inputMode="numeric"
        pattern="\d{5}"
        maxLength={5}
        autoComplete="off"
        defaultValue={player?.postal_code ?? ""}
      />
      <Field
        label="City"
        name="city"
        placeholder="e.g. Helsinki"
        autoComplete="off"
        defaultValue={player?.city ?? ""}
      />

      <h3 className="mt-2 text-xl sm:col-span-2">Cricket and squad page</h3>
      <SelectField
        label="Playing role"
        name="playing_role"
        defaultValue={player?.playing_role ?? ""}
      >
        <option value="">Not set</option>
        {Object.entries(playingRoleLabels).map(([value, label]) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </SelectField>
      <Field
        label="Jersey number"
        name="jersey_number"
        inputMode="numeric"
        pattern="[0-9]{1,3}"
        maxLength={3}
        placeholder="e.g. 7"
        autoComplete="off"
        help="0–999. Two active players can't share a number."
        defaultValue={player?.jersey_number ?? ""}
      />
      <PlayingStyleFields idPrefix="player" defaultValue={player?.playing_style} />
      <SelectField
        label="Leadership"
        name="leadership"
        defaultValue={player?.leadership ?? ""}
        help="Linked to Team leadership on the club page: changing it here changes it there too."
      >
        <option value="">None</option>
        {Object.entries(leadershipLabels).map(([value, label]) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </SelectField>
      <div className="flex flex-col justify-end gap-2 text-sm">
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            name="is_wicketkeeper"
            className="size-4"
            defaultChecked={player?.is_wicketkeeper ?? false}
          />
          Wicketkeeper
        </label>
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            name="show_in_squad"
            className="size-4"
            defaultChecked={player?.show_in_squad ?? true}
          />
          Show on the public squad page (when active)
        </label>
      </div>
    </div>
  );
}

/** "131052-308T" -> "1952-10-13", or null for a code that isn't valid. */
export function hetuBirthDate(code: string | null | undefined) {
  const hetu = (code ?? "").trim().toUpperCase();
  if (!isValidHetu(hetu)) return null;
  const sign = hetu[6];
  const century = sign === "+" ? 1800 : "-YXWVU".includes(sign) ? 1900 : 2000;
  return `${century + Number(hetu.slice(4, 6))}-${hetu.slice(2, 4)}-${hetu.slice(0, 2)}`;
}

/**
 * Birthday: comes from the henkilötunnus. Tick "Set by hand" to use another
 * date (or one for a player without a code).
 */
function BirthdayField({ player }: { player?: Player }) {
  const [manual, setManual] = useState(player?.birth_date_manual ?? false);
  const fromCode = hetuBirthDate(player?.ssn);
  return (
    <div className="space-y-1.5">
      <Field
        label="Birthday"
        name="date_of_birth"
        type="date"
        disabled={!manual}
        key={manual ? "manual" : "code"}
        defaultValue={(manual ? player?.date_of_birth : fromCode) ?? ""}
        help={
          manual
            ? "Set by hand. Untick to take it from the personal code again."
            : fromCode
              ? "From the personal code."
              : "Comes from the personal code when it's filled in."
        }
      />
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          name="birth_date_manual"
          className="size-4"
          checked={manual}
          onChange={(e) => setManual(e.target.checked)}
        />
        Set the birthday by hand
      </label>
    </div>
  );
}

/** Reads PlayerFields from a form. Returns the values, or an error message. */
export function readPlayerForm(data: FormData) {
  const values = {
    first_name: emptyToNull(data.get("first_name")),
    last_name: emptyToNull(data.get("last_name")),
    email: emptyToNull(data.get("email")),
    phone: emptyToNull(data.get("phone")),
    whatsapp: emptyToNull(data.get("whatsapp")),
    suomi_sports_id: emptyToNull(data.get("suomi_sports_id")),
    ssn: emptyToNull(data.get("ssn"))?.toUpperCase() ?? null,
    address: emptyToNull(data.get("address")),
    postal_code: emptyToNull(data.get("postal_code")),
    city: emptyToNull(data.get("city")),
    playing_role: emptyToNull(data.get("playing_role")) as Enums<"playing_role"> | null,
    playing_style: readPlayingStyle(data),
    leadership: emptyToNull(data.get("leadership")) as Enums<"player_leadership"> | null,
    is_wicketkeeper: data.get("is_wicketkeeper") === "on",
    show_in_squad: data.get("show_in_squad") === "on",
    birth_date_manual: data.get("birth_date_manual") === "on",
    date_of_birth: emptyToNull(data.get("date_of_birth")),
    jersey_number: null as number | null,
  };
  const jersey = emptyToNull(data.get("jersey_number"));
  if (jersey !== null) {
    if (!/^\d{1,3}$/.test(jersey))
      return { error: "The jersey number should be a whole number from 0 to 999." } as const;
    values.jersey_number = Number(jersey);
  }
  // Without the tick, the database takes the birthday from the personal code.
  if (!values.birth_date_manual) values.date_of_birth = null;
  if (values.birth_date_manual && !values.date_of_birth)
    return { error: "Pick the birthday, or untick “Set the birthday by hand”." } as const;
  if (!values.first_name || !values.last_name)
    return { error: "First and last name are required." } as const;
  if (values.ssn && !isValidHetu(values.ssn))
    return { error: "The SSN isn't a valid henkilötunnus. Check it for typos." } as const;
  if (values.postal_code && !/^\d{5}$/.test(values.postal_code))
    return { error: "The postal code should be 5 digits." } as const;
  return {
    values: { ...values, first_name: values.first_name, last_name: values.last_name },
  } as const;
}

export function playerSaveError(error: { code?: string; message: string }) {
  if (error.code === "23505" && error.message.includes("ssn"))
    return "Another player already has this SSN.";
  if (error.code === "23505" && error.message.includes("leadership"))
    return "Another player already has that leadership role. Change theirs first.";
  if (error.code === "23514" && error.message.includes("email"))
    return "The email address isn't valid.";
  return null;
}

/** Another active player with this jersey number, if any. */
export async function jerseyTakenBy(jersey: number | null, playerId?: string) {
  if (jersey === null) return null;
  let query = supabase
    .from("players")
    .select("id, first_name, last_name")
    .eq("jersey_number", jersey)
    .eq("is_active", true)
    .limit(1);
  if (playerId) query = query.neq("id", playerId);
  const { data } = await query;
  const other = data?.[0];
  return other
    ? `Jersey number ${jersey} is already used by ${other.first_name} ${other.last_name}.`
    : null;
}
