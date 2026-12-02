import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Plus, Search } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { PlayerFields, playerSaveError, readPlayerForm } from "@/components/admin/player-form";
import {
  DataTable,
  Empty,
  FormDialog,
  LoadError,
  Loading,
  ModuleOnly,
  PageHeader,
  td,
  tdNum,
  th,
} from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import { describeError, formatMoney, formatReference, unwrap } from "@/lib/admin";

export const Route = createFileRoute("/admin/players/")({
  component: () => (
    <ModuleOnly module="players">
      <PlayersPage />
    </ModuleOnly>
  ),
});

function usePlayers() {
  return useQuery({
    queryKey: ["players"],
    queryFn: async () => {
      // The list never loads the SSN.
      const [players, balances] = await Promise.all([
        supabase
          .from("players")
          .select("id, reference_number, first_name, last_name, email, phone, is_active")
          .eq("status", "approved")
          .order("last_name")
          .order("first_name"),
        supabase.from("player_balances").select("player_id, owes"),
      ]);
      const owes = new Map(unwrap(balances).map((b) => [b.player_id, Number(b.owes ?? 0)]));
      return unwrap(players).map((p) => ({ ...p, owes: owes.get(p.id) ?? 0 }));
    },
  });
}

function PlayersPage() {
  const { data, isPending, error } = usePlayers();
  const [query, setQuery] = useState("");
  const [showInactive, setShowInactive] = useState(false);

  const q = query.trim().toLowerCase();
  const visible = (data ?? []).filter(
    (p) =>
      (showInactive || p.is_active) &&
      (!q ||
        `${p.first_name} ${p.last_name}`.toLowerCase().includes(q) ||
        p.reference_number.includes(q.replace(/\s/g, "")) ||
        (p.email ?? "").toLowerCase().includes(q)),
  );

  return (
    <div className="max-w-5xl">
      <PageHeader
        title="Players"
        description="Every player gets a reference number for their bank payments."
        actions={<AddPlayerButton />}
      />

      <div className="mt-8 flex flex-wrap items-center gap-4">
        <div className="relative w-full max-w-xs">
          <Search
            className="pointer-events-none absolute top-2.5 left-3 size-4 text-muted-foreground"
            aria-hidden
          />
          <Input
            type="search"
            aria-label="Search players"
            placeholder="Search name, email or reference"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="pl-9"
          />
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={showInactive}
            onChange={(e) => setShowInactive(e.target.checked)}
          />
          Show inactive players
        </label>
      </div>

      <div className="mt-4">
        {isPending ? (
          <Loading />
        ) : error ? (
          <LoadError error={error} />
        ) : data.length === 0 ? (
          <Empty>No players yet. Use “Add player” to add the first one.</Empty>
        ) : visible.length === 0 ? (
          <Empty>No players match.</Empty>
        ) : (
          <DataTable caption="Players">
            <thead>
              <tr>
                <th scope="col" className={th}>
                  Name
                </th>
                <th scope="col" className={th}>
                  Reference
                </th>
                <th scope="col" className={`${th} hidden md:table-cell`}>
                  Email
                </th>
                <th scope="col" className={`${th} hidden lg:table-cell`}>
                  Phone
                </th>
                <th scope="col" className={`${th} text-right`}>
                  Owes
                </th>
              </tr>
            </thead>
            <tbody>
              {visible.map((p) => (
                <tr key={p.id} className="group">
                  <th scope="row" className={`${td} font-semibold`}>
                    <Link
                      to="/admin/players/$playerId"
                      params={{ playerId: p.id }}
                      className="underline decoration-border underline-offset-4 hover:decoration-accent"
                    >
                      {p.last_name}, {p.first_name}
                    </Link>
                    {!p.is_active && (
                      <span className="ml-2 text-xs font-normal text-muted-foreground">
                        Inactive
                      </span>
                    )}
                  </th>
                  <td className={`${td} tabular-nums whitespace-nowrap`}>
                    {formatReference(p.reference_number)}
                  </td>
                  <td className={`${td} hidden md:table-cell`}>{p.email}</td>
                  <td className={`${td} hidden lg:table-cell whitespace-nowrap`}>{p.phone}</td>
                  <td className={`${tdNum} ${p.owes > 0 ? "font-semibold text-ball" : ""}`}>
                    {p.owes < 0 ? `${formatMoney(-p.owes)} credit` : formatMoney(p.owes)}
                  </td>
                </tr>
              ))}
            </tbody>
          </DataTable>
        )}
      </div>
    </div>
  );
}

function AddPlayerButton() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  return (
    <FormDialog
      wide
      title="Add player"
      description="The reference number is created automatically when you save."
      submitLabel="Add player"
      trigger={
        <Button>
          <Plus aria-hidden /> Add player
        </Button>
      }
      onSubmit={async (data) => {
        const parsed = readPlayerForm(data);
        if ("error" in parsed) return parsed.error ?? null;
        const { data: player, error } = await supabase
          .from("players")
          // The database replaces this placeholder with the next reference number.
          .insert({ ...parsed.values, reference_number: "" })
          .select("id, reference_number")
          .single();
        if (error) return playerSaveError(error) ?? describeError(error);
        await queryClient.invalidateQueries();
        toast.success(`Player added with reference ${formatReference(player.reference_number)}`);
        void navigate({ to: "/admin/players/$playerId", params: { playerId: player.id } });
        return null;
      }}
    >
      <PlayerFields />
    </FormDialog>
  );
}
