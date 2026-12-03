import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, Eye, EyeOff, Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { callPlayerAccounts, PlayerPhotos, PlayerSignIn } from "@/components/admin/player-extras";
import { PlayerFields, playerSaveError, readPlayerForm } from "@/components/admin/player-form";
import {
  DataTable,
  Empty,
  Field,
  FormDialog,
  LoadError,
  Loading,
  ModuleOnly,
  SectionTitle,
  SelectField,
  Stat,
  td,
  tdNum,
  th,
} from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { supabase } from "@/integrations/supabase/client";
import type { Enums } from "@/integrations/supabase/types";
import {
  describeError,
  emptyToNull,
  formatDate,
  formatMonth,
  formatMoney,
  formatReference,
  monthToDate,
  parseAmount,
  thisMonth,
  today,
  transactionKindLabels,
  unwrap,
} from "@/lib/admin";
import { leadershipLabels, playingRoleLabels } from "@/lib/players";
import { PreviousYearCard } from "@/components/PreviousYearCard";
import { withRemaining, type Carryover } from "@/lib/carryovers";

export const Route = createFileRoute("/admin/players/$playerId")({
  component: () => (
    <ModuleOnly module="players">
      <PlayerPage />
    </ModuleOnly>
  ),
});

function usePlayer(playerId: string) {
  return useQuery({
    queryKey: ["player", playerId],
    queryFn: async () => {
      const [player, balance, charges, transactions, memberships, plans, carryovers] =
        await Promise.all([
          supabase.from("players").select("*").eq("id", playerId).maybeSingle(),
          supabase.from("player_balances").select("*").eq("player_id", playerId).maybeSingle(),
          supabase
            .from("player_charges")
            .select("*")
            .eq("player_id", playerId)
            .order("created_at", { ascending: false }),
          supabase
            .from("player_transactions")
            .select("*")
            .eq("player_id", playerId)
            .order("paid_on", { ascending: false })
            .order("created_at", { ascending: false }),
          supabase
            .from("subscription_members")
            .select("start_month, subscriptions(id, name, amount, status)")
            .eq("player_id", playerId),
          supabase.from("subscriptions").select("id, name, amount, status").order("name"),
          supabase
            .from("balance_carryovers")
            .select("id, from_year, amount")
            .eq("player_id", playerId)
            .order("from_year", { ascending: false }),
        ]);
      return {
        player: unwrap(player),
        balance: unwrap(balance),
        charges: unwrap(charges),
        transactions: unwrap(transactions),
        subscriptions: unwrap(memberships)
          .filter((m) => m.subscriptions !== null)
          .map((m) => ({ ...m.subscriptions!, start_month: m.start_month })),
        plans: unwrap(plans),
        carryovers: unwrap(carryovers),
      };
    },
  });
}

type PlayerData = NonNullable<ReturnType<typeof usePlayer>["data"]>;

function PlayerPage() {
  const { playerId } = Route.useParams();
  const { data, isPending, error } = usePlayer(playerId);

  return (
    <div className="max-w-5xl">
      <Link
        to="/admin/players"
        className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" aria-hidden /> All players
      </Link>
      {isPending ? (
        <Loading />
      ) : error ? (
        <LoadError error={error} />
      ) : !data.player ? (
        <p className="mt-6">This player doesn't exist or was removed.</p>
      ) : (
        <PlayerContent data={data as PlayerData & { player: NonNullable<PlayerData["player"]> }} />
      )}
    </div>
  );
}

function PlayerContent({
  data,
}: {
  data: PlayerData & { player: NonNullable<PlayerData["player"]> };
}) {
  const { player } = data;
  return (
    <>
      <div className="mt-4 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-4xl">
            {player.first_name} {player.last_name}
          </h1>
          <p className="mt-1 text-muted-foreground">
            Reference{" "}
            <span className="font-semibold text-foreground tabular-nums">
              {formatReference(player.reference_number)}
            </span>
            {!player.is_active && (
              <span className="ml-3 rounded bg-secondary px-2 py-0.5 text-xs">Inactive</span>
            )}
            {player.status !== "approved" && (
              <Link
                to="/admin/registrations"
                className="ml-3 rounded bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-900"
              >
                {player.status === "pending" ? "Waiting for approval" : "Registration rejected"}
              </Link>
            )}
          </p>
        </div>
      </div>

      <Tabs defaultValue="profile" className="mt-8">
        <TabsList>
          <TabsTrigger value="profile">Profile</TabsTrigger>
          <TabsTrigger value="payments">Payments</TabsTrigger>
        </TabsList>
        <TabsContent value="profile">
          <ProfileTab data={data} />
        </TabsContent>
        <TabsContent value="payments">
          <PaymentsTab data={data} />
        </TabsContent>
      </Tabs>
    </>
  );
}

function ProfileTab({
  data,
}: {
  data: PlayerData & { player: NonNullable<PlayerData["player"]> };
}) {
  const { player } = data;
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [showSsn, setShowSsn] = useState(false);

  const rows: [string, React.ReactNode][] = [
    [
      "Email",
      player.email && (
        <a href={`mailto:${player.email}`} className="underline underline-offset-4">
          {player.email}
        </a>
      ),
    ],
    ["Phone", player.phone],
    ["WhatsApp", player.whatsapp],
    ["Suomi Sports ID", player.suomi_sports_id],
    [
      "SSN",
      player.ssn && (
        <span className="inline-flex items-center gap-2">
          <span className="tabular-nums">
            {showSsn ? player.ssn : `${player.ssn.slice(0, 6)}-••••`}
          </span>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setShowSsn((v) => !v)}
            aria-pressed={showSsn}
          >
            {showSsn ? <EyeOff aria-hidden /> : <Eye aria-hidden />}
            {showSsn ? "Hide" : "Show"}
          </Button>
        </span>
      ),
    ],
    ["Address", player.address],
    ["Postal code", player.postal_code],
    ["City", player.city],
    ["Playing role", player.playing_role && playingRoleLabels[player.playing_role]],
    [
      "Playing style",
      [player.playing_style, player.is_wicketkeeper && "wicketkeeper"].filter(Boolean).join(", "),
    ],
    ["Leadership", player.leadership && leadershipLabels[player.leadership]],
    [
      "Squad page",
      player.show_in_squad
        ? player.is_active && player.status === "approved"
          ? "Shown"
          : "Hidden while inactive or not approved"
        : "Hidden",
    ],
  ];

  async function setActive(isActive: boolean) {
    const { error } = await supabase
      .from("players")
      .update({ is_active: isActive })
      .eq("id", player.id);
    if (error) return toast.error(describeError(error));
    // Inactive players can't sign in either.
    if (player.user_id) {
      await callPlayerAccounts({ action: "set_active", playerId: player.id, isActive }).catch((e) =>
        toast.error(e instanceof Error ? e.message : "Couldn't update their sign-in."),
      );
    }
    await queryClient.invalidateQueries();
    toast.success(isActive ? "Player is active again" : "Player marked inactive");
  }

  async function remove() {
    if (!window.confirm(`Delete ${player.first_name} ${player.last_name}? This can't be undone.`))
      return;
    const { error } = await supabase.from("players").delete().eq("id", player.id);
    if (error) {
      toast.error(
        error.code === "23503"
          ? "This player has payments, charges or subscriptions, so they can't be deleted. Mark them inactive instead."
          : describeError(error),
      );
      return;
    }
    await queryClient.invalidateQueries();
    toast.success("Player deleted");
    void navigate({ to: "/admin/players" });
  }

  return (
    <div className="mt-4">
      <dl className="grid gap-x-8 gap-y-4 rounded-xl border border-border bg-card shadow-card p-5 sm:grid-cols-2">
        {rows.map(([label, value]) => (
          <div key={label}>
            <dt className="text-sm text-muted-foreground">{label}</dt>
            <dd className="mt-0.5 break-words">
              {value || <span className="text-muted-foreground">Not set</span>}
            </dd>
          </div>
        ))}
      </dl>

      <div className="mt-6 flex flex-wrap gap-2">
        <FormDialog
          wide
          title="Edit player"
          submitLabel="Save changes"
          trigger={
            <Button>
              <Pencil aria-hidden /> Edit details
            </Button>
          }
          onSubmit={async (form) => {
            const parsed = readPlayerForm(form);
            if ("error" in parsed) return parsed.error ?? null;
            const { error } = await supabase
              .from("players")
              .update(parsed.values)
              .eq("id", player.id);
            if (error) return playerSaveError(error) ?? describeError(error);
            await queryClient.invalidateQueries();
            toast.success("Player saved");
            return null;
          }}
        >
          <PlayerFields player={player} />
        </FormDialog>
        <Button asChild variant="secondary">
          <Link to="/admin/view-as/$playerId" params={{ playerId: player.id }}>
            <Eye aria-hidden /> View as player
          </Link>
        </Button>
        <Button variant="secondary" onClick={() => setActive(!player.is_active)}>
          {player.is_active ? "Mark inactive" : "Mark active"}
        </Button>
        <Button variant="ghost" className="text-destructive" onClick={remove}>
          <Trash2 aria-hidden /> Delete
        </Button>
      </div>
      <p className="mt-2 text-sm text-muted-foreground">
        Inactive players aren't charged monthly fees, don't count in the player total, aren't on the
        squad page and can't sign in.
      </p>

      <PlayerPhotos player={player} />
      <PlayerSignIn player={player} />
    </div>
  );
}

type Kind = Enums<"player_transaction_kind">;

function PaymentsTab({
  data,
}: {
  data: PlayerData & { player: NonNullable<PlayerData["player"]> };
}) {
  const { player, balance, charges, transactions, subscriptions } = data;
  const carryovers = withRemaining(data.carryovers, transactions);
  const queryClient = useQueryClient();
  const owes = Number(balance?.owes ?? 0);
  const loanLeft = Number(balance?.loan_outstanding ?? 0);

  async function deleteRow(table: "player_transactions" | "player_charges", id: string) {
    if (!window.confirm("Delete this entry? This can't be undone.")) return;
    const { error } = await supabase.from(table).delete().eq("id", id);
    if (error) return toast.error(describeError(error));
    await queryClient.invalidateQueries();
    toast.success("Entry deleted");
  }

  return (
    <div className="mt-4">
      {/* Everything in one figure: what the club still owes minus what the player owes. */}
      <NetBalance loanLeft={loanLeft} owes={owes} />

      {carryovers.length > 0 && (
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          {carryovers
            .filter((c, i) => i === 0 || Math.abs(c.remaining) >= 0.005)
            .map((c) => (
              <PreviousYearCard key={c.id} carryover={c} />
            ))}
        </div>
      )}

      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <OpenAmount
          label="Club still has to repay"
          amount={loanLeft}
          forPlayer
          detail={
            loanLeft > 0
              ? `Of ${formatMoney(balance?.total_loaned)} the player lent the club`
              : Number(balance?.total_loaned ?? 0) > 0
                ? "Every loan from this player is repaid"
                : "The player hasn't lent the club money"
          }
        />
        <OpenAmount
          label={owes < 0 ? "Player has credit" : "Player still has to pay"}
          amount={-owes}
          forPlayer
          detail={owes < 0 ? "Paid more than charged" : "Charged minus paid"}
        />
      </div>

      <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat
          label="Total paid to club"
          value={formatMoney(balance?.total_paid)}
          hint="Monthly and one-time payments"
        />
        <Stat
          label="Repayment done"
          value={formatMoney(balance?.total_loan_repaid)}
          hint="Loans the club has paid back"
        />
        <Stat
          label="Total loaned to club"
          value={formatMoney(balance?.total_loaned)}
          hint="Money the player lent the club"
        />
        <Stat
          label="Total charged"
          value={formatMoney(balance?.total_charged)}
          hint="Monthly fees and other charges"
        />
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2 text-sm text-muted-foreground">
        <p>
          Plan:{" "}
          {subscriptions.length === 0
            ? "none"
            : subscriptions
                .map(
                  (s) =>
                    `${s.name} (${formatMoney(s.amount)}/month from ${formatMonth(s.start_month)}${s.status === "active" ? "" : `, ${s.status}`})`,
                )
                .join(", ")}
          . Earlier charges and payments stay below when the plan changes.
        </p>
        <ChangePlanButton
          playerId={player.id}
          plans={data.plans}
          currentId={subscriptions[0]?.id ?? null}
        />
      </div>

      <div className="mt-6 flex flex-wrap gap-2">
        <RecordPaymentButton playerId={player.id} carryovers={carryovers} />
        <AddChargeButton playerId={player.id} />
      </div>

      <SectionTitle>Payments and loans</SectionTitle>
      {transactions.length === 0 ? (
        <Empty>No payments recorded yet.</Empty>
      ) : (
        <DataTable caption="Payments and loans">
          <thead>
            <tr>
              <th scope="col" className={th}>
                Date
              </th>
              <th scope="col" className={th}>
                Type
              </th>
              <th scope="col" className={`${th} hidden sm:table-cell`}>
                Details
              </th>
              <th scope="col" className={`${th} text-right`}>
                Amount
              </th>
              <th scope="col" className={th}>
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {transactions.map((t) => (
              <tr key={t.id} className="group">
                <td className={`${td} whitespace-nowrap`}>{formatDate(t.paid_on)}</td>
                <td className={td}>{transactionKindLabels[t.kind]}</td>
                <td className={`${td} hidden text-muted-foreground sm:table-cell`}>
                  {[
                    t.for_month && `For ${formatMonth(t.for_month)}`,
                    t.carryover_id &&
                      `Towards ${carryovers.find((c) => c.id === t.carryover_id)?.from_year ?? "previous year"} balance`,
                    t.note,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </td>
                <td className={tdNum}>
                  <SignedAmount amount={t.kind === "loan_repayment" ? -t.amount : t.amount} />
                </td>
                <td className={`${td} w-10`}>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label="Delete payment"
                    onClick={() => deleteRow("player_transactions", t.id)}
                  >
                    <Trash2 aria-hidden />
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </DataTable>
      )}

      <SectionTitle>Charges</SectionTitle>
      {charges.length === 0 ? (
        <Empty>
          No charges yet. Monthly fees appear here automatically for players on an active
          subscription.
        </Empty>
      ) : (
        <DataTable caption="Charges">
          <thead>
            <tr>
              <th scope="col" className={th}>
                Added
              </th>
              <th scope="col" className={th}>
                Description
              </th>
              <th scope="col" className={`${th} text-right`}>
                Amount
              </th>
              <th scope="col" className={th}>
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {charges.map((c) => (
              <tr key={c.id} className="group">
                <td className={`${td} whitespace-nowrap`}>
                  {formatDate(c.created_at.slice(0, 10))}
                </td>
                <td className={td}>{c.description}</td>
                <td className={tdNum}>
                  <SignedAmount amount={-c.amount} />
                </td>
                <td className={`${td} w-10`}>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label="Delete charge"
                    onClick={() => deleteRow("player_charges", c.id)}
                  >
                    <Trash2 aria-hidden />
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </DataTable>
      )}
    </div>
  );
}

/**
 * Money on the player's account: green with + when it adds to their side
 * (payments, loans they gave), red with − when it takes from it (charges,
 * loan repayments the club made).
 */
function SignedAmount({ amount }: { amount: number }) {
  const value = Number(amount);
  return (
    <span className={`font-semibold ${value < 0 ? "text-ball" : "text-emerald-700"}`}>
      {value < 0 ? "−" : "+"}
      {formatMoney(Math.abs(value))}
    </span>
  );
}

/**
 * The single figure to settle: loans the club still has to repay minus what the
 * player still owes. Positive: the club pays the player. Negative: the player pays.
 */
function NetBalance({ loanLeft, owes }: { loanLeft: number; owes: number }) {
  const net = loanLeft - owes;
  const settled = Math.abs(net) < 0.005;
  const title = settled
    ? "All settled"
    : net > 0
      ? "Payable to the player"
      : "Receivable from the player";
  const explain = settled
    ? "Nothing to pay either way."
    : net > 0
      ? "The club pays this to the player."
      : "The player pays this to the club.";
  return (
    <div className={`rounded-md p-6 text-white ${settled ? "bg-emerald-700" : "bg-[#04102e]"}`}>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-semibold text-white/70">Net balance</p>
          <p className="mt-1 font-display text-2xl font-semibold">{title}</p>
          <p
            className={`mt-1 font-display text-6xl leading-none font-bold tabular-nums ${settled ? "text-white" : net > 0 ? "text-[#4ade80]" : "text-[#ff6b6b]"}`}
          >
            {settled ? "" : net > 0 ? "+" : "−"}
            {formatMoney(Math.abs(net))}
          </p>
          <p className="mt-2 text-sm text-white/75">{explain}</p>
        </div>
        <dl className="grid grid-cols-[auto_auto] gap-x-4 gap-y-1 text-sm tabular-nums">
          <dt className="text-white/70">Club still has to repay</dt>
          <dd className="text-right text-[#4ade80]">+{formatMoney(loanLeft)}</dd>
          <dt className="text-white/70">
            {owes < 0 ? "Player credit" : "Player still has to pay"}
          </dt>
          <dd className={`text-right ${owes < 0 ? "text-[#4ade80]" : "text-[#ff6b6b]"}`}>
            {owes < 0 ? "+" : "−"}
            {formatMoney(Math.abs(owes))}
          </dd>
          <dt className="border-t border-white/20 pt-1 font-semibold">Net</dt>
          <dd className="border-t border-white/20 pt-1 text-right font-semibold">
            {net > 0 ? "+" : net < 0 ? "−" : ""}
            {formatMoney(Math.abs(net))}
          </dd>
        </dl>
      </div>
    </div>
  );
}

/**
 * A big amount from the player's side: green with + when the player gets money
 * from the club, red with − when the player owes the club, plain at zero.
 */
function OpenAmount({
  label,
  amount,
  detail,
}: {
  label: string;
  amount: number;
  detail: string;
  forPlayer?: boolean;
}) {
  const zero = Math.abs(amount) < 0.005;
  const gets = amount > 0;
  return (
    <div
      className={`rounded-md border p-5 ${zero ? "border-border bg-card" : gets ? "border-emerald-600/30 bg-emerald-50" : "border-ball/40 bg-ball/5"}`}
    >
      <p className="text-sm font-semibold text-muted-foreground">{label}</p>
      <p
        className={`mt-1 font-display text-5xl leading-none font-bold tabular-nums ${zero ? "text-navy" : gets ? "text-emerald-700" : "text-ball"}`}
      >
        {zero ? "" : gets ? "+" : "−"}
        {formatMoney(Math.abs(amount))}
      </p>
      <p className="mt-2 text-sm text-muted-foreground">{detail}</p>
    </div>
  );
}

function RecordPaymentButton({
  playerId,
  carryovers,
}: {
  playerId: string;
  carryovers: Carryover[];
}) {
  const queryClient = useQueryClient();
  const [kind, setKind] = useState<Kind>("monthly_payment");
  const openCarryovers = carryovers.filter((c) => Math.abs(c.remaining) >= 0.005);

  return (
    <FormDialog
      title="Record payment"
      submitLabel="Save"
      trigger={
        <Button>
          <Plus aria-hidden /> Record payment or loan
        </Button>
      }
      onSubmit={async (form) => {
        const amount = parseAmount(String(form.get("amount") ?? ""));
        if (!amount) return "Enter an amount above zero, e.g. 40 or 12,50.";
        const forMonth = emptyToNull(form.get("for_month"));
        const { error } = await supabase.from("player_transactions").insert({
          player_id: playerId,
          kind,
          amount,
          paid_on: String(form.get("paid_on") || today()),
          for_month: kind === "monthly_payment" && forMonth ? monthToDate(forMonth) : null,
          note: emptyToNull(form.get("note")),
          carryover_id: emptyToNull(form.get("carryover_id")),
        });
        if (error) return describeError(error);
        await queryClient.invalidateQueries();
        toast.success("Saved");
        return null;
      }}
    >
      <SelectField
        label="Type"
        name="kind"
        value={kind}
        onChange={(e) => setKind(e.target.value as Kind)}
      >
        {Object.entries(transactionKindLabels).map(([value, label]) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </SelectField>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Amount (€)" name="amount" inputMode="decimal" required autoComplete="off" />
        <Field label="Date" name="paid_on" type="date" required defaultValue={today()} />
      </div>
      {kind === "monthly_payment" && (
        <Field label="For month" name="for_month" type="month" defaultValue={thisMonth()} />
      )}
      {openCarryovers.length > 0 && (
        <SelectField
          label="Towards previous year balance"
          name="carryover_id"
          defaultValue=""
          help="Mark this as paying a balance carried forward from an earlier year, so the Previous year balance card goes down."
        >
          <option value="">No, this year</option>
          {openCarryovers.map((c) => (
            <option key={c.id} value={c.id}>
              {c.from_year} balance, still open {c.remaining > 0 ? "+" : "−"}
              {formatMoney(Math.abs(c.remaining))}
            </option>
          ))}
        </SelectField>
      )}
      <Field label="Note" name="note" autoComplete="off" />
    </FormDialog>
  );
}

function AddChargeButton({ playerId }: { playerId: string }) {
  const queryClient = useQueryClient();
  return (
    <FormDialog
      title="Add charge"
      description="Something the player has to pay that isn't a monthly fee, e.g. a kit or tournament fee."
      submitLabel="Add charge"
      trigger={<Button variant="secondary">Add charge</Button>}
      onSubmit={async (form) => {
        const amount = parseAmount(String(form.get("amount") ?? ""));
        if (!amount) return "Enter an amount above zero.";
        const description = emptyToNull(form.get("description"));
        if (!description) return "Add a description.";
        const { error } = await supabase
          .from("player_charges")
          .insert({ player_id: playerId, amount, description });
        if (error) return describeError(error);
        await queryClient.invalidateQueries();
        toast.success("Charge added");
        return null;
      }}
    >
      <Field label="Description" name="description" required autoComplete="off" />
      <Field label="Amount (€)" name="amount" inputMode="decimal" required autoComplete="off" />
    </FormDialog>
  );
}

function ChangePlanButton({
  playerId,
  plans,
  currentId,
}: {
  playerId: string;
  plans: PlayerData["plans"];
  currentId: string | null;
}) {
  const queryClient = useQueryClient();
  return (
    <FormDialog
      title="Change plan"
      description="Moving to another plan keeps every earlier charge and payment. Months from the new start month are charged on the new plan instead of the old one."
      submitLabel="Save plan"
      trigger={
        <Button variant="secondary" size="sm">
          Change plan
        </Button>
      }
      onSubmit={async (form) => {
        const planId = String(form.get("plan") ?? "");
        const startMonth = String(form.get("start_month") ?? "");
        if (planId && !/^\d{4}-\d{2}$/.test(startMonth)) return "Pick the first month to charge.";
        const { error } = await supabase.rpc("set_player_subscription", {
          p_player_id: playerId,
          p_subscription_id: (planId || null) as string,
          ...(planId ? { p_start_month: monthToDate(startMonth) } : {}),
        });
        if (error) return describeError(error);
        await queryClient.invalidateQueries();
        toast.success(planId ? "Plan saved" : "Removed from plan");
        return null;
      }}
    >
      <SelectField label="Plan" name="plan" defaultValue={currentId ?? ""}>
        <option value="">No plan</option>
        {plans
          .filter((p) => p.status !== "ended" || p.id === currentId)
          .map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}, {formatMoney(p.amount)} a month
              {p.status === "active" ? "" : ` (${p.status})`}
            </option>
          ))}
      </SelectField>
      <Field
        label="First month on this plan"
        name="start_month"
        type="month"
        defaultValue={thisMonth()}
        help="For a player joining late in the year, pick the month they start."
      />
    </FormDialog>
  );
}
