import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { Mail, Plus, Search, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import {
  BulkBar,
  runForEach,
  SelectAllBox,
  SelectBox,
  useSelection,
} from "@/components/admin/bulk";
import { callPlayerAccounts } from "@/components/admin/player-extras";
import { PlayerFields, playerSaveError, readPlayerForm } from "@/components/admin/player-form";
import {
  DataTable,
  Empty,
  FormDialog,
  LoadError,
  Loading,
  ModuleOnly,
  PageHeader,
  SelectField,
  td,
  tdNum,
  th,
} from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import { callFunction, describeError, formatMoney, formatReference, unwrap } from "@/lib/admin";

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
          .select("id, reference_number, first_name, last_name, email, phone, is_active, user_id")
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
  const selection = useSelection(visible.map((p) => p.id));
  const chosen = visible.filter((p) => selection.has(p.id));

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

      <BulkBar selection={selection} noun={["player", "players"]}>
        <SendEmailButton players={chosen} onDone={selection.clear} />
        <SetActiveButton players={chosen} active onDone={selection.clear} />
        <SetActiveButton players={chosen} active={false} onDone={selection.clear} />
        <DeletePlayersButton players={chosen} onDone={selection.clear} />
      </BulkBar>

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
                <th scope="col" className={`${th} w-10`}>
                  <SelectAllBox selection={selection} label="Select all players shown" />
                </th>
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
                  <td className={`${td} w-10`}>
                    <SelectBox
                      selection={selection}
                      id={p.id}
                      label={`${p.first_name} ${p.last_name}`}
                    />
                  </td>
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

type ListedPlayer = NonNullable<ReturnType<typeof usePlayers>["data"]>[number];

function report(verb: string, done: number, problems: string[]) {
  if (problems.length === 0) toast.success(`${done} ${verb}`);
  else
    toast.warning(`${done} ${verb}. Not done for ${problems.length}: ${problems.join("; ")}`, {
      duration: 10000,
    });
}

function SetActiveButton({
  players,
  active,
  onDone,
}: {
  players: ListedPlayer[];
  active: boolean;
  onDone: () => void;
}) {
  const queryClient = useQueryClient();
  const targets = players.filter((p) => p.is_active !== active);
  return (
    <Button
      size="sm"
      variant="secondary"
      disabled={targets.length === 0}
      onClick={async () => {
        const { done, problems } = await runForEach(
          targets.map((p) => p.id),
          async (id) => {
            const p = targets.find((x) => x.id === id)!;
            const { error } = await supabase
              .from("players")
              .update({ is_active: active })
              .eq("id", id);
            if (error) return `${p.first_name} ${p.last_name}: ${describeError(error)}`;
            // Inactive players can't sign in either.
            if (p.user_id)
              await callPlayerAccounts({ action: "set_active", playerId: id, isActive: active });
            return null;
          },
        );
        await queryClient.invalidateQueries();
        onDone();
        report(active ? "marked active" : "marked inactive", done, problems);
      }}
    >
      {active ? "Mark active" : "Mark inactive"}
    </Button>
  );
}

function DeletePlayersButton({ players, onDone }: { players: ListedPlayer[]; onDone: () => void }) {
  const queryClient = useQueryClient();
  return (
    <Button
      size="sm"
      variant="destructive"
      onClick={async () => {
        if (
          !window.confirm(
            `Delete ${players.length} player(s)? Players with payments or charges are kept; mark them inactive instead.`,
          )
        )
          return;
        const { done, problems } = await runForEach(
          players.map((p) => p.id),
          async (id) => {
            const p = players.find((x) => x.id === id)!;
            const { error } = await supabase.from("players").delete().eq("id", id);
            if (!error) return null;
            return `${p.first_name} ${p.last_name}: ${
              error.code === "23503" ? "has payments, charges or a plan" : describeError(error)
            }`;
          },
        );
        await queryClient.invalidateQueries();
        onDone();
        report("deleted", done, problems);
      }}
    >
      <Trash2 aria-hidden /> Delete
    </Button>
  );
}

function SendEmailButton({ players, onDone }: { players: ListedPlayer[]; onDone: () => void }) {
  const { data: templates = [] } = useQuery({
    queryKey: ["email-templates"],
    queryFn: async () =>
      unwrap(
        await supabase
          .from("message_templates")
          .select("id, name, purpose")
          .eq("channel", "email")
          .order("name"),
      ),
  });
  const withEmail = players.filter((p) => p.email).length;

  return (
    <FormDialog
      title="Send email"
      description={`Sends the template to ${withEmail} of the ${players.length} selected ${players.length === 1 ? "player" : "players"} (the rest have no email address). Placeholders are filled in for each player.`}
      submitLabel="Send"
      trigger={
        <Button size="sm" variant="secondary">
          <Mail aria-hidden /> Send email
        </Button>
      }
      onSubmit={async (form) => {
        const templateId = String(form.get("template") ?? "");
        if (!templateId) return "Choose a template.";
        if (withEmail === 0) return "None of the selected players has an email address.";
        try {
          const result = await callFunction<{
            sent: number;
            skipped: string[];
            failed: { name: string; error: string }[];
          }>("send-email", {
            action: "send_template",
            templateId,
            playerIds: players.map((p) => p.id),
          });
          onDone();
          report(result.sent === 1 ? "email sent" : "emails sent", result.sent, [
            ...result.skipped.map((n) => `${n}: no email address`),
            ...result.failed.map((f) => `${f.name}: ${f.error}`),
          ]);
          return null;
        } catch (e) {
          return e instanceof Error ? e.message : "The emails weren't sent.";
        }
      }}
    >
      {templates.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          No email templates you can use. Templates are under Notifications.
        </p>
      ) : (
        <SelectField label="Template" name="template" defaultValue="">
          <option value="" disabled>
            Choose a template
          </option>
          {templates.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name ?? t.purpose}
            </option>
          ))}
        </SelectField>
      )}
    </FormDialog>
  );
}
