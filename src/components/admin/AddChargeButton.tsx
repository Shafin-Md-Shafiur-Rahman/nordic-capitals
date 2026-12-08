import { useQueryClient } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { toast } from "sonner";

import { PlayerPicker, type PickablePlayer } from "@/components/admin/PlayerPicker";
import { Field, FormDialog } from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { describeError, emptyToNull, parseAmount } from "@/lib/admin";

/**
 * Adds a one-off charge (kit, tournament fee…). Give `playerId` for one known
 * player, or `players` to search and pick the player inside the dialog.
 */
export function AddChargeButton({
  playerId: fixedId,
  players,
  trigger,
}: {
  playerId?: string;
  players?: PickablePlayer[];
  trigger?: ReactNode;
}) {
  const queryClient = useQueryClient();
  return (
    <FormDialog
      title="Add charge"
      description="Something the player has to pay that isn't a monthly fee, e.g. a kit or tournament fee."
      submitLabel="Add charge"
      trigger={trigger ?? <Button variant="secondary">Add charge</Button>}
      onSubmit={async (form) => {
        const playerId = fixedId ?? String(form.get("player_id") ?? "");
        if (!playerId) return "Search for the player and pick them first.";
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
      {!fixedId && players && (
        <PlayerPicker
          label="Player"
          name="player_id"
          players={players}
          placeholder="Name, reference number, phone or email"
          autoFocus
        />
      )}
      <Field label="Description" name="description" required autoComplete="off" />
      <Field label="Amount (€)" name="amount" inputMode="decimal" required autoComplete="off" />
    </FormDialog>
  );
}
