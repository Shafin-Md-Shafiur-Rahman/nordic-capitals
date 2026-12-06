import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { MapPin, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";

import {
  Badge,
  Empty,
  Field,
  FormDialog,
  LoadError,
  Loading,
  ModuleOnly,
  PageHeader,
  SectionTitle,
  SelectField,
  TextAreaField,
} from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import type { Enums } from "@/integrations/supabase/types";
import { describeError, emptyToNull } from "@/lib/admin";
import { allEventsQuery, formatEventWhen, helsinkiToday, type ClubEvent } from "@/lib/site-content";

export const Route = createFileRoute("/admin/events")({
  component: () => (
    <ModuleOnly module="matches">
      <EventsPage />
    </ModuleOnly>
  ),
});

const kindLabels: Record<Enums<"event_kind">, string> = {
  match: "Match",
  tournament: "Tournament",
};

function EventsPage() {
  const { data, isPending, error } = useQuery(allEventsQuery);
  const today = helsinkiToday();
  const upcoming = data?.filter((e) => (e.ends_on ?? e.starts_on) >= today) ?? [];
  const past = (data?.filter((e) => (e.ends_on ?? e.starts_on) < today) ?? []).reverse();

  return (
    <div className="max-w-4xl">
      <PageHeader
        title="Matches"
        description="Matches and tournaments. Every match is in the players' Matches tab; ones marked “Show on the public website” are also on the Fixtures and home pages."
        actions={<EventDialog />}
      />
      {isPending ? (
        <Loading />
      ) : error ? (
        <LoadError error={error} />
      ) : (
        <>
          <SectionTitle>Upcoming</SectionTitle>
          {upcoming.length === 0 ? (
            <Empty>Nothing coming up. Add the next match.</Empty>
          ) : (
            <EventList events={upcoming} />
          )}
          {past.length > 0 && (
            <>
              <SectionTitle>Past</SectionTitle>
              <EventList events={past} />
            </>
          )}
        </>
      )}
    </div>
  );
}

function EventList({ events }: { events: ClubEvent[] }) {
  return (
    <ul className="space-y-3">
      {events.map((event) => (
        <li
          key={event.id}
          className="flex gap-4 rounded-xl border border-border bg-card shadow-card p-4"
        >
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={event.kind === "tournament" ? "warn" : "neutral"}>
                {kindLabels[event.kind]}
              </Badge>
              {event.is_public ? (
                <Badge tone="good">On website</Badge>
              ) : (
                <Badge>Players only</Badge>
              )}
              <span className="text-sm text-muted-foreground">{formatEventWhen(event)}</span>
            </div>
            <p className="mt-1 text-lg font-semibold text-navy">{event.name}</p>
            {event.location && (
              <p className="mt-1 flex items-center gap-1 text-sm">
                <MapPin className="size-4 shrink-0" aria-hidden />
                {event.map_url ? (
                  <a
                    href={event.map_url}
                    target="_blank"
                    rel="noreferrer"
                    className="underline underline-offset-4"
                  >
                    {event.location}
                  </a>
                ) : (
                  event.location
                )}
              </p>
            )}
            {event.notes && <p className="mt-1 text-sm text-muted-foreground">{event.notes}</p>}
          </div>
          <div className="flex flex-col gap-1">
            <EventDialog event={event} />
            <DeleteButton event={event} />
          </div>
        </li>
      ))}
    </ul>
  );
}

function EventDialog({ event }: { event?: ClubEvent }) {
  const queryClient = useQueryClient();
  return (
    <FormDialog
      wide
      title={event ? "Edit match" : "Add match or tournament"}
      submitLabel={event ? "Save" : "Add"}
      trigger={
        event ? (
          <Button size="sm" variant="ghost" aria-label={`Edit ${event.name}`}>
            <Pencil aria-hidden />
          </Button>
        ) : (
          <Button>
            <Plus aria-hidden /> Add match
          </Button>
        )
      }
      onSubmit={async (form) => {
        const name = emptyToNull(form.get("name"));
        const startsOn = emptyToNull(form.get("starts_on"));
        if (!name || !startsOn) return "Name and date are required.";
        const endsOn = emptyToNull(form.get("ends_on"));
        if (endsOn && endsOn < startsOn) return "The end date is before the start date.";
        const mapUrl = emptyToNull(form.get("map_url"));
        if (mapUrl && !mapUrl.startsWith("https://"))
          return "The map link should start with https://";

        const values = {
          kind: String(form.get("kind")) as Enums<"event_kind">,
          name,
          starts_on: startsOn,
          ends_on: endsOn,
          start_time: emptyToNull(form.get("start_time")),
          location: emptyToNull(form.get("location")),
          map_url: mapUrl,
          notes: emptyToNull(form.get("notes")),
          is_public: form.get("is_public") === "on",
        };
        const { error } = event
          ? await supabase.from("events").update(values).eq("id", event.id)
          : await supabase.from("events").insert(values);
        if (error) return describeError(error);
        await queryClient.invalidateQueries({ queryKey: ["site"] });
        toast.success(event ? "Saved" : "Added");
        return null;
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField label="Type" name="kind" defaultValue={event?.kind ?? "match"}>
          <option value="match">Match</option>
          <option value="tournament">Tournament</option>
        </SelectField>
        <Field
          label="Name"
          name="name"
          required
          maxLength={150}
          help="e.g. vs Helsinki Fighters, or Finn-Bangla Cup 2027"
          defaultValue={event?.name}
        />
        <Field label="Date" name="starts_on" type="date" required defaultValue={event?.starts_on} />
        <Field
          label="End date (optional)"
          name="ends_on"
          type="date"
          help="For tournaments over several days."
          defaultValue={event?.ends_on ?? ""}
        />
        <Field
          label="Start time (optional)"
          name="start_time"
          type="time"
          defaultValue={event?.start_time?.slice(0, 5) ?? ""}
        />
        <Field
          label="Location"
          name="location"
          maxLength={200}
          defaultValue={event?.location ?? ""}
        />
        <Field
          label="Map link"
          name="map_url"
          type="url"
          placeholder="https://maps.app.goo.gl/…"
          help="Paste the share link from Google Maps."
          className="sm:col-span-2"
          defaultValue={event?.map_url ?? ""}
        />
        <TextAreaField
          label="Notes (optional)"
          name="notes"
          maxLength={500}
          className="sm:col-span-2"
          defaultValue={event?.notes ?? ""}
        />
        <label className="flex items-start gap-3 rounded-lg border border-border bg-secondary/50 p-3 sm:col-span-2">
          <input
            type="checkbox"
            name="is_public"
            defaultChecked={event?.is_public ?? true}
            className="mt-0.5 size-4 accent-primary"
          />
          <span>
            <span className="block text-sm font-semibold">Show on the public website</span>
            <span className="block text-xs text-muted-foreground">
              Ticked: on the Fixtures and home pages and in the players&apos; Matches tab. Not
              ticked: only players see it, in their Matches tab.
            </span>
          </span>
        </label>
      </div>
    </FormDialog>
  );
}

function DeleteButton({ event }: { event: ClubEvent }) {
  const queryClient = useQueryClient();
  return (
    <Button
      size="sm"
      variant="ghost"
      className="text-destructive"
      aria-label={`Delete ${event.name}`}
      onClick={async () => {
        if (!window.confirm(`Delete "${event.name}"?`)) return;
        const { error } = await supabase.from("events").delete().eq("id", event.id);
        if (error) return toast.error(describeError(error));
        await queryClient.invalidateQueries({ queryKey: ["site"] });
        toast.success("Deleted");
      }}
    >
      <Trash2 aria-hidden />
    </Button>
  );
}
