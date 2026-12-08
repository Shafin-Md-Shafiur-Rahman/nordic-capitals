import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { useState, type ReactNode } from "react";
import { toast } from "sonner";

import { PlayerPicker, type PickablePlayer } from "@/components/admin/PlayerPicker";
import { Field, FormDialog, SelectField } from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import type { Enums } from "@/integrations/supabase/types";
import {
  describeError,
  emptyToNull,
  formatMoney,
  monthToDate,
  parseAmount,
  thisMonth,
  today,
  transactionKindLabels,
  unwrap,
} from "@/lib/admin";
import { withRemaining, type Carryover } from "@/lib/carryovers";

type Kind = Enums<"player_transaction_kind">;

/** Open balances carried from earlier years, for a player picked in the dialog. */
function useCarryovers(playerId: string) {
  return useQuery({
    queryKey: ["carryovers-for", playerId],
    enabled: !!playerId,
    queryFn: async () => {
      const [carryovers, transactions] = await Promise.all([
        supabase
          .from("balance_carryovers")
          .select("id, from_year, amount")
          .eq("player_id", playerId)
          .order("from_year"),
        supabase
          .from("player_transactions")
          .select("carryover_id, kind, amount")
          .eq("player_id", playerId)
          .not("carryover_id", "is", null),
      ]);
      return withRemaining(unwrap(carryovers), unwrap(transactions));
    },
  });
}

/**
 * Records a payment, loan or loan repayment. Give `playerId` for one known
 * player, or `players` to search and pick the player inside the dialog.
 */
export function RecordPaymentButton({
  playerId: fixedId,
  carryovers: fixedCarryovers = [],
  players,
  trigger,
  description,
}: {
  playerId?: string;
  carryovers?: Carryover[];
  players?: PickablePlayer[];
  trigger?: ReactNode;
  description?: string;
}) {
  const queryClient = useQueryClient();
  const [kind, setKind] = useState<Kind>("monthly_payment");
  const [pickedId, setPickedId] = useState("");
  const picked = useCarryovers(fixedId ? "" : pickedId);
  const carryovers = fixedId ? fixedCarryovers : (picked.data ?? []);
  const openCarryovers = carryovers.filter((c) => Math.abs(c.remaining) >= 0.005);

  return (
    <FormDialog
      title="Record payment"
      description={description}
      submitLabel="Save"
      trigger={
        trigger ?? (
          <Button>
            <Plus aria-hidden /> Record payment or loan
          </Button>
        )
      }
      onSubmit={async (form) => {
        const amount = parseAmount(String(form.get("amount") ?? ""));
        const playerId = fixedId ?? String(form.get("player_id") ?? "");
        if (!playerId) return "Search for the player and pick them first.";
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
        setPickedId("");
        return null;
      }}
    >
      {!fixedId && players && (
        <PlayerPicker
          label="Player"
          name="player_id"
          players={players}
          placeholder="Name, reference number, phone or email"
          autoFocus
          onChange={(id) => setPickedId(id)}
        />
      )}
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
