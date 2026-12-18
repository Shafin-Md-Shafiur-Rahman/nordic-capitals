import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Eye, EyeOff, Pencil, Plus, RefreshCw, Trash2 } from "lucide-react";
import { toast } from "sonner";

import {
  Empty,
  Field,
  FormDialog,
  LoadError,
  Loading,
  ModuleOnly,
  PageHeader,
} from "@/components/admin/ui";
import { ContactIcons, MemberPhoto } from "@/components/site/ContactIcons";
import { CroppedPhotoInput } from "@/components/PhotoCropper";
import { PlayerPicker } from "@/components/admin/PlayerPicker";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { describeError, emptyToNull, unwrap } from "@/lib/admin";
import { sortByHierarchy } from "@/lib/management";
import {
  adminManagementQuery,
  removeSiteMedia,
  uploadSiteMedia,
  type AdminManagementMember as ManagementMember,
} from "@/lib/site-content";

export const Route = createFileRoute("/admin/management")({
  component: () => (
    <ModuleOnly module="management">
      <ManagementPage />
    </ModuleOnly>
  ),
});

type LinkablePlayer = {
  id: string;
  first_name: string;
  last_name: string;
  email: string | null;
  phone: string | null;
  whatsapp: string | null;
};

// Approved players, for linking a board member to their player profile.
function useLinkablePlayers() {
  return useQuery({
    queryKey: ["management", "players"],
    queryFn: async () =>
      unwrap(
        await supabase
          .from("players")
          .select("id, first_name, last_name, email, phone, whatsapp")
          .eq("status", "approved")
          .order("first_name")
          .order("last_name"),
      ) as LinkablePlayer[],
  });
}

function ManagementPage() {
  const { data, isPending, error } = useQuery(adminManagementQuery);
  const { data: players = [] } = useLinkablePlayers();
  const playerName = new Map(players.map((p) => [p.id, `${p.first_name} ${p.last_name}`]));

  return (
    <div className="max-w-5xl">
      <PageHeader
        title="Management"
        description="The managing board on the club page. They are listed by role, President first, then vice presidents, team leadership, managers and advisers. The Captain and Vice-captain here are linked to the squad page: change either one and the other follows."
        actions={
          <>
            <SyncButton linkedCount={data?.filter((m) => m.player_id).length ?? 0} />
            <MemberDialog nextOrder={(data?.length ?? 0) + 1} players={players} />
          </>
        }
      />
      <div className="mt-8">
        {isPending ? (
          <Loading />
        ) : error ? (
          <LoadError error={error} />
        ) : data.length === 0 ? (
          <Empty>No management members yet.</Empty>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2">
            {sortByHierarchy(data).map((member) => (
              <li
                key={member.id}
                className="flex gap-4 rounded-xl border border-border bg-card shadow-card p-4"
              >
                <MemberPhoto
                  name={member.name}
                  photo_path={member.photo_path}
                  player_photo_path={member.player_photo_path}
                />
                <div className="min-w-0 flex-1">
                  <p className="text-sm text-muted-foreground">{member.role}</p>
                  <p className="font-semibold text-navy">{member.name}</p>
                  {member.player_id && (
                    <p className="text-sm text-muted-foreground">
                      Linked to player {playerName.get(member.player_id) ?? "(not found)"}
                    </p>
                  )}
                  <ContactIcons {...member} className="mt-2" />
                  <VisibilitySwitches member={member} />
                </div>
                <div className="flex flex-col gap-1">
                  {member.player_id && <SyncButton member={member} />}
                  <MemberDialog member={member} nextOrder={member.sort_order} players={players} />
                  <DeleteButton member={member} />
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function MemberDialog({
  member,
  nextOrder,
  players,
}: {
  member?: ManagementMember;
  nextOrder: number;
  players: LinkablePlayer[];
}) {
  const queryClient = useQueryClient();
  return (
    <FormDialog
      wide
      title={member ? `Edit ${member.name}` : "Add management member"}
      submitLabel={member ? "Save" : "Add"}
      trigger={
        member ? (
          <Button size="sm" variant="ghost" aria-label={`Edit ${member.name}`}>
            <Pencil aria-hidden />
          </Button>
        ) : (
          <Button>
            <Plus aria-hidden /> Add member
          </Button>
        )
      }
      onSubmit={async (form) => {
        const name = emptyToNull(form.get("name"));
        const role = emptyToNull(form.get("role"));
        if (!name || !role) return "Name and role are required.";
        const facebook = emptyToNull(form.get("facebook_url"));
        if (facebook && !/^https:\/\/([a-z0-9-]+\.)*(facebook\.com|fb\.com)\//i.test(facebook))
          return "The Facebook link should start with https://www.facebook.com/";

        let photoPath = member?.photo_path ?? null;
        const file = form.get("photo");
        if (file instanceof File && file.size > 0) {
          try {
            photoPath = await uploadSiteMedia("management", file);
          } catch (e) {
            return e instanceof Error ? e.message : "The photo couldn't be uploaded.";
          }
        }
        if (form.get("remove_photo") === "on") photoPath = null;

        const values = {
          name,
          role,
          facebook_url: facebook,
          email: emptyToNull(form.get("email")),
          phone: emptyToNull(form.get("phone")),
          whatsapp: emptyToNull(form.get("whatsapp")),
          sort_order: Number(form.get("sort_order")) || 0,
          photo_path: photoPath,
          player_id: emptyToNull(form.get("player_id")),
        };
        const { error } = member
          ? await supabase.from("management_members").update(values).eq("id", member.id)
          : await supabase.from("management_members").insert(values);
        if (error) {
          if (photoPath !== member?.photo_path) await removeSiteMedia(photoPath);
          return error.code === "23514"
            ? "Check the email, phone and WhatsApp numbers (digits, spaces and an optional + only)."
            : describeError(error);
        }
        if (member?.photo_path && photoPath !== member.photo_path)
          await removeSiteMedia(member.photo_path);
        await queryClient.invalidateQueries({ queryKey: ["site"] });
        toast.success(member ? "Saved" : "Member added");
        return null;
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Name" name="name" required maxLength={100} defaultValue={member?.name} />
        <Field
          label="Role"
          name="role"
          required
          maxLength={100}
          help="e.g. President, Club Manager"
          defaultValue={member?.role}
        />
        <Field
          label="Facebook"
          name="facebook_url"
          type="url"
          placeholder="https://www.facebook.com/…"
          defaultValue={member?.facebook_url ?? ""}
        />
        <Field label="Email" name="email" type="email" defaultValue={member?.email ?? ""} />
        <Field
          label="Phone"
          name="phone"
          type="tel"
          help="With country code, e.g. +358 40 123 4567"
          defaultValue={member?.phone ?? ""}
        />
        <Field label="WhatsApp" name="whatsapp" type="tel" defaultValue={member?.whatsapp ?? ""} />
        <PlayerPicker
          label="Linked player"
          name="player_id"
          players={players}
          defaultValue={member?.player_id ?? ""}
          noneLabel="Not a player"
          onChange={(_id, input) => fillFromPlayer(input, players)}
          help="One player can hold several roles: add one entry per role and link each to them. Fills in their name and contact details from the player profile; check them before saving, as they're shown publicly. Their profile photo is used if you don't add one here, and later changes to their photo and contact details follow automatically."
        />
        <Field
          label="Order"
          name="sort_order"
          type="number"
          min={0}
          help="Orders people with the same kind of role. Lower numbers come first."
          defaultValue={member?.sort_order ?? nextOrder}
        />
        <div className="space-y-2">
          <div className="space-y-1.5">
            <Label htmlFor="member-photo" className="text-sm font-semibold">
              Photo
            </Label>
            <CroppedPhotoInput id="member-photo" name="photo" className="field-control py-2" />
            <p className="text-xs text-muted-foreground">
              You choose the square that's shown. Leave empty to use the linked player's photo.
            </p>
          </div>
          {member?.photo_path && (
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="remove_photo" className="size-4" /> Remove current photo
            </label>
          )}
        </div>
      </div>
      <p className="text-sm text-muted-foreground">
        Contact details you add here are shown publicly on the website.
      </p>
    </FormDialog>
  );
}

/**
 * When a player is chosen, copy their name and contact details into the form.
 * Empty player fields leave what's already typed.
 */
function fillFromPlayer(input: HTMLInputElement, players: LinkablePlayer[]) {
  const player = players.find((p) => p.id === input.value);
  const form = input.form;
  if (!player || !form) return;
  const set = (name: string, value: string | null) => {
    const input = form.elements.namedItem(name);
    if (input instanceof HTMLInputElement && value) input.value = value;
  };
  set("name", `${player.first_name} ${player.last_name}`.trim());
  set("email", player.email);
  set("phone", player.phone);
  set("whatsapp", player.whatsapp ?? player.phone);
}

type SyncResult = { updated: number; fields: string[] };

/**
 * Copies name, photo, email, phone and WhatsApp from linked player profiles,
 * replacing what was typed here. With `member`, just that one person.
 */
function SyncButton({
  member,
  linkedCount = 0,
}: {
  member?: ManagementMember;
  linkedCount?: number;
}) {
  const queryClient = useQueryClient();
  const [pending, setPending] = useState(false);

  async function sync() {
    const who = member ? member.name : `all ${linkedCount} linked members`;
    if (
      !window.confirm(
        `Update ${who} from their player profile? Name, photo, email, phone and WhatsApp typed here are replaced by what's in the profile.`,
      )
    )
      return;
    setPending(true);
    const { data, error } = await supabase.rpc(
      "sync_management_from_players",
      member ? { p_member_id: member.id } : {},
    );
    setPending(false);
    if (error) return toast.error(describeError(error));
    const result = data as unknown as SyncResult;
    await queryClient.invalidateQueries({ queryKey: ["site"] });
    toast.success(
      result.updated === 0
        ? "Already up to date"
        : `${result.updated} ${result.updated === 1 ? "member" : "members"} updated: ${result.fields.join(", ")}`,
    );
  }

  if (member)
    return (
      <Button
        size="sm"
        variant="ghost"
        aria-label={`Sync ${member.name} from player profile`}
        title="Sync from player profile"
        disabled={pending}
        onClick={sync}
      >
        <RefreshCw className={pending ? "animate-spin" : undefined} aria-hidden />
      </Button>
    );
  return (
    <Button variant="secondary" disabled={pending || linkedCount === 0} onClick={sync}>
      <RefreshCw className={pending ? "animate-spin" : undefined} aria-hidden /> Sync from player
      profiles
    </Button>
  );
}

const visibilityFields = [
  { key: "hide_photo", label: "Photo" },
  { key: "hide_email", label: "Email" },
  { key: "hide_phone", label: "Phone" },
  { key: "hide_whatsapp", label: "WhatsApp" },
  { key: "hide_facebook", label: "Facebook" },
] as const;

/** Show or hide each detail on the public club page. Saves straight away. */
function VisibilitySwitches({ member }: { member: ManagementMember }) {
  const queryClient = useQueryClient();
  const hiddenCount = visibilityFields.filter((f) => member[f.key]).length;

  async function toggle(key: (typeof visibilityFields)[number]["key"], label: string) {
    const hide = !member[key];
    const { error } = await supabase
      .from("management_members")
      .update({ [key]: hide } as Partial<Record<typeof key, boolean>>)
      .eq("id", member.id);
    if (error) return toast.error(describeError(error));
    await queryClient.invalidateQueries({ queryKey: ["site"] });
    toast.success(`${label} ${hide ? "hidden on" : "shown on"} the website`);
  }

  return (
    <div className="mt-3">
      <p className="text-xs font-semibold text-muted-foreground">
        On the website
        {hiddenCount > 0 && (
          <span className="ml-2 rounded bg-amber-100 px-1.5 py-0.5 text-amber-800">
            {hiddenCount} hidden
          </span>
        )}
      </p>
      <div className="mt-1.5 flex flex-wrap gap-1.5">
        {visibilityFields.map(({ key, label }) => {
          const hidden = member[key];
          return (
            <button
              key={key}
              type="button"
              onClick={() => toggle(key, label)}
              aria-pressed={!hidden}
              title={hidden ? `${label} is hidden. Click to show it.` : `Click to hide ${label}.`}
              className={
                hidden
                  ? "inline-flex items-center gap-1 rounded-full border border-border bg-secondary px-2 py-0.5 text-xs text-muted-foreground line-through"
                  : "inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-xs text-emerald-800"
              }
            >
              {hidden ? (
                <EyeOff className="size-3" aria-hidden />
              ) : (
                <Eye className="size-3" aria-hidden />
              )}
              {label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function DeleteButton({ member }: { member: ManagementMember }) {
  const queryClient = useQueryClient();
  return (
    <Button
      size="sm"
      variant="ghost"
      className="text-destructive"
      aria-label={`Remove ${member.name}`}
      onClick={async () => {
        if (!window.confirm(`Remove ${member.name} from the management list?`)) return;
        const { error } = await supabase.from("management_members").delete().eq("id", member.id);
        if (error) return toast.error(describeError(error));
        await removeSiteMedia(member.photo_path);
        await queryClient.invalidateQueries({ queryKey: ["site"] });
        toast.success("Removed");
      }}
    >
      <Trash2 aria-hidden />
    </Button>
  );
}
