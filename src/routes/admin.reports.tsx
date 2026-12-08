import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { FileDown, Mail, MessageCircle, Send } from "lucide-react";
import { useState, type ReactNode } from "react";
import { toast } from "sonner";

import { BulkBar, SelectAllBox, SelectBox, useSelection } from "@/components/admin/bulk";
import {
  DataTable,
  Empty,
  FormDialog,
  LoadError,
  Loading,
  ModuleOnly,
  PageHeader,
  Stat,
  td,
  tdNum,
  th,
} from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import {
  callFunction,
  formatDate,
  formatIban,
  formatMoney,
  formatReference,
  today,
  unwrap,
} from "@/lib/admin";
import { downloadTablePdf } from "@/lib/table-export";

export const Route = createFileRoute("/admin/reports")({
  component: () => (
    <ModuleOnly module="reports">
      <ReportsPage />
    </ModuleOnly>
  ),
});

type DueRow = {
  id: string;
  firstName: string;
  lastName: string;
  reference: string;
  email: string | null;
  whatsapp: string | null;
  phone: string | null;
  charged: number;
  paid: number;
  due: number;
};

function useDueList() {
  return useQuery({
    queryKey: ["due-report"],
    queryFn: async () => {
      const [players, balances, templates, settings] = await Promise.all([
        supabase
          .from("players")
          .select("id, first_name, last_name, reference_number, email, whatsapp, phone")
          .eq("status", "approved")
          .eq("is_active", true)
          .order("first_name"),
        supabase.from("player_balances").select("player_id, total_charged, total_paid, owes"),
        supabase
          .from("message_templates")
          .select("id, channel, name, subject, body")
          .eq("purpose", "payment_reminder"),
        supabase.from("club_settings").select("account_name, iban, bic").eq("id", 1).maybeSingle(),
      ]);
      const balanceById = new Map(unwrap(balances).map((b) => [b.player_id, b]));
      const rows: DueRow[] = unwrap(players)
        .map((p) => {
          const b = balanceById.get(p.id);
          return {
            id: p.id,
            firstName: p.first_name,
            lastName: p.last_name,
            reference: p.reference_number,
            email: p.email,
            whatsapp: p.whatsapp,
            phone: p.phone,
            charged: Number(b?.total_charged ?? 0),
            paid: Number(b?.total_paid ?? 0),
            due: Number(b?.owes ?? 0),
          };
        })
        .filter((r) => r.due > 0)
        .sort((a, b) => b.due - a.due);
      return { rows, templates: unwrap(templates), settings: unwrap(settings) };
    },
  });
}

/** Fills {{placeholders}} in a message template. */
function fill(template: string, values: Record<string, string>) {
  return template.replace(/\{\{(\w+)\}\}/g, (match, key: string) => values[key] ?? match);
}

function ReportsPage() {
  const { data, isPending, error } = useDueList();
  const [tab, setTab] = useState<"due" | "all">("due");
  const tabClass = (on: boolean) =>
    `rounded-md px-4 py-2 text-sm font-semibold transition-colors ${on ? "bg-card text-navy shadow-sm ring-1 ring-border" : "text-muted-foreground hover:text-navy"}`;

  return (
    <div className="max-w-6xl">
      <PageHeader
        title="Due report"
        description={
          tab === "due"
            ? `Active players who owe the club, as of ${formatDate(today())}. "Due" is everything charged up to today minus everything paid.`
            : "Every active player's plan, monthly fee and balance."
        }
      />
      <div
        role="tablist"
        aria-label="Due report"
        className="mt-6 inline-flex gap-1 rounded-lg bg-muted p-1"
      >
        <button
          type="button"
          role="tab"
          aria-selected={tab === "due"}
          className={tabClass(tab === "due")}
          onClick={() => setTab("due")}
        >
          Who owes
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "all"}
          className={tabClass(tab === "all")}
          onClick={() => setTab("all")}
        >
          All players' payments
        </button>
      </div>
      {tab === "all" ? (
        <PaymentsList />
      ) : isPending ? (
        <Loading />
      ) : error ? (
        <LoadError error={error} />
      ) : (
        <DueList {...data} />
      )}
    </div>
  );
}

/** Every active player with their plan, monthly fee and balance (moved from Players). */
function usePaymentsList() {
  return useQuery({
    queryKey: ["due-report", "all"],
    queryFn: async () => {
      const [players, balances] = await Promise.all([
        supabase
          .from("players")
          .select(
            "id, reference_number, first_name, last_name, phone, subscription_members(subscriptions(name, amount, status))",
          )
          .eq("status", "approved")
          .eq("is_active", true)
          .order("last_name")
          .order("first_name"),
        supabase.from("player_balances").select("player_id, owes"),
      ]);
      const owes = new Map(unwrap(balances).map((b) => [b.player_id, Number(b.owes ?? 0)]));
      return unwrap(players).map(({ subscription_members, ...p }) => {
        // One plan per player, so this comes back as a single row (or null).
        const membership = Array.isArray(subscription_members)
          ? subscription_members[0]
          : subscription_members;
        const plan = membership?.subscriptions ?? null;
        return {
          ...p,
          owes: owes.get(p.id) ?? 0,
          planName: plan?.name ?? null,
          planStatus: plan?.status ?? null,
          monthly: plan && plan.status === "active" ? Number(plan.amount) : 0,
        };
      });
    },
  });
}

function PaymentsList() {
  const { data, isPending, error } = usePaymentsList();
  const [query, setQuery] = useState("");
  if (isPending) return <Loading />;
  if (error) return <LoadError error={error} />;

  const monthlyTotal = data.reduce((sum, p) => sum + p.monthly, 0);
  const owedTotal = data.reduce((sum, p) => sum + Math.max(p.owes, 0), 0);
  const owingCount = data.filter((p) => p.owes > 0).length;
  const noPlan = data.filter((p) => !p.planName).length;
  const q = query.trim().toLowerCase();
  const shown = data.filter(
    (p) =>
      !q ||
      `${p.first_name} ${p.last_name}`.toLowerCase().includes(q) ||
      p.reference_number.includes(q.replace(/\s/g, "")),
  );

  return (
    <>
      <div className="mt-6 grid gap-3 sm:grid-cols-3">
        <Stat
          label="Monthly fees"
          value={formatMoney(monthlyTotal)}
          hint={noPlan ? `${noPlan} active without a plan` : "Every active player has a plan"}
        />
        <Stat
          label="Owed to the club"
          value={formatMoney(owedTotal)}
          tone={owedTotal > 0 ? "bad" : "good"}
          hint={`${owingCount} ${owingCount === 1 ? "player owes" : "players owe"}`}
        />
        <Stat
          label="Paid up"
          value={data.length - owingCount}
          tone="good"
          hint="Active players who owe nothing"
        />
      </div>
      <div className="mt-6 max-w-xs">
        <Input
          type="search"
          aria-label="Search players"
          placeholder="Search name or reference"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>
      <div className="mt-4">
        {shown.length === 0 ? (
          <Empty>{q ? "No players match." : "No active players."}</Empty>
        ) : (
          <DataTable caption="Active players' payments">
            <thead>
              <tr>
                <th scope="col" className={th}>
                  Player
                </th>
                <th scope="col" className={th}>
                  Reference
                </th>
                <th scope="col" className={`${th} hidden md:table-cell`}>
                  Plan
                </th>
                <th scope="col" className={`${th} text-right`}>
                  Monthly
                </th>
                <th scope="col" className={`${th} text-right`}>
                  Balance
                </th>
              </tr>
            </thead>
            <tbody>
              {shown.map((p) => (
                <tr key={p.id}>
                  <th scope="row" className={`${td} font-semibold`}>
                    <Link
                      to="/admin/players/$playerId"
                      params={{ playerId: p.id }}
                      className="underline decoration-border underline-offset-4 hover:decoration-accent"
                    >
                      {p.last_name}, {p.first_name}
                    </Link>
                  </th>
                  <td className={`${td} tabular-nums whitespace-nowrap`}>
                    {formatReference(p.reference_number)}
                  </td>
                  <td className={`${td} hidden md:table-cell`}>
                    {p.planName ?? <span className="text-muted-foreground">No plan</span>}
                  </td>
                  <td className={tdNum}>
                    {p.planName ? (
                      p.monthly ? (
                        formatMoney(p.monthly)
                      ) : (
                        `0 € (${p.planStatus})`
                      )
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </td>
                  <td
                    className={`${tdNum} font-semibold ${p.owes > 0 ? "text-ball" : p.owes < 0 ? "text-emerald-700" : ""}`}
                  >
                    {p.owes > 0
                      ? `−${formatMoney(p.owes)}`
                      : p.owes < 0
                        ? `+${formatMoney(-p.owes)} credit`
                        : formatMoney(0)}
                  </td>
                </tr>
              ))}
            </tbody>
          </DataTable>
        )}
      </div>
    </>
  );
}

type SendResult = { sent: number; skipped: string[]; failed: { name: string; error: string }[] };

/** Sends the Payment reminder email template to the given players. */
function SendReminderButton({
  rows,
  templateId,
  trigger,
  onDone,
}: {
  rows: DueRow[];
  templateId: string | undefined;
  trigger: ReactNode;
  onDone?: () => void;
}) {
  const withEmail = rows.filter((r) => r.email);
  const single = rows.length === 1 ? rows[0] : null;
  return (
    <FormDialog
      title={single ? `Email ${single.firstName} a reminder` : "Email payment reminders"}
      description={
        single
          ? `Sends the Payment reminder email to ${single.email}, with the ${formatMoney(single.due)} due, their reference number and the club's bank details.`
          : `Sends the Payment reminder email to ${withEmail.length} of the ${rows.length} selected players${withEmail.length < rows.length ? " (the rest have no email address)" : ""}. Each one gets their own amount and reference number.`
      }
      submitLabel={single ? "Send" : `Send ${withEmail.length}`}
      trigger={trigger}
      onSubmit={async () => {
        if (!templateId)
          return "There's no Payment reminder email template. Add one under Notifications.";
        if (withEmail.length === 0) return "No email address to send to.";
        try {
          const result = await callFunction<SendResult>("send-email", {
            action: "send_template",
            templateId,
            playerIds: withEmail.map((r) => r.id),
            siteUrl: window.location.origin,
          });
          const problems = [
            ...result.skipped.map((n) => `${n}: no email address`),
            ...result.failed.map((f) => `${f.name}: ${f.error}`),
          ];
          if (result.sent === 0 && problems.length > 0) return problems.join("\n");
          if (problems.length === 0)
            toast.success(result.sent === 1 ? "Reminder sent" : `${result.sent} reminders sent`);
          else
            toast.warning(`${result.sent} sent, ${problems.length} not sent`, {
              description: problems.join("\n"),
              duration: 15000,
            });
          onDone?.();
          return null;
        } catch (e) {
          return e instanceof Error ? e.message : "The reminders weren't sent.";
        }
      }}
    >
      {!single && rows.length > 0 && (
        <ul className="max-h-56 divide-y divide-border overflow-y-auto rounded-md border border-border text-sm">
          {rows.map((r) => (
            <li key={r.id} className="flex items-center justify-between gap-3 px-3 py-2">
              <span className={r.email ? "" : "text-muted-foreground line-through"}>
                {r.firstName} {r.lastName}
              </span>
              <span className="font-semibold text-ball tabular-nums">{formatMoney(r.due)}</span>
            </li>
          ))}
        </ul>
      )}
    </FormDialog>
  );
}

function DueList({
  rows,
  templates,
  settings,
}: NonNullable<ReturnType<typeof useDueList>["data"]>) {
  const email = templates.find((t) => t.channel === "email");
  const whatsapp = templates.find((t) => t.channel === "whatsapp");
  const total = rows.reduce((sum, r) => sum + r.due, 0);
  const selection = useSelection(rows.map((r) => r.id));
  const chosen = rows.filter((r) => selection.has(r.id));
  const [downloading, setDownloading] = useState(false);

  async function downloadPdf() {
    const list = chosen.length > 0 ? chosen : rows;
    if (list.length === 0) return toast.error("Nobody owes anything right now.");
    setDownloading(true);
    try {
      await downloadTablePdf({
        title: chosen.length > 0 ? "Due report, selected players" : "Due report",
        summary: `${list.length} ${list.length === 1 ? "player" : "players"}, as of ${formatDate(today())}`,
        head: ["Player", "Reference", "Phone", "Charged", "Paid", "Due"],
        rows: list.map((r) => [
          `${r.firstName} ${r.lastName}`,
          formatReference(r.reference),
          r.phone ?? "",
          formatMoney(r.charged),
          formatMoney(r.paid),
          formatMoney(r.due),
        ]),
        foot: ["Total", "", "", "", "", formatMoney(list.reduce((sum, r) => sum + r.due, 0))],
        alignRight: [3, 4, 5],
      });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "The PDF couldn't be made.");
    } finally {
      setDownloading(false);
    }
  }

  function values(row: DueRow) {
    return {
      first_name: row.firstName,
      last_name: row.lastName,
      amount_due: formatMoney(row.due),
      reference_number: formatReference(row.reference),
      account_name: settings?.account_name ?? "",
      iban: formatIban(settings?.iban),
      bic: settings?.bic ?? "",
    };
  }

  function whatsappLink(row: DueRow) {
    const number = (row.whatsapp ?? row.phone ?? "").replace(/[^\d]/g, "");
    if (!number || !whatsapp) return null;
    return `https://wa.me/${number}?text=${encodeURIComponent(fill(whatsapp.body, values(row)))}`;
  }

  const allEmails = rows.filter((r) => r.email);

  return (
    <>
      <div className="mt-6 grid gap-4 sm:grid-cols-3">
        <Stat label="Players who owe" value={rows.length} />
        <Stat label="Total due" value={formatMoney(total)} tone={total > 0 ? "bad" : "default"} />
        <Stat label="With an email address" value={`${allEmails.length} of ${rows.length}`} />
      </div>

      <div className="mt-6 flex flex-wrap gap-2">
        <Button variant="secondary" onClick={downloadPdf} disabled={downloading}>
          <FileDown aria-hidden />
          {downloading
            ? "Making PDF…"
            : chosen.length > 0
              ? `Download PDF (${chosen.length} selected)`
              : "Download PDF"}
        </Button>
      </div>

      {!email && (
        <p className="mt-6 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm">
          There's no Payment reminder email template, so reminders can't be emailed. Add one under
          Notifications with the purpose “Payment reminder”.
        </p>
      )}

      {!settings?.iban && (
        <p className="mt-6 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm">
          The payment account (IBAN) isn't set yet, so reminders will have an empty IBAN. A super
          admin can add it under Payment account.
        </p>
      )}

      <BulkBar selection={selection} noun={["player", "players"]}>
        <SendReminderButton
          rows={chosen}
          templateId={email?.id}
          onDone={selection.clear}
          trigger={
            <Button size="sm" variant="secondary">
              <Send aria-hidden /> Email reminders
            </Button>
          }
        />
        <Button size="sm" variant="secondary" onClick={downloadPdf} disabled={downloading}>
          <FileDown aria-hidden /> PDF
        </Button>
      </BulkBar>

      <div className="mt-6">
        {rows.length === 0 ? (
          <Empty>Nobody owes anything right now.</Empty>
        ) : (
          <DataTable caption="Players with money due">
            <thead>
              <tr>
                <th scope="col" className={`${th} w-10`}>
                  <SelectAllBox selection={selection} label="Select all players" />
                </th>
                <th scope="col" className={th}>
                  Player
                </th>
                <th scope="col" className={`${th} hidden md:table-cell`}>
                  Reference
                </th>
                <th scope="col" className={`${th} hidden text-right lg:table-cell`}>
                  Charged
                </th>
                <th scope="col" className={`${th} hidden text-right lg:table-cell`}>
                  Paid
                </th>
                <th scope="col" className={`${th} text-right`}>
                  Due
                </th>
                <th scope="col" className={th}>
                  <span className="sr-only">Send reminder</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const wa = whatsappLink(row);
                return (
                  <tr key={row.id} className="group">
                    <td className={td}>
                      <SelectBox
                        selection={selection}
                        id={row.id}
                        label={`${row.firstName} ${row.lastName}`}
                      />
                    </td>
                    <th scope="row" className={`${td} font-semibold`}>
                      <Link
                        to="/admin/players/$playerId"
                        params={{ playerId: row.id }}
                        className="underline-offset-2 hover:underline"
                      >
                        {row.firstName} {row.lastName}
                      </Link>
                    </th>
                    <td className={`${td} hidden tabular-nums md:table-cell`}>
                      {formatReference(row.reference)}
                    </td>
                    <td className={`${tdNum} hidden lg:table-cell`}>{formatMoney(row.charged)}</td>
                    <td className={`${tdNum} hidden lg:table-cell`}>{formatMoney(row.paid)}</td>
                    <td className={`${tdNum} font-semibold text-ball`}>{formatMoney(row.due)}</td>
                    <td className={`${td} text-right`}>
                      <div className="flex justify-end gap-2">
                        <SendReminderButton
                          rows={[row]}
                          templateId={email?.id}
                          trigger={
                            <Button
                              size="sm"
                              disabled={!row.email}
                              title={row.email ?? "No email address"}
                            >
                              <Mail aria-hidden /> Email
                              <span className="sr-only"> {row.firstName}</span>
                            </Button>
                          }
                        />
                        {wa && (
                          <Button asChild size="sm" variant="secondary">
                            <a href={wa} target="_blank" rel="noreferrer">
                              <MessageCircle aria-hidden /> WhatsApp
                              <span className="sr-only"> {row.firstName}</span>
                            </a>
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </DataTable>
        )}
      </div>
      <p className="mt-3 text-sm text-muted-foreground">
        “Email” sends the Payment reminder template from Notifications through the club's email
        account, filled in with each player's amount and reference number. Tick players to email
        several at once or to download only them as a PDF.
      </p>
    </>
  );
}
