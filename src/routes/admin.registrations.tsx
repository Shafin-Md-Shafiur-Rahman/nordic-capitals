import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Check, X } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { InviteLink } from "@/components/admin/invite-link";
import {
  callPlayerAccounts,
  PrivatePhoto,
  setSquadPhoto,
  usePrivatePhotos,
} from "@/components/admin/player-extras";
import {
  Empty,
  FormDialog,
  LoadError,
  Loading,
  ModuleOnly,
  PageHeader,
  SectionTitle,
} from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { describeError, formatDate, formatMoney, unwrap } from "@/lib/admin";
import { playingRoleLabels, publishRegistrationPhoto } from "@/lib/players";

export const Route = createFileRoute("/admin/registrations")({
  component: () => (
    <ModuleOnly module="registrations">
      <RegistrationsPage />
    </ModuleOnly>
  ),
});

type Player = Tables<"players">;

function useRegistrations() {
  return useQuery({
    queryKey: ["registrations"],
    queryFn: async () => {
      const [pending, rejected, subscriptions] = await Promise.all([
        supabase
          .from("players")
          .select("*")
          .eq("status", "pending")
          .order("registered_at", { ascending: true }),
        supabase
          .from("players")
          .select("id, first_name, last_name, registered_at")
          .eq("status", "rejected")
          .order("registered_at", { ascending: false })
          .limit(20),
        supabase
          .from("subscriptions")
          .select("id, name, amount, status")
          .neq("status", "ended")
          .order("name"),
      ]);
      return {
        pending: unwrap(pending),
        rejected: unwrap(rejected),
        subscriptions: unwrap(subscriptions),
      };
    },
  });
}

type Subscriptions = NonNullable<ReturnType<typeof useRegistrations>["data"]>["subscriptions"];

function RegistrationsPage() {
  const { data, isPending, error } = useRegistrations();
  const [link, setLink] = useState<{ email: string; url: string } | null>(null);

  return (
    <div className="max-w-5xl">
      <PageHeader
        title="Registrations"
        description="Players who signed up on the website. Check their details and photo, choose their subscription, then approve. Approved players appear on the squad page and in Players."
      />
      {link && (
        <div className="mt-6">
          <InviteLink email={link.email} url={link.url} onClose={() => setLink(null)} />
        </div>
      )}
      {isPending ? (
        <Loading />
      ) : error ? (
        <LoadError error={error} />
      ) : (
        <>
          <SectionTitle>Waiting for approval ({data.pending.length})</SectionTitle>
          {data.pending.length === 0 ? (
            <Empty>
              No new registrations. The sign-up form is at{" "}
              <Link to="/register" className="underline underline-offset-4">
                /register
              </Link>
              .
            </Empty>
          ) : (
            <ul className="space-y-4">
              {data.pending.map((player) => (
                <li key={player.id}>
                  <RegistrationCard
                    player={player}
                    subscriptions={data.subscriptions}
                    onLink={setLink}
                  />
                </li>
              ))}
            </ul>
          )}

          {data.rejected.length > 0 && (
            <>
              <SectionTitle>Recently rejected</SectionTitle>
              <ul className="divide-y divide-border rounded-xl border border-border bg-card shadow-card">
                {data.rejected.map((p) => (
                  <li
                    key={p.id}
                    className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5"
                  >
                    <Link
                      to="/admin/players/$playerId"
                      params={{ playerId: p.id }}
                      className="font-semibold underline-offset-2 hover:underline"
                    >
                      {p.first_name} {p.last_name}
                    </Link>
                    <span className="text-sm text-muted-foreground">
                      Signed up {p.registered_at ? formatDate(p.registered_at.slice(0, 10)) : ""}
                    </span>
                  </li>
                ))}
              </ul>
              <p className="mt-2 text-sm text-muted-foreground">
                Open a rejected player to delete them for good.
              </p>
            </>
          )}
        </>
      )}
    </div>
  );
}

function RegistrationCard({
  player,
  subscriptions,
  onLink,
}: {
  player: Player;
  subscriptions: Subscriptions;
  onLink: (link: { email: string; url: string }) => void;
}) {
  const queryClient = useQueryClient();
  const { data: photos } = usePrivatePhotos(player);
  const [pending, setPending] = useState(false);

  const details: [string, string | null][] = [
    ["Email", player.email],
    ["Phone", player.phone],
    ["WhatsApp", player.whatsapp],
    ["Suomi Sports ID", player.suomi_sports_id],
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
  ];

  async function reject() {
    if (!window.confirm(`Reject ${player.first_name} ${player.last_name}'s registration?`)) return;
    setPending(true);
    const { error } = await supabase.rpc("reject_registration", { p_player_id: player.id });
    setPending(false);
    if (error) return toast.error(describeError(error));
    await queryClient.invalidateQueries();
    toast.success("Registration rejected");
  }

  return (
    <article className="rounded-lg border border-border border-l-4 border-l-gold bg-card p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-xl">
            {player.first_name} {player.last_name}
          </h3>
          <p className="text-sm text-muted-foreground">
            Signed up {player.registered_at ? formatDate(player.registered_at.slice(0, 10)) : ""} ·
            reference {player.reference_number}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <ApproveButton
            player={player}
            subscriptions={subscriptions}
            onLink={onLink}
            disabled={pending}
          />
          <Button variant="secondary" disabled={pending} onClick={reject}>
            <X aria-hidden /> Reject
          </Button>
        </div>
      </div>

      <div className="mt-4 grid gap-4 md:grid-cols-[1fr_auto]">
        <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
          {details.map(([label, value]) => (
            <div key={label}>
              <dt className="text-muted-foreground">{label}</dt>
              <dd className="break-words">
                {value ?? <span className="text-muted-foreground">—</span>}
              </dd>
            </div>
          ))}
        </dl>
        <div className="grid w-full grid-cols-2 gap-3 md:w-80">
          <PrivatePhoto
            title="Profile photo"
            help="Becomes public when approved."
            url={photos?.photo ?? null}
          />
          {photos?.selfie && (
            <PrivatePhoto title="Selfie" help="Admins only." url={photos.selfie} />
          )}
        </div>
      </div>
    </article>
  );
}

function ApproveButton({
  player,
  subscriptions,
  onLink,
  disabled,
}: {
  player: Player;
  subscriptions: Subscriptions;
  onLink: (link: { email: string; url: string }) => void;
  disabled: boolean;
}) {
  const queryClient = useQueryClient();

  return (
    <FormDialog
      title={`Approve ${player.first_name}`}
      description="They become an active player, are charged the chosen subscriptions from this month and appear on the squad page."
      submitLabel="Approve"
      trigger={
        <Button disabled={disabled}>
          <Check aria-hidden /> Approve
        </Button>
      }
      onSubmit={async (form) => {
        const subscriptionIds = form.getAll("subscription").map(String);
        const { error } = await supabase.rpc("approve_registration", {
          p_player_id: player.id,
          p_subscription_ids: subscriptionIds,
        });
        if (error) return describeError(error);
        // Charge this month's fee now instead of on the next page load.
        if (subscriptionIds.length) await supabase.rpc("generate_subscription_charges");

        const problems: string[] = [];
        if (form.get("use_photo") === "on" && player.registration_photo_path) {
          try {
            const path = await publishRegistrationPhoto(player.id, player.registration_photo_path);
            await setSquadPhoto(player, path);
          } catch {
            problems.push("the profile photo couldn't be copied (add it on the player page)");
          }
        }
        if (form.get("send_link") === "on" && player.email) {
          try {
            const result = await callPlayerAccounts<{ link: string | null }>({
              action: "invite",
              playerId: player.id,
              redirectTo: `${window.location.origin}/portal/account`,
            });
            if (result.link) onLink({ email: player.email, url: result.link });
          } catch (e) {
            problems.push(e instanceof Error ? e.message : "the sign-in link couldn't be created");
          }
        }

        await queryClient.invalidateQueries();
        if (problems.length) toast.warning(`Approved, but ${problems.join(" and ")}.`);
        else toast.success(`${player.first_name} approved`);
        return null;
      }}
    >
      <fieldset className="space-y-2">
        <legend className="mb-1 text-sm font-semibold">Subscriptions</legend>
        {subscriptions.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No subscriptions yet. Add one under Subscriptions, or approve now and add it later.
          </p>
        ) : (
          subscriptions.map((s) => (
            <label key={s.id} className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="subscription" value={s.id} className="size-4" />
              {s.name} — {formatMoney(s.amount)} a month
              {s.status === "paused" && <span className="text-muted-foreground">(paused)</span>}
            </label>
          ))
        )}
      </fieldset>
      <fieldset className="space-y-2">
        <legend className="mb-1 text-sm font-semibold">Also</legend>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            name="use_photo"
            defaultChecked={!!player.registration_photo_path}
            disabled={!player.registration_photo_path}
            className="size-4"
          />
          Use their sign-up photo as the public profile photo
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            name="send_link"
            defaultChecked={!!player.email}
            disabled={!player.email}
            className="size-4"
          />
          Create a sign-in link for their player page
          {!player.email && <span className="text-muted-foreground">(no email)</span>}
        </label>
      </fieldset>
    </FormDialog>
  );
}
