import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";

import { Initials } from "@/components/site/Initials";
import { supabase } from "@/integrations/supabase/client";
import {
  formatDate,
  formatMonth,
  formatMoney,
  formatReference,
  transactionKindLabels,
  unwrap,
} from "@/lib/admin";
import { canUse } from "@/lib/account";
import { leadershipLabels, playingRoleLabels, squadPhotoUrl } from "@/lib/players";

export const Route = createFileRoute("/portal/")({
  component: PortalHome,
});

const card = "rounded-xl border border-border bg-card shadow-card p-5";

function PortalHome() {
  const { account } = Route.useRouteContext();
  const showProfile = canUse(account, "my_profile");
  const showPayments = canUse(account, "my_payments");

  if (!showProfile && !showPayments)
    return <p className="text-muted-foreground">Use the tabs above.</p>;

  return (
    <div className="space-y-10">
      {showProfile && <Profile />}
      {showPayments && <Payments />}
    </div>
  );
}

function Profile() {
  const {
    data: player,
    isPending,
    error,
  } = useQuery({
    queryKey: ["portal", "profile"],
    queryFn: async () => unwrap(await supabase.from("players").select("*").maybeSingle()),
  });

  if (isPending) return <p className="text-muted-foreground">Loading your profile…</p>;
  if (error) return <p role="alert">Couldn't load your profile: {error.message}</p>;
  if (!player) return <p>Your account isn't linked to a player yet. Contact the club.</p>;

  const photo = squadPhotoUrl(player.photo_path);
  const rows: [string, string | null][] = [
    ["Reference number", formatReference(player.reference_number)],
    ["Email", player.email],
    ["Phone", player.phone],
    ["WhatsApp", player.whatsapp],
    ["Suomi Sports ID", player.suomi_sports_id],
    [
      "Address",
      [player.address, [player.postal_code, player.city].filter(Boolean).join(" ")]
        .filter(Boolean)
        .join(", ") || null,
    ],
    ["Playing role", player.playing_role ? playingRoleLabels[player.playing_role] : null],
    [
      "Playing style",
      [player.playing_style, player.is_wicketkeeper && "wicketkeeper"].filter(Boolean).join(", ") ||
        null,
    ],
    ["Leadership", player.leadership ? leadershipLabels[player.leadership] : null],
  ];

  return (
    <section aria-labelledby="profile-title">
      <h2 id="profile-title" className="text-2xl text-navy">
        Profile
      </h2>
      <div className={`${card} mt-4 flex flex-col gap-6 sm:flex-row`}>
        {photo ? (
          <img
            src={photo}
            alt="Your profile photo"
            className="size-28 shrink-0 rounded-full object-cover ring-4 ring-sky"
          />
        ) : (
          <Initials
            name={`${player.first_name} ${player.last_name}`}
            className="size-28 text-4xl"
          />
        )}
        <div className="min-w-0 flex-1">
          <p className="font-display text-3xl text-navy">
            {player.first_name} {player.last_name}
          </p>
          <dl className="mt-4 grid gap-x-8 gap-y-3 sm:grid-cols-2">
            {rows.map(([label, value]) => (
              <div key={label}>
                <dt className="text-sm text-muted-foreground">{label}</dt>
                <dd className="break-words">
                  {value ?? <span className="text-muted-foreground">Not set</span>}
                </dd>
              </div>
            ))}
          </dl>
          <p className="mt-4 text-sm text-muted-foreground">
            Something wrong or a new photo? Ask a club admin to update it.
          </p>
        </div>
      </div>
    </section>
  );
}

function Payments() {
  const { data, isPending, error } = useQuery({
    queryKey: ["portal", "payments"],
    queryFn: async () => {
      const [charges, transactions] = await Promise.all([
        supabase.from("player_charges").select("*").order("created_at", { ascending: false }),
        supabase
          .from("player_transactions")
          .select("*")
          .order("paid_on", { ascending: false })
          .order("created_at", { ascending: false }),
      ]);
      return { charges: unwrap(charges), transactions: unwrap(transactions) };
    },
  });

  if (isPending) return <p className="text-muted-foreground">Loading your payments…</p>;
  if (error) return <p role="alert">Couldn't load your payments: {error.message}</p>;

  const charged = data.charges.reduce((s, c) => s + Number(c.amount), 0);
  const paid = data.transactions
    .filter((t) => t.kind === "monthly_payment" || t.kind === "one_time_payment")
    .reduce((s, t) => s + Number(t.amount), 0);
  const due = charged - paid;

  return (
    <section aria-labelledby="payments-title">
      <h2 id="payments-title" className="text-2xl text-navy">
        Payments
      </h2>
      <div className="mt-4 grid gap-4 sm:grid-cols-3">
        <div className={`${card} border-t-4 border-t-sky`}>
          <p className="text-sm text-muted-foreground">Charged so far</p>
          <p className="mt-1 text-2xl font-semibold tabular-nums">{formatMoney(charged)}</p>
        </div>
        <div className={`${card} border-t-4 border-t-sky`}>
          <p className="text-sm text-muted-foreground">Paid</p>
          <p className="mt-1 text-2xl font-semibold tabular-nums">{formatMoney(paid)}</p>
        </div>
        <div className={`${card} border-t-4 ${due > 0 ? "border-t-ball" : "border-t-emerald-600"}`}>
          <p className="text-sm text-muted-foreground">{due > 0 ? "Due now" : "Balance"}</p>
          <p
            className={`mt-1 text-2xl font-semibold tabular-nums ${due > 0 ? "text-ball" : "text-emerald-700"}`}
          >
            {formatMoney(Math.max(due, 0))}
          </p>
        </div>
      </div>
      {due > 0 && <PayInstructions />}

      <h3 className="mt-8 text-xl text-navy">History</h3>
      {data.charges.length === 0 && data.transactions.length === 0 ? (
        <p className="mt-3 text-muted-foreground">Nothing yet.</p>
      ) : (
        <ul className="mt-3 divide-y divide-border rounded-xl border border-border bg-card shadow-card">
          {[
            ...data.charges.map((c) => ({
              id: c.id,
              date: c.created_at.slice(0, 10),
              label: c.description,
              sub: c.charge_month ? formatMonth(c.charge_month) : "Charge",
              amount: -Number(c.amount),
            })),
            ...data.transactions.map((t) => ({
              id: t.id,
              date: t.paid_on,
              label: transactionKindLabels[t.kind],
              sub: t.note ?? (t.for_month ? formatMonth(t.for_month) : ""),
              amount: Number(t.amount),
            })),
          ]
            .sort((a, b) => b.date.localeCompare(a.date))
            .map((row) => (
              <li key={row.id} className="flex items-center justify-between gap-4 px-4 py-3">
                <div className="min-w-0">
                  <p className="font-semibold">{row.label}</p>
                  <p className="text-sm text-muted-foreground">
                    {formatDate(row.date)}
                    {row.sub && ` · ${row.sub}`}
                  </p>
                </div>
                <p
                  className={`font-semibold whitespace-nowrap tabular-nums ${row.amount < 0 ? "" : "text-emerald-700"}`}
                >
                  {row.amount < 0 ? `−${formatMoney(-row.amount)}` : `+${formatMoney(row.amount)}`}
                </p>
              </li>
            ))}
        </ul>
      )}
    </section>
  );
}

/** Players can't read the club's bank details (admins only), so point to the reminder. */
function PayInstructions() {
  const { data: reference } = useQuery({
    queryKey: ["portal", "reference"],
    queryFn: async () =>
      unwrap(await supabase.from("players").select("reference_number").maybeSingle())
        ?.reference_number ?? null,
  });
  return (
    <p className="mt-4 rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm">
      Pay by bank transfer to the club's account
      {reference && (
        <>
          {" "}
          and use your reference number{" "}
          <strong className="tabular-nums">{formatReference(reference)}</strong>
        </>
      )}
      . The club's bank details are in your payment reminder, or ask an admin.
    </p>
  );
}
