import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { FileDown, FileSpreadsheet, Mail, Plus, Search, Trash2 } from "lucide-react";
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
import {
  jerseyTakenBy,
  PlayerFields,
  playerSaveError,
  readPlayerForm,
} from "@/components/admin/player-form";
import {
  DataTable,
  Empty,
  FormDialog,
  LoadError,
  Loading,
  ModuleOnly,
  PageHeader,
  SelectField,
  Stat,
  td,
  tdNum,
  th,
} from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import { callFunction, describeError, formatReference, unwrap } from "@/lib/admin";
import { downloadTableExcel, downloadTablePdf, type ExportTable } from "@/lib/table-export";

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
    // The list never loads the SSN.
    queryFn: async () =>
      unwrap(
        await supabase
          .from("players")
          .select(
            "id, reference_number, first_name, last_name, email, phone, suomi_sports_id, jersey_number, is_active, user_id",
          )
          .eq("status", "approved")
          .order("last_name")
          .order("first_name"),
      ),
  });
}

function PlayersPage() {
  const { data, isPending, error } = usePlayers();
  const [query, setQuery] = useState("");
  const [tab, setTab] = useState<"active" | "inactive">("active");
  const [downloading, setDownloading] = useState<"pdf" | "excel" | null>(null);

  const all = data ?? [];
  const active = all.filter((p) => p.is_active);
  const inactive = all.filter((p) => !p.is_active);
  const q = query.trim().toLowerCase();
  const visible = (tab === "active" ? active : inactive).filter(
    (p) =>
      !q ||
      `${p.first_name} ${p.last_name}`.toLowerCase().includes(q) ||
      p.reference_number.includes(q.replace(/\s/g, "")) ||
      (p.phone ?? "").replace(/\s/g, "").includes(q.replace(/\s/g, "")) ||
      (p.suomi_sports_id ?? "").toLowerCase().includes(q) ||
      String(p.jersey_number ?? "") === q.replace(/^#/, ""),
  );
  const selection = useSelection(visible.map((p) => p.id));
  const chosen = visible.filter((p) => selection.has(p.id));

  const withJersey = active.filter((p) => p.jersey_number != null).length;
  const withSuomi = active.filter((p) => p.suomi_sports_id).length;

  async function download(format: "pdf" | "excel") {
    const list = chosen.length > 0 ? chosen : visible;
    if (list.length === 0) return toast.error("There are no players to put in the list.");
    const title =
      chosen.length > 0
        ? "Selected players"
        : tab === "active"
          ? "Active players"
          : "Inactive players";
    const table: ExportTable = {
      title,
      summary: `${list.length} ${list.length === 1 ? "player" : "players"}`,
      head: ["Player ID", "Player name", "Jersey", "Suomi ID", "Phone number"],
      rows: list.map((p) => [
        formatReference(p.reference_number),
        `${p.first_name} ${p.last_name}`,
        p.jersey_number != null ? String(p.jersey_number) : "",
        p.suomi_sports_id ?? "",
        p.phone ?? "",
      ]),
      widths: [16, 30, 10, 16, 20],
    };
    setDownloading(format);
    try {
      await (format === "pdf" ? downloadTablePdf(table) : downloadTableExcel(table));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "The file couldn't be made.");
    } finally {
      setDownloading(null);
    }
  }

  const tabClass = (on: boolean) =>
    `rounded-md px-4 py-2 text-sm font-semibold transition-colors ${on ? "bg-card text-navy shadow-sm ring-1 ring-border" : "text-muted-foreground hover:text-navy"}`;

  return (
    <div className="max-w-6xl">
      <PageHeader
        title="Players"
        description="Every player in the club, with their jersey number and Suomi ID. Fees and what players owe are in the Due report."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button
              variant="secondary"
              onClick={() => download("pdf")}
              disabled={downloading !== null || isPending}
            >
              <FileDown aria-hidden />
              {downloading === "pdf" ? "Making PDF…" : "PDF"}
              {chosen.length > 0 && downloading !== "pdf" && ` (${chosen.length} selected)`}
            </Button>
            <Button
              variant="secondary"
              onClick={() => download("excel")}
              disabled={downloading !== null || isPending}
            >
              <FileSpreadsheet aria-hidden />
              {downloading === "excel" ? "Making Excel…" : "Excel"}
              {chosen.length > 0 && downloading !== "excel" && ` (${chosen.length} selected)`}
            </Button>
            <AddPlayerButton />
          </div>
        }
      />

      {data && (
        <div className="mt-8 grid gap-3 sm:grid-cols-3">
          <Stat label="Active players" value={active.length} hint={`${inactive.length} inactive`} />
          <Stat
            label="Jersey numbers"
            value={`${withJersey} of ${active.length}`}
            hint={
              active.length - withJersey
                ? `${active.length - withJersey} active without a number`
                : "Every active player has one"
            }
          />
          <Stat
            label="Suomi ID"
            value={`${withSuomi} of ${active.length}`}
            hint={
              active.length - withSuomi
                ? `${active.length - withSuomi} active without a Suomi ID`
                : "Every active player has one"
            }
          />
        </div>
      )}

      <div className="mt-8 flex flex-wrap items-center justify-between gap-4">
        <div
          role="tablist"
          aria-label="Players"
          className="inline-flex gap-1 rounded-lg bg-muted p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === "active"}
            className={tabClass(tab === "active")}
            onClick={() => setTab("active")}
          >
            Active ({active.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "inactive"}
            className={tabClass(tab === "inactive")}
            onClick={() => setTab("inactive")}
          >
            Inactive ({inactive.length})
          </button>
        </div>
        <div className="relative w-full max-w-xs">
          <Search
            className="pointer-events-none absolute top-2.5 left-3 size-4 text-muted-foreground"
            aria-hidden
          />
          <Input
            type="search"
            aria-label="Search players"
            placeholder="Search name, jersey, Suomi ID, phone"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="pl-9"
          />
        </div>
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
        ) : all.length === 0 ? (
          <Empty>No players yet. Use “Add player” to add the first one.</Empty>
        ) : visible.length === 0 ? (
          <Empty>
            {q
              ? "No players match."
              : tab === "active"
                ? "No active players."
                : "No inactive players."}
          </Empty>
        ) : (
          <DataTable caption={tab === "active" ? "Active players" : "Inactive players"}>
            <thead>
              <tr>
                <th scope="col" className={`${th} w-10`}>
                  <SelectAllBox selection={selection} label="Select all players shown" />
                </th>
                <th scope="col" className={th}>
                  Name
                </th>
                <th scope="col" className={`${th} text-right`}>
                  Jersey
                </th>
                <th scope="col" className={th}>
                  Suomi ID
                </th>
                <th scope="col" className={`${th} hidden md:table-cell`}>
                  Player ID
                </th>
                <th scope="col" className={`${th} hidden lg:table-cell`}>
                  Phone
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
                  </th>
                  <td className={`${tdNum} font-semibold`}>
                    {p.jersey_number != null ? (
                      `#${p.jersey_number}`
                    ) : (
                      <span className="font-normal text-muted-foreground">—</span>
                    )}
                  </td>
                  <td className={`${td} tabular-nums whitespace-nowrap`}>
                    {p.suomi_sports_id ?? <span className="text-muted-foreground">—</span>}
                  </td>
                  <td className={`${td} hidden tabular-nums whitespace-nowrap md:table-cell`}>
                    {formatReference(p.reference_number)}
                  </td>
                  <td className={`${td} hidden lg:table-cell whitespace-nowrap`}>{p.phone}</td>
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
        const taken = await jerseyTakenBy(parsed.values.jersey_number);
        if (taken) return taken;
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
            siteUrl: window.location.origin,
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
