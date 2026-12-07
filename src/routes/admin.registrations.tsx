import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Check, Trash2, X } from "lucide-react";
import { useState, type ReactNode } from "react";
import { toast } from "sonner";

import {
  BulkBar,
  runForEach,
  SelectAllBox,
  SelectBox,
  useSelection,
} from "@/components/admin/bulk";
import { InviteLink } from "@/components/admin/invite-link";
import {
  callPlayerAccounts,
  PrivatePhoto,
  setSquadPhoto,
  usePrivatePhotos,
} from "@/components/admin/player-extras";
import {
  Empty,
  Field,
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
import {
  callFunction,
  describeError,
  formatDate,
  formatMoney,
  monthToDate,
  thisMonth,
  unwrap,
} from "@/lib/admin";
import { PLAYER_FILES_BUCKET, playingRoleLabels, publishRegistrationPhoto } from "@/lib/players";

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
      const [pending, rejected, subscriptions, approvedTemplate] = await Promise.all([
        supabase
          .from("players")
          .select("*")
          .eq("status", "pending")
          .order("registered_at", { ascending: true }),
        supabase
          .from("players")
          .select("id, first_name, last_name, registered_at, registration_photo_path, selfie_path")
          .eq("status", "rejected")
          .order("registered_at", { ascending: false })
          .limit(20),
        supabase
          .from("subscriptions")
          .select("id, name, amount, status")
          .neq("status", "ended")
          .order("name"),
        supabase
          .from("message_templates")
          .select("id")
          .eq("channel", "email")
          .eq("purpose", "registration_approved")
          .maybeSingle(),
      ]);
      return {
        pending: unwrap(pending),
        rejected: unwrap(rejected),
        subscriptions: unwrap(subscriptions),
        // Null when the account can't read templates (no Notifications access).
        approvedTemplateId: approvedTemplate.data?.id ?? null,
      };
    },
  });
}

type Subscriptions = NonNullable<ReturnType<typeof useRegistrations>["data"]>["subscriptions"];

type Rejected = NonNullable<ReturnType<typeof useRegistrations>["data"]>["rejected"];

/**
 * Deletes registrations that were never approved, with their private sign-up
 * photos. Players with charges or payments can't be deleted (the database refuses).
 */
async function deleteRegistrations(
  players: Pick<
    Player,
    "id" | "first_name" | "last_name" | "registration_photo_path" | "selfie_path"
  >[],
) {
  return runForEach(
    players.map((p) => p.id),
    async (id) => {
      const player = players.find((p) => p.id === id)!;
      const { error } = await supabase.from("players").delete().eq("id", id);
      if (error)
        return `${player.first_name} ${player.last_name}: ${
          error.code === "23503" ? "has payments or charges" : describeError(error)
        }`;
      const files = [player.registration_photo_path, player.selfie_path].filter(
        (f): f is string => !!f,
      );
      if (files.length) await supabase.storage.from(PLAYER_FILES_BUCKET).remove(files);
      return null;
    },
  );
}

function reportBulk(verb: string, done: number, problems: string[]) {
  if (problems.length === 0) toast.success(`${done} ${verb}`);
  else
    toast.warning(`${done} ${verb}. Not done for ${problems.length}: ${problems.join("; ")}`, {
      duration: 10000,
    });
}

function RegistrationsPage() {
  const { data, isPending, error } = useRegistrations();
  const [link, setLink] = useState<{ email: string; url: string; playerId: string } | null>(null);
  const pendingSelection = useSelection((data?.pending ?? []).map((p) => p.id));
  const rejectedSelection = useSelection((data?.rejected ?? []).map((p) => p.id));

  return (
    <div className="max-w-5xl">
      <PageHeader
        title="Registrations"
        description="Players who signed up on the website. Check their details and photo, choose their plan, then approve. Tick several to approve, reject or delete them together."
      />
      {link && (
        <div className="mt-6">
          <InviteLink
            email={link.email}
            url={link.url}
            playerId={link.playerId}
            onClose={() => setLink(null)}
          />
        </div>
      )}
      {isPending ? (
        <Loading />
      ) : error ? (
        <LoadError error={error} />
      ) : (
        <>
          <SectionTitle
            actions={
              data.pending.length > 1 && (
                <label className="flex items-center gap-2 text-sm font-normal">
                  <SelectAllBox selection={pendingSelection} label="Select all waiting" />
                  Select all
                </label>
              )
            }
          >
            Waiting for approval ({data.pending.length})
          </SectionTitle>
          <BulkBar selection={pendingSelection} noun={["registration", "registrations"]}>
            <BulkApproveButton
              players={data.pending.filter((p) => pendingSelection.has(p.id))}
              subscriptions={data.subscriptions}
              approvedTemplateId={data.approvedTemplateId}
              onDone={pendingSelection.clear}
            />
            <BulkRejectButton
              players={data.pending.filter((p) => pendingSelection.has(p.id))}
              onDone={pendingSelection.clear}
            />
            <BulkDeleteButton
              players={data.pending.filter((p) => pendingSelection.has(p.id))}
              onDone={pendingSelection.clear}
            />
          </BulkBar>
          {data.pending.length === 0 ? (
            <Empty>
              No new registrations. The sign-up form is at{" "}
              <Link to="/register" className="underline underline-offset-4">
                /register
              </Link>
              .
            </Empty>
          ) : (
            <ul className="mt-4 space-y-4">
              {data.pending.map((player) => (
                <li key={player.id}>
                  <RegistrationCard
                    player={player}
                    subscriptions={data.subscriptions}
                    approvedTemplateId={data.approvedTemplateId}
                    onLink={setLink}
                    selectBox={
                      <SelectBox
                        selection={pendingSelection}
                        id={player.id}
                        label={`${player.first_name} ${player.last_name}`}
                      />
                    }
                  />
                </li>
              ))}
            </ul>
          )}

          {data.rejected.length > 0 && (
            <>
              <SectionTitle
                actions={
                  <label className="flex items-center gap-2 text-sm font-normal">
                    <SelectAllBox selection={rejectedSelection} label="Select all rejected" />
                    Select all
                  </label>
                }
              >
                Recently rejected
              </SectionTitle>
              <BulkBar selection={rejectedSelection} noun={["registration", "registrations"]}>
                <BulkDeleteButton
                  players={data.rejected.filter((p) => rejectedSelection.has(p.id))}
                  onDone={rejectedSelection.clear}
                />
              </BulkBar>
              <ul className="mt-4 divide-y divide-border rounded-md border border-border bg-card">
                {data.rejected.map((p) => (
                  <li key={p.id} className="flex flex-wrap items-center gap-3 px-4 py-2.5">
                    <SelectBox
                      selection={rejectedSelection}
                      id={p.id}
                      label={`${p.first_name} ${p.last_name}`}
                    />
                    <Link
                      to="/admin/players/$playerId"
                      params={{ playerId: p.id }}
                      className="font-semibold underline-offset-2 hover:underline"
                    >
                      {p.first_name} {p.last_name}
                    </Link>
                    <span className="ml-auto text-sm text-muted-foreground">
                      Signed up {p.registered_at ? formatDate(p.registered_at.slice(0, 10)) : ""}
                    </span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </>
      )}
    </div>
  );
}

function BulkApproveButton({
  players,
  subscriptions,
  approvedTemplateId,
  onDone,
}: {
  players: Player[];
  subscriptions: Subscriptions;
  approvedTemplateId: string | null;
  onDone: () => void;
}) {
  const queryClient = useQueryClient();
  return (
    <FormDialog
      title={`Approve ${players.length} ${players.length === 1 ? "player" : "players"}`}
      description="The same plan, start month and extras are used for everyone ticked. Sign-in links are created but not shown here; open each player to copy theirs."
      submitLabel={`Approve ${players.length}`}
      trigger={
        <Button size="sm" variant="secondary">
          <Check aria-hidden /> Approve
        </Button>
      }
      onSubmit={async (form) => {
        const options = readApproveForm(form, approvedTemplateId);
        if (typeof options === "string") return options;
        const { done, problems } = await runForEach(
          players.map((p) => p.id),
          async (id) => {
            const player = players.find((p) => p.id === id)!;
            const name = `${player.first_name} ${player.last_name}`;
            try {
              const result = await approvePlayer(player, options);
              if (result.problems.length) toast.warning(`${name}: ${result.problems.join(", ")}`);
              return null;
            } catch (e) {
              return `${name}: ${e instanceof Error ? e.message : "not approved"}`;
            }
          },
        );
        await queryClient.invalidateQueries();
        onDone();
        reportBulk("approved", done, problems);
        return null;
      }}
    >
      <ApproveFields
        subscriptions={subscriptions}
        hasPhoto={players.some((p) => !!p.registration_photo_path)}
        hasEmail={players.some((p) => !!p.email)}
        canEmail={!!approvedTemplateId}
      />
    </FormDialog>
  );
}

function BulkRejectButton({ players, onDone }: { players: Player[]; onDone: () => void }) {
  const queryClient = useQueryClient();
  return (
    <Button
      size="sm"
      variant="secondary"
      onClick={async () => {
        if (!window.confirm(`Reject ${players.length} registration(s)?`)) return;
        const { done, problems } = await runForEach(
          players.map((p) => p.id),
          async (id) => {
            const { error } = await supabase.rpc("reject_registration", { p_player_id: id });
            const p = players.find((x) => x.id === id)!;
            return error ? `${p.first_name} ${p.last_name}: ${describeError(error)}` : null;
          },
        );
        await queryClient.invalidateQueries();
        onDone();
        reportBulk("rejected", done, problems);
      }}
    >
      <X aria-hidden /> Reject
    </Button>
  );
}

function BulkDeleteButton({
  players,
  onDone,
}: {
  players: (Player | Rejected[number])[];
  onDone: () => void;
}) {
  const queryClient = useQueryClient();
  return (
    <Button
      size="sm"
      variant="destructive"
      onClick={async () => {
        if (
          !window.confirm(
            `Delete ${players.length} registration(s) and their photos for good? This can't be undone.`,
          )
        )
          return;
        const { done, problems } = await deleteRegistrations(players);
        await queryClient.invalidateQueries();
        onDone();
        reportBulk("deleted", done, problems);
      }}
    >
      <Trash2 aria-hidden /> Delete
    </Button>
  );
}

function RegistrationCard({
  player,
  subscriptions,
  approvedTemplateId,
  onLink,
  selectBox,
}: {
  player: Player;
  subscriptions: Subscriptions;
  approvedTemplateId: string | null;
  onLink: (link: { email: string; url: string; playerId: string }) => void;
  selectBox: ReactNode;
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
        <div className="flex items-start gap-3">
          <span className="pt-1.5">{selectBox}</span>
          <div>
            <h3 className="text-xl">
              {player.first_name} {player.last_name}
            </h3>
            <p className="text-sm text-muted-foreground">
              Signed up {player.registered_at ? formatDate(player.registered_at.slice(0, 10)) : ""}{" "}
              · reference {player.reference_number}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <ApproveButton
            player={player}
            subscriptions={subscriptions}
            approvedTemplateId={approvedTemplateId}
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

type ApproveOptions = {
  subscriptionId: string | null;
  startMonth: string | null;
  usePhoto: boolean;
  sendLink: boolean;
  sendEmail: boolean;
  approvedTemplateId: string | null;
};

/** Reads the approve form. Returns an error message, or the options. */
function readApproveForm(
  form: FormData,
  approvedTemplateId: string | null,
): ApproveOptions | string {
  const subscriptionId = String(form.get("subscription") ?? "") || null;
  const startMonth = String(form.get("start_month") ?? "");
  if (subscriptionId && !/^\d{4}-\d{2}$/.test(startMonth)) return "Pick the first month they pay.";
  return {
    subscriptionId,
    startMonth: subscriptionId ? startMonth : null,
    usePhoto: form.get("use_photo") === "on",
    sendLink: form.get("send_link") === "on",
    sendEmail: form.get("send_email") === "on",
    approvedTemplateId,
  };
}

/**
 * Approves one registration. Returns the problems with the optional extras
 * (photo, sign-in link, email) and the sign-in link, if one was made.
 */
async function approvePlayer(player: Player, options: ApproveOptions) {
  const { error } = await supabase.rpc("approve_registration", {
    p_player_id: player.id,
    ...(options.subscriptionId
      ? {
          p_subscription_id: options.subscriptionId,
          p_start_month: monthToDate(options.startMonth!),
        }
      : {}),
  });
  if (error) throw new Error(describeError(error));

  const problems: string[] = [];
  let link: string | null = null;
  if (options.usePhoto && player.registration_photo_path) {
    try {
      const path = await publishRegistrationPhoto(player.id, player.registration_photo_path);
      await setSquadPhoto(player, path);
    } catch {
      problems.push("the profile photo couldn't be copied (add it on the player page)");
    }
  }
  if (options.sendLink && player.email) {
    try {
      const result = await callPlayerAccounts<{ link: string | null }>({
        action: "invite",
        playerId: player.id,
        redirectTo: `${window.location.origin}/portal/account`,
      });
      link = result.link;
    } catch (e) {
      problems.push(e instanceof Error ? e.message : "the sign-in link couldn't be created");
    }
  }
  // The link follows by email 30 seconds later, after the approval email.
  if (link && options.sendEmail && options.approvedTemplateId) {
    try {
      await callFunction("send-email", {
        action: "sign_in_link",
        playerId: player.id,
        link,
        delaySeconds: 30,
      });
    } catch (e) {
      problems.push(e instanceof Error ? e.message : "the sign-in link email wasn't sent");
    }
  }
  if (options.sendEmail && options.approvedTemplateId && player.email) {
    try {
      const result = await callFunction<{ sent: number; failed: { error: string }[] }>(
        "send-email",
        {
          action: "send_template",
          templateId: options.approvedTemplateId,
          playerIds: [player.id],
          siteUrl: window.location.origin,
        },
      );
      if (result.failed.length) problems.push(result.failed[0].error);
    } catch (e) {
      problems.push(e instanceof Error ? e.message : "the welcome email wasn't sent");
    }
  }
  return { problems, link };
}

/** Plan, start month and extras, shared by the single and bulk approve dialogs. */
function ApproveFields({
  subscriptions,
  hasPhoto,
  hasEmail,
  canEmail,
}: {
  subscriptions: Subscriptions;
  hasPhoto: boolean;
  hasEmail: boolean;
  canEmail: boolean;
}) {
  return (
    <>
      <fieldset className="space-y-2">
        <legend className="mb-1 text-sm font-semibold">Subscription plan</legend>
        {subscriptions.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No subscriptions yet. Add one under Subscriptions, or approve now and add it later.
          </p>
        ) : (
          <>
            <label className="flex items-center gap-2 text-sm">
              <input type="radio" name="subscription" value="" defaultChecked className="size-4" />
              No plan yet
            </label>
            {subscriptions.map((s) => (
              <label key={s.id} className="flex items-center gap-2 text-sm">
                <input type="radio" name="subscription" value={s.id} className="size-4" />
                {s.name}, {formatMoney(s.amount)} a month
                {s.status === "paused" && <span className="text-muted-foreground">(paused)</span>}
              </label>
            ))}
          </>
        )}
      </fieldset>
      {subscriptions.length > 0 && (
        <Field
          label="First month they pay"
          name="start_month"
          type="month"
          defaultValue={thisMonth()}
          help="For a player joining late in the year, pick the month they start. An earlier month charges every month since then."
        />
      )}
      <fieldset className="space-y-2">
        <legend className="mb-1 text-sm font-semibold">Also</legend>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            name="use_photo"
            defaultChecked={hasPhoto}
            disabled={!hasPhoto}
            className="size-4"
          />
          Use their sign-up photo as the public profile photo
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            name="send_link"
            defaultChecked={hasEmail}
            disabled={!hasEmail}
            className="size-4"
          />
          Create a sign-in link for their player page
          {!hasEmail && <span className="text-muted-foreground">(no email)</span>}
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            name="send_email"
            defaultChecked={hasEmail && canEmail}
            disabled={!hasEmail || !canEmail}
            className="size-4"
          />
          Email them the “Registration approved” message, and their sign-in link 30 seconds later
          {!canEmail && <span className="text-muted-foreground">(needs Notifications access)</span>}
        </label>
      </fieldset>
    </>
  );
}

function ApproveButton({
  player,
  subscriptions,
  approvedTemplateId,
  onLink,
  disabled,
}: {
  player: Player;
  subscriptions: Subscriptions;
  approvedTemplateId: string | null;
  onLink: (link: { email: string; url: string; playerId: string }) => void;
  disabled: boolean;
}) {
  const queryClient = useQueryClient();

  return (
    <FormDialog
      title={`Approve ${player.first_name}`}
      description="They become an active player and appear on the squad page if they have a playing role. Pick their plan and the first month they pay; for someone joining late in the year, choose the month they start."
      submitLabel="Approve"
      trigger={
        <Button disabled={disabled}>
          <Check aria-hidden /> Approve
        </Button>
      }
      onSubmit={async (form) => {
        const options = readApproveForm(form, approvedTemplateId);
        if (typeof options === "string") return options;
        let result;
        try {
          result = await approvePlayer(player, options);
        } catch (e) {
          return e instanceof Error ? e.message : "Couldn't approve.";
        }
        if (result.link && player.email)
          onLink({ email: player.email, url: result.link, playerId: player.id });
        await queryClient.invalidateQueries();
        if (result.problems.length)
          toast.warning(`Approved, but ${result.problems.join(" and ")}.`);
        else toast.success(`${player.first_name} approved`);
        return null;
      }}
    >
      <ApproveFields
        subscriptions={subscriptions}
        hasPhoto={!!player.registration_photo_path}
        hasEmail={!!player.email}
        canEmail={!!approvedTemplateId}
      />
    </FormDialog>
  );
}
