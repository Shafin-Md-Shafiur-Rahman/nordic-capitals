import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, HandCoins, Receipt, Search, X } from "lucide-react";
import { useMemo, useState } from "react";

import { AddChargeButton } from "@/components/admin/AddChargeButton";
import { RecordPaymentButton } from "@/components/admin/RecordPaymentButton";
import {
  DataTable,
  Empty,
  LoadError,
  Loading,
  ModuleOnly,
  PageHeader,
  SectionTitle,
  td,
  tdNum,
  th,
} from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import {
  formatDate,
  formatMonth,
  formatMoney,
  formatReference,
  transactionKindLabels,
  unwrap,
} from "@/lib/admin";
import { withRemaining } from "@/lib/carryovers";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/admin/payment-record")({
  component: () => (
    <ModuleOnly module="payment_record">
      <PaymentRecordPage />
    </ModuleOnly>
  ),
});

function usePlayerList() {
  return useQuery({
    queryKey: ["payment-record", "players"],
    queryFn: async () => {
      const [players, balances] = await Promise.all([
        supabase
          .from("players")
          .select("id, first_name, last_name, reference_number, phone, email, is_active")
          .eq("status", "approved")
          .order("first_name")
          .order("last_name"),
        supabase.from("player_balances").select("player_id, owes"),
      ]);
      const owes = new Map(unwrap(balances).map((b) => [b.player_id, Number(b.owes ?? 0)]));
      return unwrap(players).map((p) => ({ ...p, owes: owes.get(p.id) ?? 0 }));
    },
  });
}

type ListedPlayer = NonNullable<ReturnType<typeof usePlayerList>["data"]>[number];

/** From the player's side: − (red) the player owes, + (green) the club owes the player. */
function Balance({ owes, className }: { owes: number; className?: string }) {
  if (Math.abs(owes) < 0.005)
    return <span className={cn("text-muted-foreground", className)}>Paid up</span>;
  return (
    <span
      className={cn(
        "font-semibold tabular-nums",
        owes > 0 ? "text-ball" : "text-emerald-700",
        className,
      )}
    >
      {owes > 0 ? "−" : "+"}
      {formatMoney(Math.abs(owes))}
    </span>
  );
}

function PaymentRecordPage() {
  const { data, isPending, error } = usePlayerList();
  const [query, setQuery] = useState("");
  const [chosenId, setChosenId] = useState<string | null>(null);

  const players = useMemo(() => data ?? [], [data]);
  const chosen = players.find((p) => p.id === chosenId) ?? null;
  const matches = useMemo(() => {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    if (words.length === 0) return [];
    return players
      .filter((p) => {
        const text =
          `${p.first_name} ${p.last_name} ${p.reference_number} ${(p.phone ?? "").replace(/\s/g, "")} ${p.email ?? ""}`.toLowerCase();
        return words.every((w) => text.includes(w));
      })
      .slice(0, 12);
  }, [players, query]);

  return (
    <div className="max-w-5xl">
      <PageHeader
        title="Payment record"
        description="Find a player and record a payment they made. Their balance updates straight away."
        actions={
          data && (
            <>
              <RecordPaymentButton
                players={data}
                trigger={
                  <Button>
                    <HandCoins aria-hidden /> Record payment
                  </Button>
                }
              />
              <AddChargeButton
                players={data}
                trigger={
                  <Button variant="secondary">
                    <Receipt aria-hidden /> Add charge
                  </Button>
                }
              />
            </>
          )
        }
      />

      {isPending ? (
        <Loading />
      ) : error ? (
        <LoadError error={error} />
      ) : (
        <>
          <div className="mt-8 rounded-xl border border-border bg-card p-5 shadow-sm">
            <label htmlFor="payment-search" className="text-sm font-semibold text-navy">
              Find a player
            </label>
            <div className="relative mt-2">
              <Search
                className="pointer-events-none absolute top-3 left-3 size-5 text-muted-foreground"
                aria-hidden
              />
              <Input
                id="payment-search"
                type="search"
                autoFocus
                autoComplete="off"
                placeholder="Name, reference number, phone or email"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && matches[0]) {
                    setChosenId(matches[0].id);
                    setQuery("");
                  }
                }}
                className="h-11 pl-10 text-base"
              />
            </div>

            {query.trim() &&
              (matches.length === 0 ? (
                <p className="mt-3 text-sm text-muted-foreground">No players match.</p>
              ) : (
                <ul className="mt-3 divide-y divide-border overflow-hidden rounded-lg border border-border">
                  {matches.map((p) => (
                    <li key={p.id}>
                      <button
                        type="button"
                        onClick={() => {
                          setChosenId(p.id);
                          setQuery("");
                        }}
                        className="flex w-full items-center justify-between gap-4 px-4 py-3 text-left transition hover:bg-secondary/60"
                      >
                        <span className="min-w-0">
                          <span className="block truncate font-semibold text-navy">
                            {p.first_name} {p.last_name}
                            {!p.is_active && (
                              <span className="ml-2 text-xs font-normal text-muted-foreground">
                                inactive
                              </span>
                            )}
                          </span>
                          <span className="block text-xs text-muted-foreground tabular-nums">
                            Ref {formatReference(p.reference_number)}
                            {p.phone ? ` · ${p.phone}` : ""}
                          </span>
                        </span>
                        <Balance owes={p.owes} className="shrink-0 text-sm" />
                      </button>
                    </li>
                  ))}
                </ul>
              ))}
          </div>

          {chosen ? (
            <ChosenPlayer player={chosen} onClose={() => setChosenId(null)} />
          ) : (
            <RecentPayments />
          )}
        </>
      )}
    </div>
  );
}

function ChosenPlayer({ player, onClose }: { player: ListedPlayer; onClose: () => void }) {
  const { data, isPending, error } = useQuery({
    queryKey: ["payment-record", "player", player.id],
    queryFn: async () => {
      const [transactions, carryovers] = await Promise.all([
        supabase
          .from("player_transactions")
          .select("id, kind, amount, paid_on, for_month, note, carryover_id, created_at")
          .eq("player_id", player.id)
          .order("paid_on", { ascending: false })
          .order("created_at", { ascending: false }),
        supabase
          .from("balance_carryovers")
          .select("id, from_year, amount")
          .eq("player_id", player.id)
          .order("from_year"),
      ]);
      const list = unwrap(transactions);
      return { transactions: list, carryovers: withRemaining(unwrap(carryovers), list) };
    },
  });

  return (
    <section className="mt-6 overflow-hidden rounded-xl border border-border bg-card shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-4 bg-navy px-5 py-4 text-white">
        <div className="min-w-0">
          <p className="text-xs font-semibold tracking-wider text-white/60 uppercase">
            Recording for
          </p>
          <h2 className="truncate font-display text-2xl font-bold">
            {player.first_name} {player.last_name}
          </h2>
          <p className="text-sm text-white/70 tabular-nums">
            Reference {formatReference(player.reference_number)}
          </p>
        </div>
        <div className="flex items-center gap-4">
          <div className="text-right">
            <p className="text-xs font-semibold tracking-wider text-white/60 uppercase">Balance</p>
            <p className="rounded bg-white px-2 py-0.5 text-lg">
              <Balance owes={player.owes} />
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="grid size-9 place-items-center rounded-full text-white/70 hover:bg-white/10 hover:text-white"
            aria-label="Choose another player"
          >
            <X className="size-5" />
          </button>
        </div>
      </div>

      <div className="p-5">
        {isPending ? (
          <Loading />
        ) : error ? (
          <LoadError error={error} />
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-3">
              <RecordPaymentButton
                playerId={player.id}
                carryovers={data.carryovers}
                description={`For ${player.first_name} ${player.last_name}, reference ${formatReference(player.reference_number)}.`}
                trigger={
                  <Button size="lg">
                    <HandCoins aria-hidden /> Record payment
                  </Button>
                }
              />
              <Button asChild variant="ghost">
                <Link to="/admin/players/$playerId" params={{ playerId: player.id }}>
                  Open player page <ArrowRight aria-hidden />
                </Link>
              </Button>
            </div>

            <div className="mt-6">
              <SectionTitle>Payments and loans</SectionTitle>
              {data.transactions.length === 0 ? (
                <Empty>Nothing recorded for this player yet.</Empty>
              ) : (
                <DataTable caption={`Payments by ${player.first_name}`}>
                  <thead>
                    <tr>
                      <th scope="col" className={th}>
                        Date
                      </th>
                      <th scope="col" className={th}>
                        Type
                      </th>
                      <th scope="col" className={`${th} hidden sm:table-cell`}>
                        For
                      </th>
                      <th scope="col" className={`${th} text-right`}>
                        Amount
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.transactions.slice(0, 12).map((t) => (
                      <tr key={t.id}>
                        <td className={`${td} whitespace-nowrap`}>{formatDate(t.paid_on)}</td>
                        <td className={td}>{transactionKindLabels[t.kind]}</td>
                        <td className={`${td} hidden text-muted-foreground sm:table-cell`}>
                          {[t.for_month ? formatMonth(t.for_month) : null, t.note]
                            .filter(Boolean)
                            .join(" · ") || "—"}
                        </td>
                        <td className={`${tdNum} font-semibold`}>{formatMoney(t.amount)}</td>
                      </tr>
                    ))}
                  </tbody>
                </DataTable>
              )}
            </div>
          </>
        )}
      </div>
    </section>
  );
}

function RecentPayments() {
  const { data, isPending, error } = useQuery({
    queryKey: ["payment-record", "recent"],
    queryFn: async () =>
      unwrap(
        await supabase
          .from("player_transactions")
          .select("id, kind, amount, paid_on, players(first_name, last_name)")
          .order("created_at", { ascending: false })
          .limit(10),
      ),
  });

  return (
    <div className="mt-8">
      <SectionTitle>Recently recorded</SectionTitle>
      {isPending ? (
        <Loading />
      ) : error ? (
        <LoadError error={error} />
      ) : data.length === 0 ? (
        <Empty>No payments recorded yet.</Empty>
      ) : (
        <DataTable caption="Recently recorded payments">
          <thead>
            <tr>
              <th scope="col" className={th}>
                Date
              </th>
              <th scope="col" className={th}>
                Player
              </th>
              <th scope="col" className={`${th} hidden sm:table-cell`}>
                Type
              </th>
              <th scope="col" className={`${th} text-right`}>
                Amount
              </th>
            </tr>
          </thead>
          <tbody>
            {data.map((t) => (
              <tr key={t.id}>
                <td className={`${td} whitespace-nowrap`}>{formatDate(t.paid_on)}</td>
                <td className={`${td} font-semibold`}>
                  {t.players ? `${t.players.first_name} ${t.players.last_name}` : "—"}
                </td>
                <td className={`${td} hidden sm:table-cell`}>{transactionKindLabels[t.kind]}</td>
                <td className={`${tdNum} font-semibold`}>{formatMoney(t.amount)}</td>
              </tr>
            ))}
          </tbody>
        </DataTable>
      )}
    </div>
  );
}
