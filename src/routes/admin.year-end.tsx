import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, Undo2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { BulkBar, SelectAllBox, SelectBox, useSelection } from "@/components/admin/bulk";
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
import { describeError, formatMoney, unwrap } from "@/lib/admin";

export const Route = createFileRoute("/admin/year-end")({
  component: () => (
    <ModuleOnly module="year_end">
      <YearEndPage />
    </ModuleOnly>
  ),
});

const currentYear = Number(
  new Intl.DateTimeFormat("en-GB", { year: "numeric", timeZone: "Europe/Helsinki" }).format(
    new Date(),
  ),
);

function useYearBalances(year: number) {
  return useQuery({
    queryKey: ["year-end", year],
    queryFn: async () => {
      const [players, balances] = await Promise.all([
        supabase
          .from("players")
          .select("id, first_name, last_name, is_active")
          .eq("status", "approved")
          .order("last_name")
          .order("first_name"),
        supabase.from("player_year_balances").select("*").eq("year", year),
      ]);
      const byPlayer = new Map(unwrap(balances).map((b) => [b.player_id, b]));
      return unwrap(players)
        .map((p) => ({ ...p, row: byPlayer.get(p.id) ?? null }))
        .filter((p) => p.row !== null)
        .map((p) => ({ ...p, row: p.row! }));
    },
  });
}

/** Signed amount from the player's side: green + the club owes them, red − they owe. */
export function PlayerSide({ amount, bold = false }: { amount: number | null; bold?: boolean }) {
  const value = Number(amount ?? 0);
  if (Math.abs(value) < 0.005) return <span className="text-muted-foreground">0,00 €</span>;
  return (
    <span
      className={`tabular-nums ${bold ? "font-bold" : "font-semibold"} ${value > 0 ? "text-emerald-700" : "text-ball"}`}
    >
      {value > 0 ? "+" : "−"}
      {formatMoney(Math.abs(value))}
    </span>
  );
}

function YearEndPage() {
  const [year, setYear] = useState(currentYear);
  const queryClient = useQueryClient();
  const { data, isPending, error } = useYearBalances(year);
  const [pending, setPending] = useState(false);

  const rows = data ?? [];
  const open = rows.filter((r) => r.row.carried_out === null && Number(r.row.balance) !== 0);
  const selection = useSelection(open.map((r) => r.id));
  const chosen = open.filter((r) => selection.has(r.id));

  const owedToClub = open.reduce((sum, r) => sum + Math.min(Number(r.row.balance), 0), 0);
  const owedToPlayers = open.reduce((sum, r) => sum + Math.max(Number(r.row.balance), 0), 0);
  const carried = rows.filter((r) => r.row.carried_out !== null).length;

  async function carryForward(ids: string[]) {
    if (
      !window.confirm(
        `Carry ${ids.length} ${ids.length === 1 ? "balance" : "balances"} from ${year} forward to ${year + 1}? They show as "Previous year balance" in ${year + 1}.`,
      )
    )
      return;
    setPending(true);
    const { data: count, error: carryError } = await supabase.rpc("carry_forward_balances", {
      p_year: year,
      p_player_ids: ids,
    });
    setPending(false);
    if (carryError) return toast.error(describeError(carryError));
    selection.clear();
    await queryClient.invalidateQueries();
    toast.success(`${count} carried forward to ${year + 1}`);
  }

  async function undo(carryoverId: string, name: string) {
    if (
      !window.confirm(
        `Undo the carry-forward for ${name}? The balance goes back to ${year}. Payments marked as paying it stay, but are no longer linked to it.`,
      )
    )
      return;
    const { error: undoError } = await supabase
      .from("balance_carryovers")
      .delete()
      .eq("id", carryoverId);
    if (undoError) return toast.error(describeError(undoError));
    await queryClient.invalidateQueries();
    toast.success("Carry-forward undone");
  }

  return (
    <div className="max-w-6xl">
      <PageHeader
        title="Year-end balances"
        description="Each player's balance for the year, from their side: green + means the club owes the player, red − means the player owes the club. Carry balances forward and they open the next year as 'Previous year balance'."
        actions={
          <div className="flex items-center gap-1 rounded-lg bg-muted p-1">
            {[currentYear - 1, currentYear, currentYear + 1].map((y) => (
              <button
                key={y}
                type="button"
                onClick={() => setYear(y)}
                aria-pressed={year === y}
                className={`rounded-md px-3 py-1.5 text-sm font-semibold ${year === y ? "bg-card text-navy shadow-sm ring-1 ring-border" : "text-muted-foreground hover:text-navy"}`}
              >
                {y}
              </button>
            ))}
          </div>
        }
      />

      {data && (
        <div className="mt-8 grid gap-3 sm:grid-cols-3">
          <Stat
            label={`Owed to the club, ${year}`}
            value={formatMoney(Math.abs(owedToClub))}
            tone={owedToClub < 0 ? "bad" : "default"}
            hint="Open balances where players owe the club"
          />
          <Stat
            label={`Owed to players, ${year}`}
            value={formatMoney(owedToPlayers)}
            tone={owedToPlayers > 0 ? "good" : "default"}
            hint="Open balances where the club owes players"
          />
          <Stat
            label="Carried forward"
            value={carried}
            hint={`${open.length} still open in ${year}`}
          />
        </div>
      )}

      <BulkBar selection={selection} noun={["balance", "balances"]}>
        <Button
          size="sm"
          variant="secondary"
          disabled={pending}
          onClick={() => carryForward(chosen.map((r) => r.id))}
        >
          <ArrowRight aria-hidden /> Carry forward to {year + 1}
        </Button>
      </BulkBar>

      <div className="mt-4">
        {isPending ? (
          <Loading />
        ) : error ? (
          <LoadError error={error} />
        ) : rows.length === 0 ? (
          <Empty>No charges, payments or balances in {year}.</Empty>
        ) : (
          <DataTable caption={`Balances in ${year}`}>
            <thead>
              <tr>
                <th scope="col" className={`${th} w-10`}>
                  <SelectAllBox selection={selection} label="Select all open balances" />
                </th>
                <th scope="col" className={th}>
                  Player
                </th>
                <th scope="col" className={`${th} hidden text-right md:table-cell`}>
                  From {year - 1}
                </th>
                <th scope="col" className={`${th} hidden text-right lg:table-cell`}>
                  Charged
                </th>
                <th scope="col" className={`${th} hidden text-right lg:table-cell`}>
                  Paid and loaned
                </th>
                <th scope="col" className={`${th} text-right`}>
                  Balance {year}
                </th>
                <th scope="col" className={th}>
                  Status
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const isOpen = r.row.carried_out === null && Number(r.row.balance) !== 0;
                const name = `${r.first_name} ${r.last_name}`;
                return (
                  <tr key={r.id} className="group">
                    <td className={`${td} w-10`}>
                      {isOpen && <SelectBox selection={selection} id={r.id} label={name} />}
                    </td>
                    <th scope="row" className={`${td} font-semibold`}>
                      <Link
                        to="/admin/players/$playerId"
                        params={{ playerId: r.id }}
                        className="underline decoration-border underline-offset-4 hover:decoration-accent"
                      >
                        {r.last_name}, {r.first_name}
                      </Link>
                      {!r.is_active && (
                        <span className="ml-2 text-xs font-normal text-muted-foreground">
                          Inactive
                        </span>
                      )}
                    </th>
                    <td className={`${tdNum} hidden md:table-cell`}>
                      <PlayerSide amount={r.row.carried_in} />
                    </td>
                    <td className={`${tdNum} hidden lg:table-cell`}>
                      {formatMoney(r.row.charges)}
                    </td>
                    <td className={`${tdNum} hidden lg:table-cell`}>
                      {formatMoney(Number(r.row.payments) + Number(r.row.loans))}
                    </td>
                    <td className={tdNum}>
                      <PlayerSide amount={r.row.balance} bold />
                    </td>
                    <td className={td}>
                      {r.row.carried_out !== null ? (
                        <span className="inline-flex items-center gap-2 text-sm">
                          Carried to {year + 1}
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => undo(r.row.carried_out_id!, name)}
                          >
                            <Undo2 aria-hidden /> Undo
                          </Button>
                        </span>
                      ) : isOpen ? (
                        <Button
                          size="sm"
                          variant="secondary"
                          disabled={pending}
                          onClick={() => carryForward([r.id])}
                        >
                          <ArrowRight aria-hidden /> Carry forward
                        </Button>
                      ) : (
                        <span className="text-sm text-muted-foreground">Settled</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </DataTable>
        )}
      </div>
    </div>
  );
}
