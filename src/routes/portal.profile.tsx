import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { Camera, Crop, Pencil } from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";

import { JerseyNumberField, parseJersey } from "@/components/JerseyNumberField";
import { PhotoCropper } from "@/components/PhotoCropper";
import { PlayingStyleFields, readPlayingStyle } from "@/components/PlayingStyleFields";
import { Initials } from "@/components/site/Initials";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import type { Enums, Tables } from "@/integrations/supabase/types";
import { describeError, formatReference } from "@/lib/admin";
import {
  checkImage,
  IMAGE_TYPES,
  leadershipLabels,
  playingRoleLabels,
  SQUAD_PHOTOS_BUCKET,
  squadPhotoUrl,
} from "@/lib/players";
import { myPlayerQuery } from "@/lib/portal";
import { usePortalSubject } from "@/lib/portal-subject";

export const Route = createFileRoute("/portal/profile")({
  component: ProfilePage,
});

type Player = Tables<"players">;

export function ProfilePage() {
  const subject = usePortalSubject();
  const { data: player, isPending, error } = useQuery(myPlayerQuery(subject.playerId));
  const [editing, setEditing] = useState(false);

  if (!subject.can("my_profile"))
    return <p className="text-muted-foreground">Profiles are switched off for players.</p>;
  if (isPending) return <p className="text-muted-foreground">Loading your profile…</p>;
  if (error) return <p role="alert">Couldn't load your profile: {error.message}</p>;
  if (!player) return <p>Your account isn't linked to a player yet. Contact the club.</p>;

  return (
    <section aria-labelledby="profile-title">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 id="profile-title" className="text-3xl text-navy">
            Profile
          </h2>
          <p className="mt-1 text-muted-foreground">
            Keep your contact details up to date so the club can reach you.
          </p>
        </div>
        {!editing && !subject.readOnly && (
          <Button onClick={() => setEditing(true)}>
            <Pencil aria-hidden /> Edit my details
          </Button>
        )}
      </div>

      <div className="mt-6 grid gap-8 md:grid-cols-[14rem_1fr]">
        <PhotoPanel player={player} readOnly={subject.readOnly} />
        {editing ? (
          <EditForm player={player} onDone={() => setEditing(false)} />
        ) : (
          <Details player={player} />
        )}
      </div>
    </section>
  );
}

function Details({ player }: { player: Player }) {
  const rows: [string, string | null][] = [
    ["Name", `${player.first_name} ${player.last_name}`],
    ["Email", player.email],
    ["Phone", player.phone],
    ["WhatsApp", player.whatsapp],
    ["Suomi Sports ID", player.suomi_sports_id],
    ["Jersey number", player.jersey_number != null ? `#${player.jersey_number}` : null],
    [
      "Birthday",
      player.date_of_birth
        ? new Intl.DateTimeFormat("en-GB", {
            day: "numeric",
            month: "long",
            year: "numeric",
            timeZone: "UTC",
          }).format(new Date(`${player.date_of_birth}T00:00:00Z`))
        : null,
    ],
    [
      "Address",
      [player.address, [player.postal_code, player.city].filter(Boolean).join(" ")]
        .filter(Boolean)
        .join(", ") || null,
    ],
    ["Playing role", player.playing_role ? playingRoleLabels[player.playing_role] : null],
    [
      "Playing style",
      [player.playing_style, player.is_wicketkeeper && "wicketkeeper"].filter(Boolean).join(", ") ||
        null,
    ],
    ["Leadership", player.leadership ? leadershipLabels[player.leadership] : null],
    ["Payment reference", formatReference(player.reference_number)],
  ];
  return (
    <dl className="grid content-start gap-x-8 gap-y-4 rounded-md border border-border bg-card p-5 sm:grid-cols-2">
      {rows.map(([label, value]) => (
        <div key={label}>
          <dt className="text-sm text-muted-foreground">{label}</dt>
          <dd className="break-words">
            {value ?? <span className="text-muted-foreground">Not set</span>}
          </dd>
        </div>
      ))}
    </dl>
  );
}

function PhotoPanel({ player, readOnly }: { player: Player; readOnly: boolean }) {
  const queryClient = useQueryClient();
  const [pending, setPending] = useState(false);
  const photo = squadPhotoUrl(player.photo_path);
  const inputId = "my-photo";
  const [cropSource, setCropSource] = useState<File | string | null>(null);

  async function upload(file: File) {
    const problem = checkImage(file);
    if (problem) return toast.error(problem);
    setPending(true);
    try {
      const path = `${player.id}/${Date.now()}.${IMAGE_TYPES[file.type]}`;
      const { error: uploadError } = await supabase.storage
        .from(SQUAD_PHOTOS_BUCKET)
        .upload(path, file, { contentType: file.type, cacheControl: "31536000" });
      if (uploadError) throw new Error(uploadError.message);
      const { data: previous, error } = await supabase.rpc("set_my_photo", { p_path: path });
      if (error) {
        await supabase.storage.from(SQUAD_PHOTOS_BUCKET).remove([path]);
        throw new Error(describeError(error));
      }
      if (previous && previous !== path)
        await supabase.storage.from(SQUAD_PHOTOS_BUCKET).remove([previous]);
      await queryClient.invalidateQueries({ queryKey: ["portal"] });
      toast.success("Photo updated");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "The photo couldn't be updated.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div>
      {photo ? (
        <img
          src={photo}
          alt="Your profile photo"
          className="aspect-square w-full rounded-md object-cover"
        />
      ) : (
        <Initials
          name={`${player.first_name} ${player.last_name}`}
          className="aspect-square w-full rounded-md text-6xl"
        />
      )}
      {!readOnly && (
        <>
          <label
            htmlFor={inputId}
            className={`mt-3 flex cursor-pointer items-center justify-center gap-2 rounded-md border border-border bg-card px-3 py-2 text-sm font-semibold text-navy hover:border-navy ${pending ? "pointer-events-none opacity-60" : ""}`}
          >
            <Camera className="size-4" aria-hidden />
            {pending ? "Uploading…" : photo ? "Change photo" : "Add photo"}
          </label>
          <input
            id={inputId}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="sr-only"
            disabled={pending}
            onChange={(e) => {
              const file = e.currentTarget.files?.[0];
              e.currentTarget.value = "";
              if (file) setCropSource(file);
            }}
          />
          {photo && (
            <button
              type="button"
              disabled={pending}
              onClick={() => setCropSource(photo)}
              className="mt-2 flex w-full items-center justify-center gap-2 rounded-md px-3 py-2 text-sm font-semibold text-navy hover:bg-muted"
            >
              <Crop className="size-4" aria-hidden /> Reframe photo
            </button>
          )}
          <p className="mt-2 text-xs text-muted-foreground">
            Shown on the squad page. You choose the square that's shown. Up to 5 MB.
          </p>
          <PhotoCropper
            source={cropSource}
            onCancel={() => setCropSource(null)}
            onCropped={async (file) => {
              setCropSource(null);
              await upload(file);
            }}
          />
        </>
      )}
    </div>
  );
}

const phonePattern = /^\+?[0-9 ]{5,20}$/;

function EditForm({ player, onDone }: { player: Player; onDone: () => void }) {
  const queryClient = useQueryClient();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const text = (name: string) => String(form.get(name) ?? "").trim();
    const phone = text("phone");
    const whatsapp = text("whatsapp");
    const postalCode = text("postal_code");
    if (!phonePattern.test(phone))
      return setError("Enter your phone number with country code, e.g. +358 40 123 4567.");
    if (!phonePattern.test(whatsapp))
      return setError("Enter your WhatsApp number with country code, e.g. +358 40 123 4567.");
    if (postalCode && !/^\d{5}$/.test(postalCode))
      return setError("The postal code should be 5 digits.");
    const jersey = parseJersey(text("jersey_number"));
    if (Number.isNaN(jersey)) return setError("The jersey number should be 0 to 999.");

    setError(null);
    setPending(true);
    const role = text("playing_role");
    const { error: saveError } = await supabase.rpc("update_my_profile", {
      p_phone: phone,
      p_whatsapp: whatsapp,
      p_address: text("address"),
      p_postal_code: postalCode,
      p_city: text("city"),
      p_suomi_sports_id: text("suomi_sports_id"),
      p_playing_role: (role || null) as Enums<"playing_role">,
      p_playing_style: readPlayingStyle(form) ?? "",
      p_is_wicketkeeper: form.get("is_wicketkeeper") === "on",
      p_jersey_number: jersey ?? undefined,
    });
    setPending(false);
    if (saveError)
      return setError(
        saveError.hint === "jersey_taken"
          ? `${saveError.message}. Choose another number.`
          : saveError.code === "23514"
            ? "Some details aren't valid. Check your phone numbers and postal code."
            : describeError(saveError),
      );
    await queryClient.invalidateQueries({ queryKey: ["portal"] });
    toast.success("Your details are saved");
    onDone();
  }

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      className="grid content-start gap-5 rounded-md border border-border bg-card p-5 sm:grid-cols-2"
    >
      <p className="text-sm text-muted-foreground sm:col-span-2">
        Your name, email and identity code can only be changed by a club admin.
      </p>
      <TextInput label="Phone" name="phone" type="tel" required defaultValue={player.phone} />
      <TextInput
        label="WhatsApp"
        name="whatsapp"
        type="tel"
        required
        defaultValue={player.whatsapp}
      />
      <TextInput
        label="Address"
        name="address"
        defaultValue={player.address}
        className="sm:col-span-2"
      />
      <TextInput
        label="Postal code"
        name="postal_code"
        inputMode="numeric"
        maxLength={5}
        defaultValue={player.postal_code}
      />
      <TextInput label="City" name="city" defaultValue={player.city} />
      <TextInput
        label="Suomi Sports ID"
        name="suomi_sports_id"
        defaultValue={player.suomi_sports_id}
      />
      <JerseyNumberField id="my-jersey" defaultValue={player.jersey_number} />
      <div className="space-y-1.5">
        <Label htmlFor="my-playing-role" className="text-sm font-semibold">
          Playing role
        </Label>
        <select
          id="my-playing-role"
          name="playing_role"
          defaultValue={player.playing_role ?? ""}
          className="field-control h-10"
        >
          <option value="">Not set</option>
          {Object.entries(playingRoleLabels).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </div>
      <PlayingStyleFields idPrefix="my" defaultValue={player.playing_style} />
      <label className="flex items-center gap-2 text-sm sm:col-span-2">
        <input
          type="checkbox"
          name="is_wicketkeeper"
          defaultChecked={player.is_wicketkeeper}
          className="size-4"
        />
        I keep wicket
      </label>
      {error && (
        <p role="alert" className="text-sm font-medium text-destructive sm:col-span-2">
          {error}
        </p>
      )}
      <div className="flex gap-2 sm:col-span-2">
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : "Save my details"}
        </Button>
        <Button type="button" variant="ghost" onClick={onDone} disabled={pending}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

function TextInput({
  label,
  name,
  className,
  defaultValue,
  ...props
}: {
  label: string;
  name: string;
  defaultValue: string | null;
} & Omit<React.ComponentProps<"input">, "defaultValue">) {
  const id = `my-${name}`;
  return (
    <div className={`space-y-1.5 ${className ?? ""}`}>
      <Label htmlFor={id} className="text-sm font-semibold">
        {label}
        {props.required && <span className="text-ball"> *</span>}
      </Label>
      <Input id={id} name={name} defaultValue={defaultValue ?? ""} className="h-10" {...props} />
    </div>
  );
}
