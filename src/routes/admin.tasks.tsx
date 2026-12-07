import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { useMemo, useState, type ReactNode } from "react";
import { toast } from "sonner";

import {
  Empty,
  Field,
  FormDialog,
  LoadError,
  Loading,
  ModuleOnly,
  PageHeader,
  SelectField,
  TextAreaField,
} from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import {
  adminTasksQuery,
  DueText,
  ReviewButtons,
  TaskStatusBadge,
  useInvalidateTasks,
  type AdminWorkTask,
  type TaskStatus,
} from "@/components/work-tasks";
import { supabase } from "@/integrations/supabase/client";
import { describeError, formatDate, unwrap } from "@/lib/admin";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/admin/tasks")({
  component: () => (
    <ModuleOnly module="tasks">
      <TasksPage />
    </ModuleOnly>
  ),
});

type Filter = "active" | TaskStatus | "all";
const filters: [Filter, string][] = [
  ["active", "Open"],
  ["done", "Waiting for review"],
  ["received", "Received"],
  ["finished", "Finished"],
  ["all", "All"],
];

type Assignees = {
  players: { id: string; name: string }[];
  management: { id: string; label: string; player_id: string | null }[];
};

function useAssignees() {
  return useQuery({
    queryKey: ["work-task-assignees"],
    queryFn: async (): Promise<Assignees> => {
      const [players, management] = await Promise.all([
        supabase
          .from("players")
          .select("id, first_name, last_name")
          .eq("is_active", true)
          .neq("status", "pending")
          .order("first_name"),
        supabase.from("management_members").select("id, name, role, player_id").order("sort_order"),
      ]);
      return {
        players: unwrap(players).map((p) => ({
          id: p.id,
          name: `${p.first_name} ${p.last_name}`,
        })),
        management: unwrap(management).map((m) => ({
          id: m.id,
          label: `${m.name} · ${m.role}`,
          player_id: m.player_id,
        })),
      };
    },
  });
}

function TasksPage() {
  const [filter, setFilter] = useState<Filter>("active");
  const { data, isPending, error } = useQuery(adminTasksQuery);
  const counts = useMemo(() => {
    const c: Record<Filter, number> = {
      active: 0,
      open: 0,
      done: 0,
      received: 0,
      finished: 0,
      all: 0,
    };
    for (const t of data ?? []) {
      c[t.status]++;
      c.all++;
      if (t.status === "open" || t.status === "done") c.active++;
    }
    return c;
  }, [data]);
  const shown = (data ?? []).filter((t) =>
    filter === "all"
      ? true
      : filter === "active"
        ? t.status === "open" || t.status === "done"
        : t.status === filter,
  );

  return (
    <div className="max-w-5xl">
      <PageHeader
        title="Work to do"
        description="Give work to a player or a management member. It shows on their player page; when they mark it done, it comes back here and on the dashboard for you to mark received or finished."
        actions={
          <TaskDialog
            trigger={
              <Button>
                <Plus aria-hidden /> New task
              </Button>
            }
          />
        }
      />

      <div className="mt-6 flex flex-wrap gap-1 rounded-lg border border-border bg-card p-1 sm:w-fit">
        {filters.map(([f, label]) => (
          <button
            key={f}
            type="button"
            onClick={() => setFilter(f)}
            className={cn(
              "rounded-md px-3 py-1.5 text-sm font-medium transition-colors",
              filter === f ? "bg-navy text-white" : "text-muted-foreground hover:text-navy",
            )}
          >
            {label}
            {counts[f] > 0 && <span className="ml-1 opacity-70">({counts[f]})</span>}
          </button>
        ))}
      </div>

      <div className="mt-6">
        {isPending ? (
          <Loading />
        ) : error ? (
          <LoadError error={error} />
        ) : shown.length === 0 ? (
          <Empty>
            {data?.length ? "No tasks here." : "No tasks yet. Use New task to give someone work."}
          </Empty>
        ) : (
          <ul className="grid gap-4 md:grid-cols-2">
            {shown.map((t) => (
              <TaskItem key={t.id} task={t} />
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function TaskItem({ task: t }: { task: AdminWorkTask }) {
  const invalidate = useInvalidateTasks();

  async function remove() {
    if (!window.confirm(`Delete the task "${t.title}"?`)) return;
    const { error } = await supabase.from("work_tasks").delete().eq("id", t.id);
    if (error) return toast.error(describeError(error));
    toast.success("Task deleted.");
    invalidate();
  }

  return (
    <li
      className={cn(
        "flex flex-col rounded-xl border border-t-4 border-border bg-card shadow-sm",
        t.status === "open" && "border-t-gold",
        t.status === "done" && "border-t-sky-600",
        (t.status === "received" || t.status === "finished") && "border-t-emerald-500",
      )}
    >
      <div className="flex-1 p-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <p className="font-semibold text-navy">{t.title}</p>
          <TaskStatusBadge status={t.status} />
        </div>
        <p className="mt-1 text-sm text-muted-foreground">
          For{" "}
          <span className="font-medium text-navy">
            {t.players ? `${t.players.first_name} ${t.players.last_name}` : "a removed player"}
          </span>
          {t.management_members && ` (${t.management_members.role})`}
        </p>
        {t.description && (
          <p className="mt-2 text-sm leading-relaxed whitespace-pre-wrap">{t.description}</p>
        )}
        <p className="mt-2 flex flex-wrap gap-x-3 text-xs text-muted-foreground">
          <span>Given {formatDate(t.created_at.slice(0, 10))}</span>
          <DueText task={t} />
        </p>
        {t.status !== "open" && (
          <div className="mt-3 rounded-lg border border-border bg-secondary/50 px-3 py-2 text-sm">
            <p className="text-xs font-semibold text-muted-foreground">
              Marked done{t.done_at && ` ${formatDate(t.done_at.slice(0, 10))}`}
            </p>
            <p className="mt-0.5 whitespace-pre-wrap">{t.done_note || "No note."}</p>
          </div>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2 border-t border-border bg-secondary/40 px-4 py-3">
        <ReviewButtons task={t} />
        <div className="ml-auto flex gap-1">
          <TaskDialog
            task={t}
            trigger={
              <Button variant="ghost" size="icon" aria-label={`Edit ${t.title}`}>
                <Pencil aria-hidden />
              </Button>
            }
          />
          <Button
            variant="ghost"
            size="icon"
            className="text-ball hover:text-ball"
            aria-label={`Delete ${t.title}`}
            onClick={remove}
          >
            <Trash2 aria-hidden />
          </Button>
        </div>
      </div>
    </li>
  );
}

function TaskDialog({ task, trigger }: { task?: AdminWorkTask; trigger: ReactNode }) {
  const invalidate = useInvalidateTasks();
  const { data: people } = useAssignees();
  const current = task
    ? task.management_member_id
      ? `m:${task.management_member_id}`
      : `p:${task.assignee_player_id}`
    : "";

  return (
    <FormDialog
      trigger={trigger}
      title={task ? "Edit task" : "New task"}
      description="The person sees it on their player page and can mark it done with a note."
      submitLabel={task ? "Save" : "Give task"}
      wide
      onSubmit={async (form) => {
        const title = String(form.get("title") ?? "").trim();
        const description = String(form.get("description") ?? "").trim();
        const who = String(form.get("assignee") ?? "");
        const due = String(form.get("due_date") ?? "");
        if (!title) return "Give the task a title.";
        let playerId: string | null = null;
        let managementId: string | null = null;
        if (who.startsWith("p:")) playerId = who.slice(2);
        else if (who.startsWith("m:")) {
          managementId = who.slice(2);
          playerId = people?.management.find((m) => m.id === managementId)?.player_id ?? null;
          if (!playerId)
            return "That management member isn't linked to a player profile, so they can't see tasks. Link them under Management first.";
        }
        if (!playerId) return "Choose who the task is for.";
        const values = {
          title,
          description: description || null,
          assignee_player_id: playerId,
          management_member_id: managementId,
          due_date: due || null,
        };
        const { error } = task
          ? await supabase.from("work_tasks").update(values).eq("id", task.id)
          : await supabase.from("work_tasks").insert(values);
        if (error) return describeError(error);
        toast.success(task ? "Task saved." : "Task given.");
        invalidate();
        return null;
      }}
    >
      <Field label="Title" name="title" required maxLength={200} defaultValue={task?.title} />
      <TextAreaField
        label="Description"
        name="description"
        rows={5}
        maxLength={5000}
        defaultValue={task?.description ?? ""}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField
          key={people ? "ready" : "loading"}
          label="For"
          name="assignee"
          required
          defaultValue={current}
        >
          <option value="" disabled>
            {people ? "Choose a person" : "Loading…"}
          </option>
          {people && people.management.length > 0 && (
            <optgroup label="Management">
              {people.management.map((m) => (
                <option key={m.id} value={`m:${m.id}`} disabled={!m.player_id}>
                  {m.label}
                  {m.player_id ? "" : " (no player profile)"}
                </option>
              ))}
            </optgroup>
          )}
          {people && (
            <optgroup label="Players">
              {people.players.map((p) => (
                <option key={p.id} value={`p:${p.id}`}>
                  {p.name}
                </option>
              ))}
            </optgroup>
          )}
        </SelectField>
        <Field
          label="Due date (optional)"
          name="due_date"
          type="date"
          defaultValue={task?.due_date ?? ""}
        />
      </div>
    </FormDialog>
  );
}
