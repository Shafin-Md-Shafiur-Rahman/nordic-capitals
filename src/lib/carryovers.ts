// Balances carried forward from an earlier year, with what has been paid
// towards them. Amounts are from the player's side: + the club owes the player,
// − the player owes the club. Payments and loans add, repayments by the club take.

import type { Enums } from "@/integrations/supabase/types";

export type Carryover = {
  id: string;
  from_year: number;
  amount: number;
  paid: number;
  remaining: number;
};

export function withRemaining(
  carryovers: { id: string; from_year: number; amount: number }[],
  transactions: {
    carryover_id: string | null;
    kind: Enums<"player_transaction_kind">;
    amount: number;
  }[],
): Carryover[] {
  return carryovers.map((c) => {
    const paid = transactions
      .filter((t) => t.carryover_id === c.id)
      .reduce((sum, t) => sum + (t.kind === "loan_repayment" ? -t.amount : Number(t.amount)), 0);
    return { ...c, amount: Number(c.amount), paid, remaining: Number(c.amount) + paid };
  });
}
