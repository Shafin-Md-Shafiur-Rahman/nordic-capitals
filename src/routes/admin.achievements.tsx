import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { Pencil, Plus, Star, Trash2 } from "lucide-react";
import { useState } from "react";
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
} from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { describeError, emptyToNull, today } from "@/lib/admin";
import { tournamentsQuery, tournamentValues } from "@/lib/performance";
import { achievementsQuery, type Achievement } from "@/lib/site-content";

export const Route = createFileRoute("/admin/achievements")({
  component: () => (
    <ModuleOnly module="achievements">
      <AchievementsPage />
    </ModuleOnly>
  ),
});

function AchievementsPage() {
  const { data, isPending, error } = useQuery(achievementsQuery);

  return (
    <div className="max-w-4xl">
      <PageHeader
        title="Achievements"
        description="Titles and placings, shown on the Matches page. Mark one as the best: it appears as “Best finish” on the home page."
        actions={<AchievementDialog />}
      />
      <div className="mt-8">
        {isPending ? (
          <Loading />
        ) : error ? (
          <LoadError error={error} />
        ) : data.length === 0 ? (
          <Empty>No achievements yet.</Empty>
        ) : (
          <ul className="divide-y divide-border rounded-md border border-border bg-card">
            {data.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center gap-4 p-4">
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                    {a.season ?? a.achieved_on.slice(0, 4)}
                    {a.is_best && <Badge tone="good">Best finish on the home page</Badge>}
                  </p>
                  <p className="font-semibold text-navy">
                    {a.title}, {a.competition}
                  </p>
                  {a.notes && <p className="text-sm text-muted-foreground">{a.notes}</p>}
                </div>
                <div className="flex flex-wrap gap-1">
                  {!a.is_best && <MarkBestButton achievement={a} />}
                  <AchievementDialog achievement={a} />
                  <DeleteButton achievement={a} />
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function MarkBestButton({ achievement }: { achievement: Achievement }) {
  const queryClient = useQueryClient();
  return (
    <Button
      size="sm"
      variant="secondary"
      onClick={async () => {
        const { error } = await supabase.rpc("set_best_achievement", {
          p_achievement_id: achievement.id,
        });
        if (error) return toast.error(describeError(error));
        await queryClient.invalidateQueries({ queryKey: ["site"] });
        toast.success("Now shown as the best finish");
      }}
    >
      <Star aria-hidden /> Mark as best
    </Button>
  );
}

function AchievementDialog({ achievement }: { achievement?: Achievement }) {
  const queryClient = useQueryClient();
  return (
    <FormDialog
      title={achievement ? "Edit achievement" : "Add achievement"}
      submitLabel={achievement ? "Save" : "Add"}
      trigger={
        achievement ? (
          <Button size="sm" variant="ghost" aria-label={`Edit ${achievement.competition}`}>
            <Pencil aria-hidden /> Edit
          </Button>
        ) : (
          <Button>
            <Plus aria-hidden /> Add achievement
          </Button>
        )
      }
      onSubmit={async (form) => {
        const title = emptyToNull(form.get("title"));
        let competition = emptyToNull(form.get("competition"));
        if (form.get("competition_choice") === NEW) {
          // A tournament that isn't in the list yet: add it there first.
          const v = tournamentValues(
            String(form.get("new_tournament") ?? ""),
            String(form.get("t_start") ?? ""),
            String(form.get("t_end") ?? ""),
            String(form.get("t_link") ?? ""),
          );
          if ("error" in v) return v.error ?? null;
          const { error: tError } = await supabase.from("cricket_tournaments").insert(v.values);
          if (tError && tError.code !== "23505") return describeError(tError);
          competition = v.values.name;
          void queryClient.invalidateQueries({ queryKey: ["cricket"] });
        }
        const achievedOn = String(form.get("achieved_on") ?? "");
        if (!title || !competition) return "Add the placing and choose the tournament.";
        if (!/^\d{4}-\d{2}-\d{2}$/.test(achievedOn)) return "Pick the date.";
        const values = {
          title,
          competition,
          season: emptyToNull(form.get("season")),
          achieved_on: achievedOn,
          notes: emptyToNull(form.get("notes")),
        };
        const { data, error } = achievement
          ? await supabase
              .from("achievements")
              .update(values)
              .eq("id", achievement.id)
              .select("id")
              .single()
          : await supabase.from("achievements").insert(values).select("id").single();
        if (error) return describeError(error);
        if (form.get("is_best") === "on" && !achievement?.is_best) {
          const { error: bestError } = await supabase.rpc("set_best_achievement", {
            p_achievement_id: data.id,
          });
          if (bestError) return describeError(bestError);
        }
        await queryClient.invalidateQueries({ queryKey: ["site"] });
        toast.success(achievement ? "Saved" : "Achievement added");
        return null;
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          label="Placing"
          name="title"
          required
          maxLength={60}
          placeholder="e.g. Champions, Runner-up"
          defaultValue={achievement?.title}
        />
        <Field
          label="Season (shown on the site)"
          name="season"
          maxLength={60}
          placeholder="e.g. Summer 2026"
          defaultValue={achievement?.season ?? ""}
        />
      </div>
      <TournamentChoice current={achievement?.competition} />
      <Field
        label="Date"
        name="achieved_on"
        type="date"
        required
        defaultValue={achievement?.achieved_on ?? today()}
        help="Used to list achievements newest first."
      />
      <Field
        label="Note (optional)"
        name="notes"
        maxLength={300}
        defaultValue={achievement?.notes ?? ""}
      />
      {!achievement?.is_best && (
        <label className="flex items-center gap-2 text-sm font-semibold">
          <input type="checkbox" name="is_best" className="size-4" />
          Show as the best finish on the home page
        </label>
      )}
    </FormDialog>
  );
}

const NEW = "__new";

/** The tournament, picked from the tournament list, or a new one added to it. */
function TournamentChoice({ current }: { current?: string }) {
  const { data: tournaments = [], isPending } = useQuery(tournamentsQuery);
  const known = !current || tournaments.some((t) => t.name === current);
  const [choice, setChoice] = useState<string | null>(null);
  const value =
    choice ?? (isPending ? (current ?? "") : tournaments.length ? (current ?? "") : NEW);

  return (
    <div className="space-y-2">
      <Label htmlFor="a-tournament" className="text-sm font-semibold">
        Tournament
      </Label>
      <select
        id="a-tournament"
        name="competition_choice"
        required
        value={value}
        onChange={(e) => setChoice(e.target.value)}
        className="field-control"
      >
        <option value="" disabled>
          {isPending ? "Loading tournaments…" : "Choose a tournament…"}
        </option>
        {current && !known && (
          <option value={current}>{current} (not in the tournament list)</option>
        )}
        {tournaments.map((t) => (
          <option key={t.name} value={t.name}>
            {t.name}
          </option>
        ))}
        <option value={NEW}>+ New tournament…</option>
      </select>
      {value === NEW ? (
        <div className="grid gap-3 rounded-lg border border-border bg-muted/30 p-3 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <Field
              label="New tournament name"
              name="new_tournament"
              required
              maxLength={150}
              placeholder="e.g. Finn-Bangla Cricket Tournament 2027"
            />
          </div>
          <Field label="Start date (optional)" name="t_start" type="date" />
          <Field label="End date (optional)" name="t_end" type="date" />
          <div className="sm:col-span-2">
            <Field
              label="Tournament link (optional)"
              name="t_link"
              type="url"
              placeholder="https://cricheroes.com/tournament/…"
            />
          </div>
          <p className="text-xs text-muted-foreground sm:col-span-2">
            It's added to the tournament list in Performance too.
          </p>
        </div>
      ) : (
        <input type="hidden" name="competition" value={value} />
      )}
    </div>
  );
}

function DeleteButton({ achievement }: { achievement: Achievement }) {
  const queryClient = useQueryClient();
  return (
    <Button
      size="sm"
      variant="ghost"
      className="text-destructive"
      aria-label={`Delete ${achievement.competition}`}
      onClick={async () => {
        if (!window.confirm(`Delete “${achievement.title}, ${achievement.competition}”?`)) return;
        const { error } = await supabase.from("achievements").delete().eq("id", achievement.id);
        if (error) return toast.error(describeError(error));
        await queryClient.invalidateQueries({ queryKey: ["site"] });
        toast.success("Deleted");
      }}
    >
      <Trash2 aria-hidden />
    </Button>
  );
}
