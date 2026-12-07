// Data for the player page. Every query is filtered to the signed-in player:
// an admin who is also a player can read every player's rows, so relying on
// the database policies alone would mix other players in.

import { queryOptions } from "@tanstack/react-query";

import { supabase } from "@/integrations/supabase/client";
import { unwrap } from "@/lib/admin";
import { withRemaining } from "@/lib/carryovers";
import { paymentTotals } from "@/components/PaymentSummary";

const NONE = "00000000-0000-0000-0000-000000000000";

export function myPlayerQuery(playerId: string | null) {
  return queryOptions({
    queryKey: ["portal", "player", playerId],
    queryFn: async () =>
      unwrap(
        await supabase
          .from("players")
          .select("*")
          .eq("id", playerId ?? NONE)
          .maybeSingle(),
      ),
  });
}

export function myPaymentsQuery(playerId: string | null) {
  return queryOptions({
    queryKey: ["portal", "payments", playerId],
    queryFn: async () => {
      const id = playerId ?? NONE;
      const [charges, transactions, carryovers, player] = await Promise.all([
        supabase
          .from("player_charges")
          .select("*")
          .eq("player_id", id)
          .order("created_at", { ascending: false }),
        supabase
          .from("player_transactions")
          .select("*")
          .eq("player_id", id)
          .order("paid_on", { ascending: false })
          .order("created_at", { ascending: false }),
        supabase
          .from("balance_carryovers")
          .select("id, from_year, amount")
          .eq("player_id", id)
          .order("from_year", { ascending: false }),
        supabase.from("players").select("is_active").eq("id", id).maybeSingle(),
      ]);
      const c = unwrap(charges);
      const t = unwrap(transactions);
      const active = unwrap(player)?.is_active ?? true;
      const totals = paymentTotals(c, t, { active });
      return {
        charges: c,
        transactions: t,
        charged: totals.charged,
        paid: totals.paid,
        due: totals.owes,
        active,
        carryovers: withRemaining(unwrap(carryovers), t),
      };
    },
  });
}
