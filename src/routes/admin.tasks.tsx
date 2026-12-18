import { useQuery } from "@tanstack/react-query";
import { createFileRoute, useRouteContext } from "@tanstack/react-router";
import { Check, Pencil, Plus, Search, Trash2, User, UsersRound, X } from "lucide-react";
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
  TextAreaField,
} from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  adminTasksQuery,
  assigneeName,
  DueText,
  ReviewButtons,
  ReviewTrail,
  ReworkHistory,
  MyWorkToDo,
  TaskStatusBadge,
  TaskTypeBadge,
  useInvalidateTasks,
  ReminderButton,
  type AdminWorkTask,
  type TaskStatus,
} from "@/components/work-tasks";
import { supabase } from "@/integrations/supabase/client";
import { canUse } from "@/lib/account";
import { callFunction, describeError, formatDate, unwrap } from "@/lib/admin";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/admin/tasks")({
  validateSearch: (search: Record<string, unknown>): { view?: "mine" } =>
    search.view === "mine" ? { view: "mine" } : {},
  component: WorkPage,
});

/** Task admins see everyone's work and their own; anyone else linked to a player sees their own. */
function WorkPage() {
  const { account } = useRouteContext({ from: "/admin" });
  const { view } = Route.useSearch();
  const navigate = Route.useNavigate();
  const manage = canUse(account, "tasks");
  if (!manage && !account.playerId)
    return (
      <ModuleOnly module="tasks">
        <TasksPage />
      </ModuleOnly>
    );
  const mine = view === "mine" || !manage;

  return (
    <div className="max-w-5xl">
      {manage && (
        <div className="mb-6 inline-flex gap-1 rounded-lg border border-border bg-card p-1">
          {(
            [
              [false, "Everyone's work"],
              [true, "My work"],
            ] as const
          ).map(([m, label]) => (
            <button
              key={label}
              type="button"
              onClick={() => void navigate({ search: m ? { view: "mine" } : {} })}
              className={cn(
                "rounded-md px-3 py-1.5 text-sm font-medium transition-colors",
                mine === m ? "bg-navy text-white" : "text-muted-foreground hover:text-navy",
              )}
            >
              {label}
            </button>
          ))}
        </div>
      )}
      {mine ? (
        <>
          <PageHeader
            title="My work"
            description="Work given to you, and everything you've done before. Mark it done when it's finished and add a note for the board."
          />
          <div className="mt-6">
            <MyWorkToDo playerId={account.playerId} readOnly={false} heading={false} />
          </div>
        </>
      ) : (
        <TasksPage />
      )}
    </div>
  );
}

type Filter = "active" | TaskStatus | "all";
const filters: [Filter, string][] = [
  ["active", "Open"],
  ["done", "Waiting for review"],
  ["received", "Received"],
  ["finished", "Finished"],
  ["all", "All"],
];

type Person = { player_id: string; management_member_id: string | null; name: string };
type Assignees = { players: Person[]; management: (Person & { role: string })[] };
/** Chosen people: player id → management member id (when chosen as management). */
type Selection = Map<string, string | null>;

function useAssignees() {
  return useQuery({
    queryKey: ["work-task-assignees"],
    queryFn: async (): Promise<Assignees> => {
      const [players, management] = await Promise.all([
        supabase
          .from("players")
          .select("id, first_name, last_name")
          .eq("is_active", true)
          .eq("status", "approved")
          .order("first_name"),
        supabase
          .from("management_members")
          .select("id, name, role, player_id")
          .not("player_id", "is", null)
          .order("sort_order"),
      ]);
      return {
        players: unwrap(players).map((p) => ({
          player_id: p.id,
          management_member_id: null,
          name: `${p.first_name} ${p.last_name}`,
        })),
        management: unwrap(management).map((m) => ({
          player_id: m.player_id!,
          management_member_id: m.id,
          name: m.name,
          role: m.role,
        })),
      };
    },
  });
}

const matches = (text: string, query: string) =>
  text.toLocaleLowerCase("fi").includes(query.trim().toLocaleLowerCase("fi"));

function TasksPage() {
  const [filter, setFilter] = useState<Filter>("active");
  const [search, setSearch] = useState("");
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
  const shown = (data ?? []).filter(
    (t) =>
      (filter === "all"
        ? true
        : filter === "active"
          ? t.status === "open" || t.status === "done"
          : t.status === filter) &&
      (!search.trim() ||
        matches(t.title, search) ||
        t.work_task_assignees.some((a) => matches(assigneeName(a), search))),
  );

  return (
    <div className="max-w-5xl">
      <PageHeader
        title="Work to do"
        description="Give work to one or more players or management members, each on their own or as a group. They get an email and see it on their player page; when it's marked done, it comes back here and on the dashboard. Admins mark it received; only a super admin marks it finished."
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

      <div className="mt-6 flex flex-wrap items-center gap-3">
        <div className="flex flex-wrap gap-1 rounded-lg border border-border bg-card p-1">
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
        <div className="relative min-w-56 flex-1 sm:max-w-xs">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden
          />
          <Input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name or title"
            aria-label="Search tasks by person or title"
            className="pl-9"
          />
        </div>
      </div>

      <div className="mt-6">
        {isPending ? (
          <Loading />
        ) : error ? (
          <LoadError error={error} />
        ) : shown.length === 0 ? (
          <Empty>
            {data?.length ? "No tasks match." : "No tasks yet. Use New task to give someone work."}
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
        t.status === "open" &&
          (t.work_task_reworks.length ? "border-t-orange-500" : "border-t-gold"),
        t.status === "done" && "border-t-sky-600",
        (t.status === "received" || t.status === "finished") && "border-t-emerald-500",
      )}
    >
      <div className="flex-1 p-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <p className="font-semibold text-navy">{t.title}</p>
          <div className="flex flex-wrap gap-1.5">
            <TaskTypeBadge group={t.is_group} />
            <TaskStatusBadge status={t.status} rework={t.work_task_reworks.length > 0} />
          </div>
        </div>
        <p className="mt-1 text-sm text-muted-foreground">
          For{" "}
          <span className="font-medium text-navy">
            {t.work_task_assignees.length
              ? t.work_task_assignees.map(assigneeName).join(", ")
              : "no one (everyone was removed)"}
          </span>
        </p>
        {t.description && (
          <p className="mt-2 text-sm leading-relaxed whitespace-pre-wrap">{t.description}</p>
        )}
        <p className="mt-2 flex flex-wrap gap-x-3 text-xs text-muted-foreground">
          <span>Given {formatDate(t.created_at.slice(0, 10))}</span>
          <DueText task={t} />
        </p>
        <ReworkHistory reworks={t.work_task_reworks} open={t.status === "open"} />
        {t.status !== "open" && (
          <div className="mt-3 rounded-lg border border-border bg-secondary/50 px-3 py-2 text-sm">
            <p className="text-xs font-semibold text-muted-foreground">
              Marked done
              {t.done_by_player &&
                ` by ${t.done_by_player.first_name} ${t.done_by_player.last_name}`}
              {t.done_at && ` on ${formatDate(t.done_at.slice(0, 10))}`}
            </p>
            <p className="mt-0.5 whitespace-pre-wrap">{t.done_note || "No note."}</p>
            <ReviewTrail task={t} />
          </div>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2 border-t border-border bg-secondary/40 px-4 py-3">
        <ReviewButtons task={t} />
        {t.status === "open" && t.work_task_assignees.length > 0 && <ReminderButton task={t} />}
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

function initialSelection(task?: AdminWorkTask): Selection {
  return new Map(
    (task?.work_task_assignees ?? []).map((a) => [a.player_id, a.management_member_id]),
  );
}

function TaskDialog({ task, trigger }: { task?: AdminWorkTask; trigger: ReactNode }) {
  const invalidate = useInvalidateTasks();
  const { data: people } = useAssignees();
  const [selected, setSelected] = useState<Selection>(() => initialSelection(task));
  const [group, setGroup] = useState(task?.is_group ?? false);
  const several = selected.size > 1;

  return (
    <FormDialog
      trigger={trigger}
      title={task ? "Edit task" : "New task"}
      description="The people chosen see it on their player page and can mark it done with a note."
      submitLabel={
        task ? "Save" : several && !group ? `Give ${selected.size} separate tasks` : "Give task"
      }
      wide
      onSubmit={async (form) => {
        const title = String(form.get("title") ?? "").trim();
        const description = String(form.get("description") ?? "").trim();
        const due = String(form.get("due_date") ?? "");
        const notify = form.get("notify") === "on";
        if (!title) return "Give the task a title.";
        if (!selected.size) return "Choose who the task is for.";
        const isGroup = several && group;
        if (task && several && !group)
          return "An individual task is for one person. Choose Group task, or give the others a new task.";

        const values = {
          title,
          description: description || null,
          due_date: due || null,
          is_group: isGroup,
        };
        const rows = [...selected].map(([player_id, management_member_id]) => ({
          player_id,
          management_member_id,
        }));

        let taskIds: string[] = [];
        if (task) {
          const { error } = await supabase.from("work_tasks").update(values).eq("id", task.id);
          if (error) return describeError(error);
          const { error: delError } = await supabase
            .from("work_task_assignees")
            .delete()
            .eq("task_id", task.id);
          if (delError) return describeError(delError);
          const { error: insError } = await supabase
            .from("work_task_assignees")
            .insert(rows.map((r) => ({ ...r, task_id: task.id })));
          if (insError) return describeError(insError);
          taskIds = [task.id];
        } else {
          // A group task is one task for everyone; otherwise one task each.
          const groups = isGroup ? [rows] : rows.map((r) => [r]);
          const { data: created, error } = await supabase
            .from("work_tasks")
            .insert(groups.map(() => values))
            .select("id");
          if (error) return describeError(error);
          taskIds = created.map((c) => c.id);
          const { error: insError } = await supabase
            .from("work_task_assignees")
            .insert(groups.flatMap((g, i) => g.map((r) => ({ ...r, task_id: taskIds[i] }))));
          if (insError) {
            await supabase.from("work_tasks").delete().in("id", taskIds);
            return describeError(insError);
          }
        }
        invalidate();
        if (!task) {
          setSelected(new Map());
          setGroup(false);
        }

        const saved = task
          ? "Task saved."
          : taskIds.length > 1
            ? `${taskIds.length} tasks given.`
            : "Task given.";
        if (!notify) {
          toast.success(saved);
          return null;
        }
        try {
          const result = await callFunction<{
            sent: number;
            skipped: string[];
            failed: { name: string }[];
          }>("send-email", {
            action: "task_assigned",
            taskIds,
            siteUrl: window.location.origin,
          });
          const problems = [
            result.skipped.length && `no email address for ${result.skipped.join(", ")}`,
            result.failed.length && `not sent to ${result.failed.map((f) => f.name).join(", ")}`,
          ].filter(Boolean);
          if (problems.length)
            toast.warning(`${saved} Emailed ${result.sent}; ${problems.join("; ")}.`);
          else toast.success(`${saved} Emailed ${result.sent}.`);
        } catch (e) {
          toast.warning(
            `${saved} But the email wasn't sent: ${e instanceof Error ? e.message : "unknown error"}`,
          );
        }
        return null;
      }}
    >
      <Field label="Title" name="title" required maxLength={200} defaultValue={task?.title} />
      <TextAreaField
        label="Description"
        name="description"
        rows={4}
        maxLength={5000}
        defaultValue={task?.description ?? ""}
      />
      <Field
        label="Due date (optional)"
        name="due_date"
        type="date"
        defaultValue={task?.due_date ?? ""}
        className="sm:max-w-xs"
      />

      <PeoplePicker people={people} selected={selected} onChange={setSelected} />

      {several && (
        <fieldset className="space-y-2">
          <legend className="text-sm font-semibold">Task type</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {[
              {
                value: false,
                icon: User,
                label: "Individual",
                help: task
                  ? "One person per task"
                  : `${selected.size} separate tasks; each person marks their own done`,
              },
              {
                value: true,
                icon: UsersRound,
                label: "Group task",
                help: "One shared task; anyone in the group can mark it done",
              },
            ].map((o) => (
              <label
                key={o.label}
                className={cn(
                  "flex cursor-pointer items-start gap-3 rounded-lg border border-border p-3 transition-colors",
                  group === o.value
                    ? "border-primary bg-primary/5 ring-1 ring-primary"
                    : "hover:bg-muted/40",
                )}
              >
                <input
                  type="radio"
                  name="task_type"
                  className="mt-1"
                  checked={group === o.value}
                  onChange={() => setGroup(o.value)}
                />
                <span>
                  <span className="flex items-center gap-1.5 font-semibold text-navy">
                    <o.icon className="size-4" aria-hidden /> {o.label}
                  </span>
                  <span className="mt-0.5 block text-xs leading-snug text-muted-foreground">
                    {o.help}
                  </span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>
      )}

      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="notify" defaultChecked={!task} className="size-4" />
        {task
          ? "Email everyone on the task about the changes"
          : "Email the task to the people chosen"}
      </label>
    </FormDialog>
  );
}

function PeoplePicker({
  people,
  selected,
  onChange,
}: {
  people: Assignees | undefined;
  selected: Selection;
  onChange: (next: Selection) => void;
}) {
  const [query, setQuery] = useState("");
  const names = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of people?.players ?? []) map.set(p.player_id, p.name);
    for (const m of people?.management ?? []) map.set(m.player_id, m.name);
    return map;
  }, [people]);

  if (!people) return <p className="text-sm text-muted-foreground">Loading people…</p>;

  const management = people.management.filter(
    (m) => matches(m.name, query) || matches(m.role, query),
  );
  const players = people.players.filter((p) => matches(p.name, query));
  const shown = [...management, ...players];

  function toggle(person: Person) {
    const next = new Map(selected);
    const current = next.get(person.player_id);
    const isOn =
      next.has(person.player_id) &&
      (person.management_member_id === null || current === person.management_member_id);
    if (isOn) next.delete(person.player_id);
    else next.set(person.player_id, person.management_member_id ?? current ?? null);
    onChange(next);
  }

  function selectShown() {
    const next = new Map(selected);
    for (const p of shown)
      if (!next.has(p.player_id) || p.management_member_id)
        next.set(p.player_id, p.management_member_id ?? next.get(p.player_id) ?? null);
    onChange(next);
  }

  const row = (p: Person, label: ReactNode, key: string) => {
    const on =
      selected.has(p.player_id) &&
      (p.management_member_id === null || selected.get(p.player_id) === p.management_member_id);
    return (
      <li key={key}>
        <label
          className={cn(
            "flex cursor-pointer items-center gap-3 rounded-md px-3 py-2 text-sm transition-colors hover:bg-muted/50",
            on && "bg-primary/5",
          )}
        >
          <input type="checkbox" className="size-4" checked={on} onChange={() => toggle(p)} />
          {label}
        </label>
      </li>
    );
  };

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <Label className="text-sm font-semibold">For</Label>
        <span className="text-xs text-muted-foreground">
          {selected.size ? `${selected.size} chosen` : "Choose one or more people"}
        </span>
      </div>

      {selected.size > 0 && (
        <ul className="flex flex-wrap gap-1.5" aria-label="Chosen people">
          {[...selected.keys()].map((id) => (
            <li key={id}>
              <button
                type="button"
                onClick={() => {
                  const next = new Map(selected);
                  next.delete(id);
                  onChange(next);
                }}
                className="inline-flex items-center gap-1 rounded-full bg-navy px-2.5 py-1 text-xs font-medium text-white hover:bg-navy/85"
                aria-label={`Remove ${names.get(id) ?? "this person"}`}
              >
                {names.get(id) ?? "Former player"} <X className="size-3" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}

      <div className="rounded-lg border border-border">
        <div className="flex items-center gap-2 border-b border-border p-2">
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden
            />
            <Input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by name or role"
              aria-label="Search people"
              className="h-9 pl-8"
            />
          </div>
          <Button type="button" variant="secondary" size="sm" onClick={selectShown}>
            <Check aria-hidden /> Select {query.trim() ? "shown" : "all"}
          </Button>
          {selected.size > 0 && (
            <Button type="button" variant="ghost" size="sm" onClick={() => onChange(new Map())}>
              Clear
            </Button>
          )}
        </div>
        <div className="max-h-64 overflow-y-auto p-1">
          {shown.length === 0 ? (
            <p className="px-3 py-4 text-center text-sm text-muted-foreground">No one matches.</p>
          ) : (
            <>
              {management.length > 0 && (
                <>
                  <p className="px-3 pt-2 pb-1 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                    Management
                  </p>
                  <ul>
                    {management.map((m) =>
                      row(
                        m,
                        <span>
                          {m.name} <span className="text-muted-foreground">· {m.role}</span>
                        </span>,
                        `m:${m.management_member_id}`,
                      ),
                    )}
                  </ul>
                </>
              )}
              {players.length > 0 && (
                <>
                  <p className="px-3 pt-2 pb-1 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                    Players
                  </p>
                  <ul>{players.map((p) => row(p, p.name, `p:${p.player_id}`))}</ul>
                </>
              )}
            </>
          )}
        </div>
      </div>
      <p className="text-xs text-muted-foreground">
        Management members show here when they're linked to a player profile.
      </p>
    </div>
  );
}
