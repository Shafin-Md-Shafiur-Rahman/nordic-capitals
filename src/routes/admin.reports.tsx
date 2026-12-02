import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Mail, MessageCircle } from "lucide-react";

import {
  DataTable,
  Empty,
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
import { supabase } from "@/integrations/supabase/client";
import { formatIban, formatMoney, formatReference, today, formatDate, unwrap } from "@/lib/admin";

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
        supabase.from("message_templates").select("channel, subject, body"),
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

  return (
    <div className="max-w-6xl">
      <PageHeader
        title="Due report"
        description={`Active players who owe the club, as of ${formatDate(today())}. "Due" is everything charged up to today minus everything paid.`}
      />
      {isPending ? <Loading /> : error ? <LoadError error={error} /> : <DueList {...data} />}
    </div>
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

  function mailto(row: DueRow) {
    if (!row.email || !email) return null;
    const v = values(row);
    const subject = encodeURIComponent(fill(email.subject ?? "Payment reminder", v));
    const body = encodeURIComponent(fill(email.body, v));
    return `mailto:${encodeURIComponent(row.email)}?subject=${subject}&body=${body}`;
  }

  function whatsappLink(row: DueRow) {
    const number = (row.whatsapp ?? row.phone ?? "").replace(/[^\d]/g, "");
    if (!number || !whatsapp) return null;
    return `https://wa.me/${number}?text=${encodeURIComponent(fill(whatsapp.body, values(row)))}`;
  }

  // One email to everyone with an address, each person in BCC so they don't see each other.
  const allEmails = rows.filter((r) => r.email).map((r) => r.email!);

  return (
    <>
      <div className="mt-6 grid gap-4 sm:grid-cols-3">
        <Stat label="Players who owe" value={rows.length} />
        <Stat label="Total due" value={formatMoney(total)} tone={total > 0 ? "bad" : "default"} />
        <Stat label="With an email address" value={`${allEmails.length} of ${rows.length}`} />
      </div>

      {!settings?.iban && (
        <p className="mt-6 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm">
          The payment account (IBAN) isn't set yet, so reminders will have an empty IBAN. A super
          admin can add it under Payment account.
        </p>
      )}

      <div className="mt-8">
        {rows.length === 0 ? (
          <Empty>Nobody owes anything right now.</Empty>
        ) : (
          <DataTable caption="Players with money due">
            <thead>
              <tr>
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
                const mail = mailto(row);
                const wa = whatsappLink(row);
                return (
                  <tr key={row.id} className="group">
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
                        {mail ? (
                          <Button asChild size="sm">
                            <a href={mail}>
                              <Mail aria-hidden /> Email
                              <span className="sr-only"> {row.firstName}</span>
                            </a>
                          </Button>
                        ) : (
                          <Button size="sm" disabled title="No email address">
                            <Mail aria-hidden /> Email
                          </Button>
                        )}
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
        "Email" opens your email app with the reminder filled in from the Notifications template;
        check it and press send. Automatic sending needs an email provider to be set up first.
      </p>
    </>
  );
}
