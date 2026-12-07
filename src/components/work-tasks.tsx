import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import {
  CheckCheck,
  CheckCircle2,
  ClipboardCheck,
  ListTodo,
  PackageCheck,
  User,
  UsersRound,
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { Badge, FormDialog, TextAreaField } from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { describeError, formatDate, today, unwrap } from "@/lib/admin";
import { cn } from "@/lib/utils";

export type TaskStatus = "open" | "done" | "received" | "finished";

type TaskBase = {
  id: string;
  title: string;
  description: string | null;
  due_date: string | null;
  status: TaskStatus;
  is_group: boolean;
  done_note: string | null;
  done_at: string | null;
  created_at: string;
};

export type TaskAssignee = {
  player_id: string;
  management_member_id: string | null;
  players: { first_name: string; last_name: string } | null;
  management_members: { role: string } | null;
};

export type AdminWorkTask = TaskBase & {
  reviewed_at: string | null;
  work_task_assignees: TaskAssignee[];
  done_by_player: { first_name: string; last_name: string } | null;
};

/** A task as the player sees it, with everyone on it. */
export type PlayerWorkTask = TaskBase & {
  done_by_name: string | null;
  members: { player_id: string; name: string; role: string | null }[];
};

export function assigneeName(a: TaskAssignee) {
  const name = a.players ? `${a.players.first_name} ${a.players.last_name}` : "A removed player";
  return a.management_members ? `${name} (${a.management_members.role})` : name;
}

export function TaskTypeBadge({ group }: { group: boolean }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold",
        group ? "bg-violet-50 text-violet-700" : "bg-slate-100 text-slate-600",
      )}
    >
      {group ? (
        <UsersRound className="size-3" aria-hidden />
      ) : (
        <User className="size-3" aria-hidden />
      )}
      {group ? "Group" : "Individual"}
    </span>
  );
}

export const taskStatusLabels: Record<TaskStatus, string> = {
  open: "To do",
  done: "Done, waiting for review",
  received: "Received",
  finished: "Finished",
};

const tones = { open: "neutral", done: "warn", received: "good", finished: "good" } as const;

export function TaskStatusBadge({ status }: { status: TaskStatus }) {
  return <Badge tone={tones[status]}>{taskStatusLabels[status]}</Badge>;
}

export function DueText({ task }: { task: Pick<TaskBase, "due_date" | "status"> }) {
  if (!task.due_date) return null;
  const late = task.status === "open" && task.due_date < today();
  return (
    <span className={cn(late ? "font-semibold text-ball" : "text-muted-foreground")}>
      {late ? "Overdue, was due " : "Due "}
      {formatDate(task.due_date)}
    </span>
  );
}

export const adminTasksQuery = {
  queryKey: ["work-tasks"],
  queryFn: async () =>
    unwrap(
      await supabase
        .from("work_tasks")
        .select(
          "*, done_by_player:players!work_tasks_done_by_fkey(first_name, last_name), work_task_assignees(player_id, management_member_id, players(first_name, last_name), management_members(role))",
        )
        .order("created_at", { ascending: false }),
    ) as AdminWorkTask[],
};

export function useInvalidateTasks() {
  const queryClient = useQueryClient();
  return () => {
    void queryClient.invalidateQueries({ queryKey: ["work-tasks"] });
    void queryClient.invalidateQueries({ queryKey: ["my-work-tasks"] });
    void queryClient.invalidateQueries({ queryKey: ["pending-counts"] });
  };
}

/** Admin buttons for a task the person has marked done. */
export function ReviewButtons({ task }: { task: Pick<TaskBase, "id" | "status"> }) {
  const invalidate = useInvalidateTasks();
  const [busy, setBusy] = useState(false);

  async function review(status: "received" | "finished" | "open") {
    setBusy(true);
    const { error } = await supabase
      .from("work_tasks")
      .update({ status, reviewed_at: status === "open" ? null : new Date().toISOString() })
      .eq("id", task.id);
    setBusy(false);
    if (error) return toast.error(describeError(error));
    toast.success(
      status === "open"
        ? "Task reopened."
        : status === "received"
          ? "Marked as received."
          : "Marked as finished.",
    );
    invalidate();
  }

  if (task.status === "open") return null;
  if (task.status === "finished")
    return (
      <Button variant="ghost" size="sm" disabled={busy} onClick={() => review("open")}>
        Reopen
      </Button>
    );
  return (
    <div className="flex flex-wrap gap-2">
      {task.status === "done" && (
        <Button variant="secondary" size="sm" disabled={busy} onClick={() => review("received")}>
          <PackageCheck aria-hidden /> Received
        </Button>
      )}
      <Button size="sm" disabled={busy} onClick={() => review("finished")}>
        <CheckCheck aria-hidden /> Finished
      </Button>
    </div>
  );
}

/** Dashboard card: work people have marked done, waiting for an admin. */
export function DoneTasksCard() {
  const { data } = useQuery(adminTasksQuery);
  const done = data?.filter((t) => t.status === "done") ?? [];
  if (!done.length) return null;

  return (
    <section
      aria-labelledby="done-tasks-title"
      className="mt-6 rounded-xl border border-t-4 border-border border-t-sky-600 bg-card p-5 shadow-sm"
    >
      <div className="flex items-center justify-between gap-3">
        <h2
          id="done-tasks-title"
          className="flex items-center gap-2 font-display text-lg font-bold text-navy"
        >
          <ClipboardCheck className="size-5 text-sky-700" aria-hidden /> Work done, waiting for you
        </h2>
        <Link
          to="/admin/tasks"
          className="text-sm text-muted-foreground underline-offset-4 hover:text-navy hover:underline"
        >
          All work
        </Link>
      </div>
      <ul className="mt-4 space-y-3">
        {done.map((t) => (
          <li
            key={t.id}
            className="flex flex-wrap items-start justify-between gap-3 rounded-lg border border-border bg-secondary/50 px-4 py-3"
          >
            <div className="min-w-0">
              <p className="flex flex-wrap items-center gap-2 font-semibold text-navy">
                {t.title} <TaskTypeBadge group={t.is_group} />
              </p>
              <p className="text-sm text-muted-foreground">
                {t.done_by_player
                  ? `Done by ${t.done_by_player.first_name} ${t.done_by_player.last_name}`
                  : t.work_task_assignees.map(assigneeName).join(", ")}
                {t.done_at && ` · ${formatDate(t.done_at.slice(0, 10))}`}
              </p>
              {t.done_note && (
                <p className="mt-1 text-sm whitespace-pre-wrap">
                  <span className="font-semibold">Note: </span>
                  {t.done_note}
                </p>
              )}
            </div>
            <ReviewButtons task={t} />
          </li>
        ))}
      </ul>
    </section>
  );
}

/** The player's own work, on their player page. */
export function MyWorkToDo({ playerId, readOnly }: { playerId: string | null; readOnly: boolean }) {
  const { data } = useQuery({
    queryKey: ["my-work-tasks", playerId],
    enabled: !!playerId,
    queryFn: async () =>
      unwrap(
        await supabase.rpc("player_work_tasks", { p_player_id: playerId! }),
      ) as unknown as PlayerWorkTask[],
  });
  if (!data?.length) return null;
  const active = data.filter((t) => t.status === "open" || t.status === "done");
  const closed = data.filter((t) => t.status === "received" || t.status === "finished");

  return (
    <section className="mt-10" aria-labelledby="work-to-do-title">
      <h3 id="work-to-do-title" className="flex items-center gap-2 text-2xl text-navy">
        <ListTodo className="size-6 text-primary" aria-hidden /> Work to do
      </h3>
      <p className="mt-1 text-sm text-muted-foreground">
        Work the club has asked you to do. Mark it done when it's finished and add a note for the
        board.
      </p>
      {active.length === 0 ? (
        <p className="mt-4 rounded-lg border border-border bg-card px-4 py-3 text-sm text-muted-foreground">
          Nothing open right now. Thank you!
        </p>
      ) : (
        <ul className="mt-4 grid gap-4 md:grid-cols-2">
          {active.map((t) => (
            <TaskCard key={t.id} task={t} playerId={playerId} readOnly={readOnly} />
          ))}
        </ul>
      )}
      {closed.length > 0 && (
        <details className="mt-4">
          <summary className="cursor-pointer text-sm font-semibold text-navy">
            Completed ({closed.length})
          </summary>
          <ul className="mt-3 grid gap-4 md:grid-cols-2">
            {closed.map((t) => (
              <TaskCard key={t.id} task={t} playerId={playerId} readOnly />
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}

function TaskCard({
  task: t,
  playerId,
  readOnly,
}: {
  task: PlayerWorkTask;
  playerId: string | null;
  readOnly: boolean;
}) {
  const others = t.members.filter((m) => m.player_id !== playerId);
  return (
    <li
      className={cn(
        "flex flex-col rounded-xl border border-t-4 border-border bg-card p-4 shadow-sm",
        t.status === "open" ? "border-t-gold" : "border-t-emerald-500",
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <p className="font-semibold text-navy">{t.title}</p>
        <div className="flex flex-wrap gap-1.5">
          <TaskTypeBadge group={t.is_group} />
          <TaskStatusBadge status={t.status} />
        </div>
      </div>
      {t.is_group && (
        <p className="mt-1 text-sm text-muted-foreground">
          With{" "}
          {others.length
            ? others.map((m) => (m.role ? `${m.name} (${m.role})` : m.name)).join(", ")
            : "no one else yet"}
        </p>
      )}
      {t.description && (
        <p className="mt-2 text-sm leading-relaxed whitespace-pre-wrap">{t.description}</p>
      )}
      <p className="mt-2 text-sm">
        <DueText task={t} />
      </p>
      {t.done_note && (
        <p className="mt-2 rounded-md bg-secondary/60 px-3 py-2 text-sm whitespace-pre-wrap">
          <span className="font-semibold">
            {t.is_group && t.done_by_name ? `Note from ${t.done_by_name}: ` : "Note: "}
          </span>
          {t.done_note}
        </p>
      )}
      {!readOnly && (t.status === "open" || t.status === "done") && (
        <div className="mt-auto pt-3">
          <CompleteButton task={t} />
        </div>
      )}
    </li>
  );
}

function CompleteButton({ task }: { task: PlayerWorkTask }) {
  const invalidate = useInvalidateTasks();
  const again = task.status === "done";
  return (
    <FormDialog
      trigger={
        <Button size="sm" variant={again ? "secondary" : "default"}>
          <CheckCircle2 aria-hidden /> {again ? "Change the note" : "Mark as done"}
        </Button>
      }
      title={again ? "Change the note" : "Mark as done"}
      description={
        task.is_group ? `${task.title}. This marks it done for the whole group.` : task.title
      }
      submitLabel={again ? "Save" : "Mark as done"}
      onSubmit={async (form) => {
        const { error } = await supabase.rpc("complete_work_task", {
          p_task_id: task.id,
          p_note: String(form.get("note") ?? ""),
        });
        if (error) return describeError(error);
        toast.success(
          again ? "Note saved." : "Marked as done. The admins will see it on their dashboard.",
        );
        invalidate();
        return null;
      }}
    >
      <TextAreaField
        label="Note or feedback (optional)"
        name="note"
        rows={5}
        maxLength={5000}
        defaultValue={task.done_note ?? ""}
        placeholder="What was done, anything the board should know"
      />
    </FormDialog>
  );
}
