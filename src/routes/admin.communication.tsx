import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import {
  Check,
  Code2,
  Eye,
  LayoutTemplate,
  Mail,
  Search,
  Send,
  ShieldCheck,
  Trash2,
  Type,
  UserRound,
  Users,
  UsersRound,
  X,
} from "lucide-react";
import { useMemo, useState, type ReactNode } from "react";
import { toast } from "sonner";

import {
  Badge,
  DataTable,
  Empty,
  FormDialog,
  LoadError,
  Loading,
  ModuleOnly,
  PageHeader,
  SectionTitle,
  td,
  th,
} from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { callFunction, describeError, unwrap } from "@/lib/admin";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/admin/communication")({
  component: () => (
    <ModuleOnly module="communication">
      <CommunicationPage />
    </ModuleOnly>
  ),
});

type Person = { id: string; name: string; email: string | null };
type People = {
  players: (Person & { is_active: boolean })[];
  admins: (Person & { role: string })[];
  management: (Person & { role: string })[];
};
type Group = "active_players" | "inactive_players" | "admins" | "management";
type Kind = "players" | "admins" | "management";
type Format = "plain" | "html";

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

const clubLayout = `<div style="font-family:Arial,Helvetica,sans-serif;max-width:560px;margin:0 auto;background:#ffffff;color:#1e293b;border:1px solid #e8edf3;border-radius:8px;overflow:hidden;">
  <div style="background:#011555;padding:22px 24px;text-align:center;">
    <img src="https://ypzbrtutofcjfzwzosoi.supabase.co/storage/v1/object/public/club-assets/logo-1796177416061.png" alt="Nordic Capitals" width="80" style="display:block;width:80px;height:auto;margin:0 auto 10px;border:0;">
    <h1 style="font-size:21px;font-weight:800;letter-spacing:1.2px;color:#ffffff;margin:0;">NORDIC CAPITALS</h1>
  </div>
  <div style="padding:30px 28px;">
    <p style="font-size:16px;margin:0 0 16px;">Hi {{first_name}},</p>
    <p style="font-size:15px;line-height:1.7;color:#475569;margin:0 0 16px;">Write your message here.</p>
    <p style="font-size:14px;color:#475569;margin:24px 0 0;">Best regards,<br><strong style="color:#071B45;">Nordic Capitals</strong></p>
  </div>
  <div style="background:#011555;padding:16px 20px;text-align:center;">
    <p style="font-size:12px;font-weight:bold;letter-spacing:1.5px;color:#ffffff;margin:0;">NORDIC CAPITALS</p>
  </div>
</div>`;

function usePeople() {
  return useQuery({
    queryKey: ["communication", "people"],
    queryFn: () => callFunction<People>("send-email", { action: "communication_people" }),
    staleTime: 60_000,
  });
}

function CommunicationPage() {
  const people = usePeople();
  return (
    <div className="max-w-5xl">
      <PageHeader
        title="Communication"
        description="Write an email, plain text or HTML, and send it to players, admins and management: by group or person by person. Each person gets their own copy."
      />
      {people.isPending ? (
        <Loading />
      ) : people.error ? (
        <LoadError error={people.error} />
      ) : (
        <Composer people={people.data} />
      )}
      <SectionTitle>Sent messages</SectionTitle>
      <History />
    </div>
  );
}

function Composer({ people }: { people: People }) {
  const queryClient = useQueryClient();
  const [groups, setGroups] = useState<Set<Group>>(new Set());
  const [chosen, setChosen] = useState<Record<Kind, Set<string>>>({
    players: new Set(),
    admins: new Set(),
    management: new Set(),
  });
  const [otherEmails, setOtherEmails] = useState("");
  const [format, setFormat] = useState<Format>("plain");
  const [subject, setSubject] = useState("");
  const [plain, setPlain] = useState("");
  const [html, setHtml] = useState(clubLayout);
  const [showPreview, setShowPreview] = useState(true);

  const extra = otherEmails
    .split(/[\s,;]+/)
    .map((e) => e.trim())
    .filter(Boolean);
  const badExtra = extra.filter((e) => !EMAIL.test(e));

  // Who it goes to, the same way the server works it out (one copy per address).
  const { recipients, noEmail } = useMemo(() => {
    const byEmail = new Map<string, string>();
    const missing = new Set<string>();
    const add = (name: string, email: string | null) => {
      if (!email || !EMAIL.test(email)) return void missing.add(name);
      const key = email.toLowerCase();
      if (!byEmail.has(key)) byEmail.set(key, name);
    };
    for (const p of people.players)
      if (
        chosen.players.has(p.id) ||
        (groups.has("active_players") && p.is_active) ||
        (groups.has("inactive_players") && !p.is_active)
      )
        add(p.name, p.email);
    for (const a of people.admins)
      if (groups.has("admins") || chosen.admins.has(a.id)) add(a.name, a.email);
    for (const m of people.management)
      if (groups.has("management") || chosen.management.has(m.id)) add(m.name, m.email);
    for (const e of extra) if (EMAIL.test(e)) add(e, e);
    return { recipients: [...byEmail.values()], noEmail: [...missing] };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [people, groups, chosen, otherEmails]);

  const groupInfo: { id: Group; label: string; icon: typeof Users; list: Person[] }[] = [
    {
      id: "active_players",
      label: "All active players",
      icon: Users,
      list: people.players.filter((p) => p.is_active),
    },
    {
      id: "inactive_players",
      label: "Inactive players",
      icon: UserRound,
      list: people.players.filter((p) => !p.is_active),
    },
    { id: "admins", label: "All admins", icon: ShieldCheck, list: people.admins },
    { id: "management", label: "Management", icon: UsersRound, list: people.management },
  ];

  function toggleGroup(id: Group) {
    setGroups((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function togglePerson(kind: Kind, id: string) {
    setChosen((prev) => {
      const next = new Set(prev[kind]);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return { ...prev, [kind]: next };
    });
  }

  const content = format === "html" ? html : plain;
  const chosenPeople = [
    ...people.players
      .filter((p) => chosen.players.has(p.id))
      .map((p) => ({ kind: "players" as Kind, ...p })),
    ...people.admins
      .filter((p) => chosen.admins.has(p.id))
      .map((p) => ({ kind: "admins" as Kind, ...p })),
    ...people.management
      .filter((p) => chosen.management.has(p.id))
      .map((p) => ({ kind: "management" as Kind, ...p })),
  ];

  return (
    <div className="mt-8 space-y-6">
      <section className="rounded-xl border border-border bg-card p-5 shadow-sm">
        <h2 className="font-display text-lg font-bold text-navy">To</h2>
        <p className="text-sm text-muted-foreground">
          Pick whole groups, add people one by one, or both. Someone in several groups gets one
          copy.
        </p>

        <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {groupInfo.map(({ id, label, icon: Icon, list }) => {
            const on = groups.has(id);
            const withEmail = list.filter((p) => p.email).length;
            return (
              <button
                key={id}
                type="button"
                aria-pressed={on}
                onClick={() => toggleGroup(id)}
                className={cn(
                  "flex items-start gap-3 rounded-lg border px-3 py-3 text-left transition",
                  on
                    ? "border-navy bg-navy/5 ring-1 ring-navy"
                    : "border-border hover:border-navy/40 hover:bg-secondary/50",
                )}
              >
                <span
                  className={cn(
                    "grid size-8 shrink-0 place-items-center rounded-full",
                    on ? "bg-navy text-white" : "bg-secondary text-navy",
                  )}
                >
                  {on ? <Check className="size-4" /> : <Icon className="size-4" />}
                </span>
                <span>
                  <span className="block font-semibold text-navy">{label}</span>
                  <span className="text-xs text-muted-foreground">
                    {withEmail} of {list.length} with email
                  </span>
                </span>
              </button>
            );
          })}
        </div>

        <PeoplePicker people={people} chosen={chosen} onToggle={togglePerson} />

        {chosenPeople.length > 0 && (
          <ul className="mt-3 flex flex-wrap gap-2" aria-label="Chosen people">
            {chosenPeople.map((p) => (
              <li
                key={`${p.kind}-${p.id}`}
                className="flex items-center gap-1 rounded-full bg-secondary py-1 pr-1 pl-3 text-sm"
              >
                {p.name}
                {!p.email && <span className="text-xs text-ball">(no email)</span>}
                <button
                  type="button"
                  onClick={() => togglePerson(p.kind, p.id)}
                  className="grid size-6 place-items-center rounded-full text-muted-foreground hover:bg-card hover:text-foreground"
                  aria-label={`Remove ${p.name}`}
                >
                  <X className="size-3.5" />
                </button>
              </li>
            ))}
          </ul>
        )}

        <div className="mt-4 space-y-1.5">
          <Label htmlFor="other-emails" className="text-sm font-semibold">
            Other email addresses
          </Label>
          <Input
            id="other-emails"
            value={otherEmails}
            onChange={(e) => setOtherEmails(e.target.value)}
            placeholder="Optional, e.g. coach@example.com, secretary@example.com"
            autoComplete="off"
          />
          {badExtra.length > 0 && (
            <p className="text-xs text-ball">Not valid: {badExtra.join(", ")}</p>
          )}
        </div>

        <div
          className={cn(
            "mt-4 rounded-md px-3 py-2 text-sm",
            recipients.length
              ? "bg-emerald-50 text-emerald-800"
              : "bg-secondary text-muted-foreground",
          )}
        >
          {recipients.length === 0
            ? "Nobody chosen yet."
            : `Sends to ${recipients.length} ${recipients.length === 1 ? "person" : "people"}.`}
          {noEmail.length > 0 && (
            <span className="text-amber-800">
              {" "}
              {noEmail.length} without an email address won't get it:{" "}
              {noEmail.slice(0, 6).join(", ")}
              {noEmail.length > 6 ? "…" : ""}
            </span>
          )}
        </div>
      </section>

      <section className="rounded-xl border border-border bg-card p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-lg font-bold text-navy">Message</h2>
          <div
            role="radiogroup"
            aria-label="Email format"
            className="inline-flex gap-1 rounded-lg bg-muted p-1"
          >
            {(
              [
                ["plain", "Plain text", Type],
                ["html", "HTML", Code2],
              ] as const
            ).map(([value, label, Icon]) => (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={format === value}
                onClick={() => setFormat(value)}
                className={cn(
                  "flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-semibold transition",
                  format === value
                    ? "bg-card text-navy shadow-sm ring-1 ring-border"
                    : "text-muted-foreground hover:text-navy",
                )}
              >
                <Icon className="size-4" aria-hidden /> {label}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-4 space-y-1.5">
          <Label htmlFor="mail-subject" className="text-sm font-semibold">
            Subject
          </Label>
          <Input
            id="mail-subject"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            maxLength={300}
            placeholder="e.g. Training moves to Saturday"
          />
        </div>

        {format === "plain" ? (
          <div className="mt-4 space-y-1.5">
            <Label htmlFor="mail-plain" className="text-sm font-semibold">
              Message
            </Label>
            <textarea
              id="mail-plain"
              value={plain}
              onChange={(e) => setPlain(e.target.value)}
              rows={12}
              className="field-control w-full resize-y py-2 leading-relaxed"
              placeholder={"Hi {{first_name}},\n\n…"}
            />
          </div>
        ) : (
          <div className="mt-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Label htmlFor="mail-html" className="text-sm font-semibold">
                HTML
              </Label>
              <div className="flex gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    if (
                      html.trim() &&
                      html !== clubLayout &&
                      !window.confirm("Replace the HTML with the club layout?")
                    )
                      return;
                    setHtml(clubLayout);
                  }}
                >
                  <LayoutTemplate aria-hidden /> Club layout
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => setShowPreview(!showPreview)}
                  aria-pressed={showPreview}
                >
                  <Eye aria-hidden /> {showPreview ? "Hide preview" : "Preview"}
                </Button>
              </div>
            </div>
            <div className={cn("mt-2 grid gap-4", showPreview && "lg:grid-cols-2")}>
              <textarea
                id="mail-html"
                value={html}
                onChange={(e) => setHtml(e.target.value)}
                rows={20}
                spellCheck={false}
                className="field-control w-full resize-y py-2 font-mono text-xs leading-relaxed"
              />
              {showPreview && (
                <iframe
                  title="Email preview"
                  sandbox=""
                  srcDoc={html
                    .replace(/\{\{\s*first_name\s*\}\}/g, "Rakib")
                    .replace(/\{\{\s*name\s*\}\}/g, "Rakib Hasan")}
                  className="h-[28rem] w-full rounded-md border border-border bg-white"
                />
              )}
            </div>
          </div>
        )}
        <p className="mt-2 text-xs text-muted-foreground">
          <code>{"{{first_name}}"}</code> and <code>{"{{name}}"}</code> are replaced with each
          person's name.
        </p>

        <div className="mt-5 flex justify-end">
          <SendButton
            count={recipients.length}
            subject={subject}
            disabled={
              recipients.length === 0 || !subject.trim() || !content.trim() || badExtra.length > 0
            }
            onSend={async () => {
              const result = await callFunction<{
                sent: number;
                total: number;
                failed: { name: string; error: string }[];
              }>("send-email", {
                action: "communication_send",
                subject,
                format,
                content,
                audience: {
                  groups: [...groups],
                  playerIds: [...chosen.players],
                  adminIds: [...chosen.admins],
                  managementIds: [...chosen.management],
                  emails: extra,
                },
              });
              await queryClient.invalidateQueries({ queryKey: ["communication", "history"] });
              if (result.sent === 0) return result.failed[0]?.error ?? "Nothing was sent.";
              if (result.failed.length === 0) toast.success(`Sent to ${result.sent} people`);
              else
                toast.warning(`${result.sent} sent, ${result.failed.length} not sent`, {
                  description: result.failed.map((f) => `${f.name}: ${f.error}`).join("\n"),
                  duration: 15000,
                });
              setSubject("");
              setPlain("");
              setHtml(clubLayout);
              return null;
            }}
          />
        </div>
      </section>
    </div>
  );
}

function PeoplePicker({
  people,
  chosen,
  onToggle,
}: {
  people: People;
  chosen: Record<Kind, Set<string>>;
  onToggle: (kind: Kind, id: string) => void;
}) {
  const [kind, setKind] = useState<Kind>("players");
  const [query, setQuery] = useState("");
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const list = (people[kind] as (Person & { role?: string; is_active?: boolean })[]).filter((p) =>
    words.every((w) => `${p.name} ${p.email ?? ""} ${p.role ?? ""}`.toLowerCase().includes(w)),
  );
  const tabs: [Kind, string][] = [
    ["players", "Players"],
    ["admins", "Admins"],
    ["management", "Management"],
  ];

  return (
    <div className="mt-4 rounded-lg border border-border">
      <div className="flex flex-wrap items-center gap-2 border-b border-border p-2">
        <div role="tablist" aria-label="Choose from" className="inline-flex gap-1">
          {tabs.map(([value, label]) => (
            <button
              key={value}
              type="button"
              role="tab"
              aria-selected={kind === value}
              onClick={() => setKind(value)}
              className={cn(
                "rounded-md px-3 py-1.5 text-sm font-semibold",
                kind === value ? "bg-secondary text-navy" : "text-muted-foreground hover:text-navy",
              )}
            >
              {label}
              {chosen[value].size > 0 && (
                <span className="ml-1.5 rounded-full bg-navy px-1.5 text-xs text-white">
                  {chosen[value].size}
                </span>
              )}
            </button>
          ))}
        </div>
        <div className="relative ml-auto w-full sm:w-64">
          <Search
            className="pointer-events-none absolute top-2.5 left-3 size-4 text-muted-foreground"
            aria-hidden
          />
          <Input
            type="search"
            aria-label="Search people"
            placeholder="Search by name or email"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="h-9 pl-9"
          />
        </div>
      </div>
      <ul className="max-h-60 divide-y divide-border overflow-y-auto">
        {list.length === 0 ? (
          <li className="p-3 text-sm text-muted-foreground">Nobody matches.</li>
        ) : (
          list.map((p) => (
            <li key={p.id}>
              <label className="flex cursor-pointer items-center gap-3 px-3 py-2 hover:bg-secondary/50">
                <input
                  type="checkbox"
                  className="size-4 accent-[var(--navy)]"
                  checked={chosen[kind].has(p.id)}
                  onChange={() => onToggle(kind, p.id)}
                />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold">
                    {p.name}
                    {p.is_active === false && (
                      <span className="font-normal text-muted-foreground"> (inactive)</span>
                    )}
                  </span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {[p.role, p.email ?? "no email address"].filter(Boolean).join(" · ")}
                  </span>
                </span>
              </label>
            </li>
          ))
        )}
      </ul>
    </div>
  );
}

function SendButton({
  count,
  subject,
  disabled,
  onSend,
}: {
  count: number;
  subject: string;
  disabled: boolean;
  onSend: () => Promise<string | null>;
}) {
  return (
    <FormDialog
      title="Send this email?"
      description={`“${subject.trim()}” goes to ${count} ${count === 1 ? "person" : "people"} now, through the club's email account.`}
      submitLabel={`Send to ${count}`}
      trigger={
        <Button size="lg" disabled={disabled}>
          <Send aria-hidden /> Send email
        </Button>
      }
      onSubmit={async () => {
        try {
          return await onSend();
        } catch (e) {
          return e instanceof Error ? e.message : "The email wasn't sent.";
        }
      }}
    >
      <p className="flex items-center gap-2 rounded-md bg-secondary p-3 text-sm">
        <Mail className="size-4 text-navy" aria-hidden /> Each person gets their own copy; they
        don't see who else got it.
      </p>
    </FormDialog>
  );
}

function History() {
  const queryClient = useQueryClient();
  const { data, isPending, error } = useQuery({
    queryKey: ["communication", "history"],
    queryFn: async () =>
      unwrap(
        await supabase
          .from("communication_messages")
          .select("*")
          .order("created_at", { ascending: false })
          .limit(50),
      ),
  });

  async function remove(id: string) {
    if (!window.confirm("Remove this message from the list? (It's already sent.)")) return;
    const { error } = await supabase.from("communication_messages").delete().eq("id", id);
    if (error) return toast.error(describeError(error));
    await queryClient.invalidateQueries({ queryKey: ["communication", "history"] });
  }

  if (isPending) return <Loading />;
  if (error) return <LoadError error={error} />;
  if (data.length === 0) return <Empty>Nothing sent yet.</Empty>;
  return (
    <DataTable caption="Sent messages">
      <thead>
        <tr>
          <th scope="col" className={th}>
            Sent
          </th>
          <th scope="col" className={th}>
            Subject
          </th>
          <th scope="col" className={`${th} hidden md:table-cell`}>
            To
          </th>
          <th scope="col" className={th}>
            Delivered
          </th>
          <th scope="col" className={th}>
            <span className="sr-only">Actions</span>
          </th>
        </tr>
      </thead>
      <tbody>
        {data.map((m) => {
          const failed = (m.failed as { name: string; error: string }[] | null) ?? [];
          return (
            <tr key={m.id}>
              <td className={`${td} whitespace-nowrap`}>
                {new Intl.DateTimeFormat("en-GB", {
                  day: "numeric",
                  month: "short",
                  hour: "2-digit",
                  minute: "2-digit",
                  timeZone: "Europe/Helsinki",
                }).format(new Date(m.created_at))}
                {m.sent_by_email && (
                  <span className="block text-xs text-muted-foreground">{m.sent_by_email}</span>
                )}
              </td>
              <td className={`${td} font-semibold`}>
                {m.subject}
                <span className="ml-2 text-xs font-normal text-muted-foreground">
                  {m.format === "html" ? "HTML" : "Plain text"}
                </span>
              </td>
              <td className={`${td} hidden text-sm text-muted-foreground md:table-cell`}>
                {m.audience}
              </td>
              <td className={td}>
                <span title={failed.map((f) => `${f.name}: ${f.error}`).join("\n") || undefined}>
                  <Badge tone={failed.length ? "warn" : "good"}>
                    {m.sent} of {m.recipient_count}
                  </Badge>
                </span>
              </td>
              <td className={`${td} text-right`}>
                <div className="flex justify-end gap-1">
                  <ViewMessage subject={m.subject} format={m.format} body={m.body}>
                    <Button size="sm" variant="ghost">
                      <Eye aria-hidden /> View
                    </Button>
                  </ViewMessage>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="text-destructive"
                    onClick={() => remove(m.id)}
                    aria-label={`Remove ${m.subject} from the list`}
                  >
                    <Trash2 aria-hidden />
                  </Button>
                </div>
              </td>
            </tr>
          );
        })}
      </tbody>
    </DataTable>
  );
}

function ViewMessage({
  subject,
  format,
  body,
  children,
}: {
  subject: string;
  format: string;
  body: string;
  children: ReactNode;
}) {
  return (
    <FormDialog
      title={subject}
      submitLabel="Close"
      wide
      trigger={children}
      onSubmit={async () => null}
    >
      {format === "html" ? (
        <iframe
          title="Sent email"
          sandbox=""
          srcDoc={body}
          className="h-[28rem] w-full rounded-md border border-border bg-white"
        />
      ) : (
        <div className="max-h-[28rem] overflow-y-auto rounded-md border border-border bg-white p-4 text-sm whitespace-pre-wrap">
          {body}
        </div>
      )}
    </FormDialog>
  );
}
