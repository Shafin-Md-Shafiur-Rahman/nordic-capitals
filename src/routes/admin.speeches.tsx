import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Crown, Quote } from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";

import {
  Field,
  LoadError,
  Loading,
  ModuleOnly,
  PageHeader,
  SelectField,
  TextAreaField,
} from "@/components/admin/ui";
import { CroppedPhotoInput } from "@/components/PhotoCropper";
import { MemberPhoto } from "@/components/site/ContactIcons";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { describeError, emptyToNull } from "@/lib/admin";
import {
  findPresident,
  managementQuery,
  removeSiteMedia,
  siteMediaUrl,
  speechesQuery,
  uploadSiteMedia,
  type ManagementMember,
  type PublicSpeech,
} from "@/lib/site-content";

export const Route = createFileRoute("/admin/speeches")({
  component: () => (
    <ModuleOnly module="management">
      <SpeechesPage />
    </ModuleOnly>
  ),
});

const SPEECH_MAX = 1500;
/** "Someone else": a person who isn't in Management, by typed name. */
const OTHER = "__other";

function SpeechesPage() {
  const speeches = useQuery(speechesQuery);
  const members = useQuery(managementQuery);
  if (speeches.isPending || members.isPending) return <Loading />;
  if (speeches.error || members.error) return <LoadError error={speeches.error ?? members.error} />;

  const president = findPresident(members.data);
  const bySlot = new Map(speeches.data.map((s) => [s.slot, s]));

  return (
    <div className="max-w-5xl">
      <PageHeader
        title="Public speech"
        description="Speeches on the home page: the President's first, in the big card, then up to three more people in one row. A card shows only when it has a person and a speech."
      />
      <div className="mt-8 space-y-6">
        {bySlot.get(1) && (
          <SpeechForm slot={bySlot.get(1)!} members={members.data} president={president} />
        )}
        <div className="grid gap-6 lg:grid-cols-3">
          {[2, 3, 4].map((n) =>
            bySlot.get(n) ? (
              <SpeechForm
                key={n}
                slot={bySlot.get(n)!}
                members={members.data}
                president={president}
              />
            ) : null,
          )}
        </div>
      </div>
    </div>
  );
}

function SpeechForm({
  slot,
  members,
  president,
}: {
  slot: PublicSpeech;
  members: ManagementMember[];
  president: ManagementMember | null;
}) {
  const queryClient = useQueryClient();
  const fixed = slot.slot === 1;
  const [memberId, setMemberId] = useState(
    slot.management_member_id ?? (slot.person_name ? OTHER : ""),
  );
  const [speech, setSpeech] = useState(slot.speech ?? "");
  const [pending, setPending] = useState(false);
  const member = fixed ? president : (members.find((m) => m.id === memberId) ?? null);
  const other = !fixed && memberId === OTHER;
  const picture = siteMediaUrl(slot.photo_path);
  const id = `speech-${slot.slot}`;

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setPending(true);
    let photoPath = slot.photo_path;
    const file = form.get("photo");
    if (file instanceof File && file.size > 0) {
      try {
        photoPath = await uploadSiteMedia("speeches", file);
      } catch (e) {
        setPending(false);
        return toast.error(e instanceof Error ? e.message : "The picture couldn't be uploaded.");
      }
    }
    if (form.get("remove_photo") === "on") photoPath = null;
    const personName = other ? emptyToNull(form.get("person_name")) : null;
    if (other && !personName) {
      setPending(false);
      return toast.error("Type the person's name.");
    }
    const { error } = await supabase
      .from("public_speeches")
      .update({
        management_member_id: fixed || other ? null : emptyToNull(memberId),
        person_name: personName,
        designation: emptyToNull(form.get("designation")),
        speech: emptyToNull(speech),
        photo_path: photoPath,
      })
      .eq("slot", slot.slot);
    setPending(false);
    if (error) {
      if (photoPath !== slot.photo_path) await removeSiteMedia(photoPath);
      return toast.error(describeError(error));
    }
    if (slot.photo_path && photoPath !== slot.photo_path) await removeSiteMedia(slot.photo_path);
    await queryClient.invalidateQueries({ queryKey: ["site"] });
    toast.success("Saved. It shows on the home page.");
  }

  return (
    <form
      onSubmit={save}
      className={
        fixed
          ? "rounded-2xl border border-t-4 border-border border-t-gold bg-card p-6 shadow-card"
          : "flex flex-col rounded-2xl border border-border bg-card p-5 shadow-card"
      }
    >
      <div className="flex items-center gap-2">
        {fixed ? (
          <Crown className="size-5 text-gold" aria-hidden />
        ) : (
          <Quote className="size-5 text-muted-foreground" aria-hidden />
        )}
        <h2 className="font-display text-lg font-semibold text-navy">
          {fixed ? "President's speech" : `Speech ${slot.slot - 1}`}
        </h2>
        {fixed && <span className="text-xs text-muted-foreground">The big card on top</span>}
      </div>

      <div className={fixed ? "mt-5 grid gap-6 md:grid-cols-[16rem_1fr]" : "mt-4 space-y-4"}>
        <div className="space-y-4">
          {fixed ? (
            <div className="space-y-1.5">
              <p className="text-sm font-semibold">Person</p>
              {president ? (
                <div className="flex items-center gap-3 rounded-lg bg-secondary/60 p-3">
                  <MemberPhoto {...president} className="size-12 text-lg" />
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-navy">{president.name}</p>
                    <p className="text-xs text-muted-foreground">Always the President</p>
                  </div>
                </div>
              ) : (
                <p className="rounded-lg bg-amber-50 p-3 text-sm">
                  There's no one with the role “President” in{" "}
                  <Link to="/admin/management" className="underline">
                    Management
                  </Link>
                  , so this card doesn't show.
                </p>
              )}
            </div>
          ) : (
            <SelectField
              id={`${id}-member`}
              label="Person"
              name="member"
              value={memberId}
              onChange={(e) => setMemberId(e.target.value)}
              help="From Management. Leave empty to hide this card."
            >
              <option value="">Nobody (hidden)</option>
              <optgroup label="Management">
                {members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} · {m.role}
                  </option>
                ))}
              </optgroup>
              <option value={OTHER}>Someone else (type a name)…</option>
            </SelectField>
          )}
          {other && (
            <Field
              id={`${id}-person-name`}
              label="Name"
              name="person_name"
              required
              maxLength={100}
              defaultValue={slot.person_name ?? ""}
              placeholder="e.g. Guest speaker's name"
            />
          )}

          <Field
            id={`${id}-designation`}
            label="Designation"
            name="designation"
            maxLength={100}
            defaultValue={slot.designation ?? ""}
            placeholder={member?.role ?? "e.g. Vice President"}
            required={other}
            help={
              member
                ? `Leave empty to use “${member.role}”.`
                : other
                  ? "e.g. Sponsor, Coach, Guest"
                  : undefined
            }
          />

          <div className="space-y-1.5">
            <Label htmlFor={`${id}-photo`} className="text-sm font-semibold">
              Picture
            </Label>
            <div className="flex items-center gap-3">
              {picture ? (
                <img src={picture} alt="" className="size-12 rounded-full object-cover" />
              ) : member ? (
                <MemberPhoto {...member} className="size-12 text-lg" />
              ) : null}
              <p className="text-xs text-muted-foreground">
                {picture
                  ? "A picture just for this speech."
                  : other
                    ? "Upload their picture. Without one, their initials show."
                    : "Their Management photo, or player photo. Upload one to use another."}
              </p>
            </div>
            <CroppedPhotoInput id={`${id}-photo`} name="photo" />
            {picture && (
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" name="remove_photo" className="size-4" />
                {other ? "Remove the picture" : "Use their Management photo instead"}
              </label>
            )}
          </div>
        </div>

        <div className={fixed ? "flex flex-col" : "flex flex-1 flex-col"}>
          <TextAreaField
            id={`${id}-speech`}
            label="Speech"
            name="speech"
            rows={fixed ? 10 : 7}
            maxLength={SPEECH_MAX}
            value={speech}
            onChange={(e) => setSpeech(e.target.value)}
            placeholder={
              fixed ? "A message to players, members and supporters…" : "A few words from them…"
            }
          />
          <p className="mt-1 text-right text-xs text-muted-foreground">
            {speech.length} / {SPEECH_MAX}
          </p>
          <div className="mt-auto pt-3">
            <Button type="submit" disabled={pending}>
              {pending ? "Saving…" : "Save"}
            </Button>
          </div>
        </div>
      </div>
    </form>
  );
}
