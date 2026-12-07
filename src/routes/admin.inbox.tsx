import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { Mail, MailOpen, Phone, Reply, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import {
  Badge,
  Empty,
  FormDialog,
  LoadError,
  Loading,
  ModuleOnly,
  PageHeader,
  TextAreaField,
} from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { callFunction, describeError, unwrap } from "@/lib/admin";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/admin/inbox")({
  component: () => (
    <ModuleOnly module="inbox">
      <InboxPage />
    </ModuleOnly>
  ),
});

type Reply = { id: string; body: string; sent_by_email: string | null; created_at: string };
type Message = {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  subject: string | null;
  message: string;
  read_at: string | null;
  created_at: string;
  contact_replies: Reply[];
};
type Filter = "unread" | "all";

const dateTime = (value: string) =>
  new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Europe/Helsinki",
  }).format(new Date(value));

function useInvalidate() {
  const queryClient = useQueryClient();
  return () => {
    void queryClient.invalidateQueries({ queryKey: ["contact-messages"] });
    void queryClient.invalidateQueries({ queryKey: ["pending-counts"] });
  };
}

function InboxPage() {
  const [filter, setFilter] = useState<Filter>("all");
  const { data, isPending, error } = useQuery({
    queryKey: ["contact-messages"],
    queryFn: async () =>
      unwrap(
        await supabase
          .from("contact_messages")
          .select("*, contact_replies(id, body, sent_by_email, created_at)")
          .order("created_at", { ascending: false })
          .order("created_at", { referencedTable: "contact_replies", ascending: true }),
      ) as Message[],
  });
  const unread = data?.filter((m) => !m.read_at).length ?? 0;
  const shown = filter === "unread" ? data?.filter((m) => !m.read_at) : data;

  return (
    <div className="max-w-4xl">
      <PageHeader
        title="Contact messages"
        description="Messages sent with the contact form on the website. Reply by email from here; the reply goes to the address the person gave."
      />

      <div className="mt-6 flex gap-1 rounded-lg border border-border bg-card p-1 sm:w-fit">
        {(["all", "unread"] as const).map((f) => (
          <button
            key={f}
            type="button"
            onClick={() => setFilter(f)}
            className={cn(
              "flex-1 rounded-md px-4 py-1.5 text-sm font-medium transition-colors",
              filter === f ? "bg-navy text-white" : "text-muted-foreground hover:text-navy",
            )}
          >
            {f === "all" ? "All" : `Unread${unread ? ` (${unread})` : ""}`}
          </button>
        ))}
      </div>

      <div className="mt-6">
        {isPending ? (
          <Loading />
        ) : error ? (
          <LoadError error={error} />
        ) : !shown?.length ? (
          <Empty>{filter === "unread" ? "No unread messages." : "No messages yet."}</Empty>
        ) : (
          <ul className="space-y-4">
            {shown.map((m) => (
              <MessageCard key={m.id} message={m} />
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function MessageCard({ message: m }: { message: Message }) {
  const invalidate = useInvalidate();
  const [busy, setBusy] = useState(false);
  const unread = !m.read_at;

  async function setRead(read: boolean) {
    setBusy(true);
    const { error } = await supabase
      .from("contact_messages")
      .update({ read_at: read ? new Date().toISOString() : null })
      .eq("id", m.id);
    setBusy(false);
    if (error) return toast.error(describeError(error));
    invalidate();
  }

  async function remove() {
    if (!window.confirm(`Delete the message from ${m.name}? This can't be undone.`)) return;
    setBusy(true);
    const { error } = await supabase.from("contact_messages").delete().eq("id", m.id);
    setBusy(false);
    if (error) return toast.error(describeError(error));
    toast.success("Message deleted.");
    invalidate();
  }

  return (
    <li
      className={cn(
        "overflow-hidden rounded-xl border border-border bg-card shadow-sm",
        unread && "border-l-4 border-l-gold",
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-3 px-5 pt-4">
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-2">
            <span className={cn("text-navy", unread ? "font-bold" : "font-semibold")}>
              {m.name}
            </span>
            {unread && <Badge tone="warn">New</Badge>}
            {m.contact_replies.length > 0 && <Badge tone="good">Replied</Badge>}
          </p>
          <p className="mt-0.5 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
            <a href={`mailto:${m.email}`} className="hover:text-navy hover:underline">
              {m.email}
            </a>
            {m.phone && (
              <a
                href={`tel:${m.phone}`}
                className="inline-flex items-center gap-1 hover:text-navy hover:underline"
              >
                <Phone className="size-3.5" aria-hidden /> {m.phone}
              </a>
            )}
          </p>
        </div>
        <time dateTime={m.created_at} className="text-xs text-muted-foreground">
          {dateTime(m.created_at)}
        </time>
      </div>

      <div className="px-5 py-3">
        {m.subject && <p className="font-semibold text-navy">{m.subject}</p>}
        <p className="mt-1 text-sm leading-relaxed whitespace-pre-wrap">{m.message}</p>
      </div>

      {m.contact_replies.length > 0 && (
        <ul className="mx-5 mb-3 space-y-2">
          {m.contact_replies.map((r) => (
            <li
              key={r.id}
              className="rounded-lg border border-emerald-200 bg-emerald-50/60 px-4 py-3 text-sm"
            >
              <p className="text-xs font-semibold text-emerald-800">
                Reply by {r.sent_by_email ?? "an admin"} · {dateTime(r.created_at)}
              </p>
              <p className="mt-1 whitespace-pre-wrap">{r.body}</p>
            </li>
          ))}
        </ul>
      )}

      <div className="flex flex-wrap items-center gap-2 border-t border-border bg-secondary/40 px-5 py-3">
        <ReplyButton message={m} />
        <Button variant="secondary" size="sm" disabled={busy} onClick={() => setRead(unread)}>
          {unread ? <MailOpen aria-hidden /> : <Mail aria-hidden />}
          {unread ? "Mark as read" : "Mark as unread"}
        </Button>
        <Button
          variant="ghost"
          size="sm"
          className="ml-auto text-ball hover:text-ball"
          disabled={busy}
          onClick={remove}
          aria-label={`Delete the message from ${m.name}`}
        >
          <Trash2 aria-hidden /> Delete
        </Button>
      </div>
    </li>
  );
}

function ReplyButton({ message: m }: { message: Message }) {
  const invalidate = useInvalidate();
  return (
    <FormDialog
      trigger={
        <Button size="sm">
          <Reply aria-hidden /> Reply
        </Button>
      }
      title={`Reply to ${m.name}`}
      description={`Sent by email to ${m.email}, with their message quoted below your reply.`}
      submitLabel="Send reply"
      wide
      onSubmit={async (form) => {
        const body = String(form.get("body") ?? "").trim();
        if (!body) return "Write the reply.";
        try {
          await callFunction("send-email", { action: "contact_reply", messageId: m.id, body });
        } catch (e) {
          return e instanceof Error ? e.message : "The reply wasn't sent.";
        }
        toast.success(`Reply sent to ${m.email}.`);
        invalidate();
        return null;
      }}
    >
      <blockquote className="rounded-lg border border-border bg-secondary/50 px-4 py-3 text-sm text-muted-foreground">
        {m.subject && <p className="font-semibold text-navy">{m.subject}</p>}
        <p className="line-clamp-6 whitespace-pre-wrap">{m.message}</p>
      </blockquote>
      <TextAreaField
        label="Your reply"
        name="body"
        rows={8}
        required
        defaultValue={`Hi ${m.name.split(" ")[0]},\n\n\n\nBest regards,\nNordic Capitals`}
      />
    </FormDialog>
  );
}
