// Player photos and sign-in access, shown on the admin player page.

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Crop, ImageUp, KeyRound, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { PhotoCropper } from "@/components/PhotoCropper";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { callFunction, describeError } from "@/lib/admin";
import {
  IMAGE_TYPES,
  publishRegistrationPhoto,
  signedPlayerFileUrl,
  SQUAD_PHOTOS_BUCKET,
  squadPhotoUrl,
  uploadSquadPhoto,
} from "@/lib/players";

import { InviteLink } from "./invite-link";
import { FormError, SectionTitle } from "./ui";

type Player = Tables<"players">;

/** Signed links for the private sign-up photo and selfie. */
export function usePrivatePhotos(
  player: Pick<Player, "id" | "registration_photo_path" | "selfie_path">,
) {
  return useQuery({
    queryKey: [
      "player-private-photos",
      player.id,
      player.registration_photo_path,
      player.selfie_path,
    ],
    staleTime: 5 * 60 * 1000,
    queryFn: async () => {
      const [photo, selfie] = await Promise.all([
        signedPlayerFileUrl(player.registration_photo_path),
        signedPlayerFileUrl(player.selfie_path),
      ]);
      return { photo, selfie };
    },
  });
}

/** Sets (or clears) the public squad photo and removes the old file. */
export async function setSquadPhoto(
  player: Pick<Player, "id" | "photo_path">,
  newPath: string | null,
) {
  const { error } = await supabase
    .from("players")
    .update({ photo_path: newPath })
    .eq("id", player.id);
  if (error) throw new Error(describeError(error));
  if (player.photo_path)
    await supabase.storage.from(SQUAD_PHOTOS_BUCKET).remove([player.photo_path]);
}

export function PlayerPhotos({ player }: { player: Player }) {
  const queryClient = useQueryClient();
  const { data: privatePhotos } = usePrivatePhotos(player);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const publicUrl = squadPhotoUrl(player.photo_path);
  const inputId = `squad-photo-${player.id}`;
  const [cropSource, setCropSource] = useState<File | string | null>(null);

  async function run(action: () => Promise<void>, done: string) {
    setError(null);
    setPending(true);
    try {
      await action();
      await queryClient.invalidateQueries();
      toast.success(done);
    } catch (e) {
      setError(e instanceof Error ? e.message : "That didn't work.");
    } finally {
      setPending(false);
    }
  }

  return (
    <section>
      <SectionTitle>Photos</SectionTitle>
      <div className="grid gap-4 sm:grid-cols-3">
        <figure className="rounded-xl border border-border bg-card shadow-card p-3">
          <div className="flex aspect-square items-center justify-center overflow-hidden rounded-md bg-muted">
            {publicUrl ? (
              <img
                src={publicUrl}
                alt={`Profile photo of ${player.first_name}`}
                className="size-full object-cover"
              />
            ) : (
              <span className="p-3 text-center text-sm text-muted-foreground">
                No profile photo
              </span>
            )}
          </div>
          <figcaption className="mt-2 text-sm font-semibold">Profile photo (public)</figcaption>
          <p className="text-xs text-muted-foreground">Shown on the squad page.</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <Button asChild size="sm" disabled={pending}>
              <label htmlFor={inputId} className="cursor-pointer">
                <ImageUp aria-hidden /> {publicUrl ? "Change" : "Upload"}
              </label>
            </Button>
            <input
              id={inputId}
              type="file"
              accept={Object.keys(IMAGE_TYPES).join(",")}
              className="sr-only"
              disabled={pending}
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (file) setCropSource(file);
              }}
            />
            {publicUrl && (
              <Button
                size="sm"
                variant="secondary"
                disabled={pending}
                onClick={() => setCropSource(publicUrl)}
              >
                <Crop aria-hidden /> Reframe
              </Button>
            )}
            <PhotoCropper
              source={cropSource}
              title="Frame the profile photo"
              onCancel={() => setCropSource(null)}
              onCropped={async (file) => {
                setCropSource(null);
                await run(async () => {
                  const path = await uploadSquadPhoto(player.id, file);
                  await setSquadPhoto(player, path);
                }, "Profile photo updated");
              }}
            />
            {publicUrl && (
              <Button
                size="sm"
                variant="ghost"
                className="text-destructive"
                disabled={pending}
                onClick={() => {
                  if (window.confirm("Remove the profile photo?"))
                    void run(() => setSquadPhoto(player, null), "Profile photo removed");
                }}
              >
                <Trash2 aria-hidden /> Remove
              </Button>
            )}
          </div>
        </figure>

        <PrivatePhoto
          title="Photo from sign-up"
          help="Only admins can see this."
          url={privatePhotos?.photo ?? null}
          action={
            player.registration_photo_path ? (
              <Button
                size="sm"
                variant="secondary"
                disabled={pending}
                onClick={() =>
                  void run(async () => {
                    const path = await publishRegistrationPhoto(
                      player.id,
                      player.registration_photo_path!,
                    );
                    await setSquadPhoto(player, path);
                  }, "Sign-up photo is now the profile photo")
                }
              >
                Use as profile photo
              </Button>
            ) : null
          }
        />
        {/* Only older registrations have a selfie; the sign-up form no longer asks for one. */}
        {privatePhotos?.selfie && (
          <PrivatePhoto
            title="Selfie"
            help="For checking who signed up. Only admins can see this."
            url={privatePhotos.selfie}
          />
        )}
      </div>
      <div className="mt-3">
        <FormError message={error} />
      </div>
    </section>
  );
}

export function PrivatePhoto({
  title,
  help,
  url,
  action,
}: {
  title: string;
  help: string;
  url: string | null;
  action?: React.ReactNode;
}) {
  return (
    <figure className="rounded-xl border border-border bg-card shadow-card p-3">
      <div className="flex aspect-square items-center justify-center overflow-hidden rounded-md bg-muted">
        {url ? (
          <a href={url} target="_blank" rel="noreferrer" className="size-full">
            <img src={url} alt={title} className="size-full object-cover" />
          </a>
        ) : (
          <span className="p-3 text-center text-sm text-muted-foreground">None</span>
        )}
      </div>
      <figcaption className="mt-2 text-sm font-semibold">{title}</figcaption>
      <p className="text-xs text-muted-foreground">{help}</p>
      {action && <div className="mt-2">{action}</div>}
    </figure>
  );
}

/** Calls the player-accounts Edge Function. */
export function callPlayerAccounts<T>(body: Record<string, unknown>) {
  return callFunction<T>("player-accounts", body);
}

export function PlayerSignIn({ player }: { player: Player }) {
  const queryClient = useQueryClient();
  const [pending, setPending] = useState(false);
  const [link, setLink] = useState<string | null>(null);
  const canInvite = player.status === "approved" && player.is_active && !!player.email;

  async function sendLink() {
    setPending(true);
    try {
      const result = await callPlayerAccounts<{ link: string | null }>({
        action: "invite",
        playerId: player.id,
        redirectTo: `${window.location.origin}/portal/account`,
      });
      setLink(result.link);
      await queryClient.invalidateQueries();
      toast.success("Sign-in link ready. Send it to the player.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't create the link.");
    } finally {
      setPending(false);
    }
  }

  return (
    <section>
      <SectionTitle>Player sign-in</SectionTitle>
      <div className="rounded-xl border border-border bg-card shadow-card p-4">
        <p className="text-sm">
          {player.user_id
            ? "This player has a sign-in account and can see their own page (profile, payments, expense claims)."
            : "This player can't sign in yet. Create a one-time link and send it to them; they'll set their own password."}
        </p>
        {!canInvite && (
          <p className="mt-2 text-sm text-muted-foreground">
            {player.email
              ? "The player must be approved and active first."
              : "Add an email address to the player first."}
          </p>
        )}
        <Button className="mt-3" disabled={!canInvite || pending} onClick={sendLink}>
          <KeyRound aria-hidden />
          {pending ? "Creating link…" : player.user_id ? "New sign-in link" : "Create sign-in link"}
        </Button>
      </div>
      {link && player.email && (
        <InviteLink
          email={player.email}
          url={link}
          playerId={player.id}
          onClose={() => setLink(null)}
        />
      )}
    </section>
  );
}
