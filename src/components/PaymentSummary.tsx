// The payment cards shared by the admin player page and the player's own page.
// Every figure counts only charges and payments dated up to today.

import { Stat } from "@/components/admin/ui";
import { formatDate, formatMoney, today } from "@/lib/admin";

type ChargeRow = { amount: number | string; charge_month: string | null; created_at: string };
type TransactionRow = { amount: number | string; kind: string; paid_on: string };

export function paymentTotals(
  charges: ChargeRow[],
  transactions: TransactionRow[],
  { asOf = today(), active = true }: { asOf?: string; active?: boolean } = {},
) {
  const sum = (rows: { amount: number | string }[]) =>
    rows.reduce((total, row) => total + Number(row.amount), 0);
  const chargesSoFar = charges.filter((c) => (c.charge_month ?? c.created_at.slice(0, 10)) <= asOf);
  const tx = transactions.filter((t) => t.paid_on <= asOf);
  const of = (...kinds: string[]) => tx.filter((t) => kinds.includes(t.kind));
  const allCharged = sum(chargesSoFar);
  const paid = sum(of("monthly_payment", "one_time_payment"));
  // An inactive player's unpaid charges don't count; what they paid still does.
  const charged = active ? allCharged : Math.min(allCharged, paid);
  const notCounted = allCharged - charged;
  const loaned = sum(of("loan"));
  const repaid = sum(of("loan_repayment"));
  return {
    asOf,
    charged,
    paid,
    loaned,
    repaid,
    owes: charged - paid,
    loanLeft: loaned - repaid,
    notCounted,
  };
}

export type PaymentTotals = ReturnType<typeof paymentTotals>;

/** Net balance, the two open amounts and the four totals, from the player's side. */
export function PaymentSummary({
  totals,
  audience,
  children,
}: {
  totals: PaymentTotals;
  /** "admin" talks about "the player", "player" talks to the player ("you"). */
  audience: "admin" | "player";
  /** Shown between the open amounts and the totals, e.g. previous year cards. */
  children?: React.ReactNode;
}) {
  const { charged, paid, loaned, repaid, owes, loanLeft } = totals;
  const you = audience === "player";
  return (
    <div>
      <NetBalance loanLeft={loanLeft} owes={owes} you={you} asOf={totals.asOf} />

      {totals.notCounted > 0.005 && (
        <p className="mt-3 rounded-md border border-border bg-secondary/60 p-3 text-sm text-muted-foreground">
          {you ? "You're" : "The player is"} inactive, so {formatMoney(totals.notCounted)} of unpaid
          charges isn't counted. Only what {you ? "you" : "they"} already paid counts.
        </p>
      )}

      {children}

      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <OpenAmount
          label={
            owes < 0
              ? you
                ? "Your credit"
                : "Player has credit"
              : you
                ? "You still have to pay"
                : "Player still has to pay"
          }
          amount={-owes}
          detail={owes < 0 ? "Paid more than charged" : "Total charged minus total paid"}
        />
        <OpenAmount
          label="Club still has to repay"
          amount={loanLeft}
          detail={
            loanLeft > 0
              ? `Of ${formatMoney(loaned)} ${you ? "you" : "the player"} lent the club`
              : loaned > 0
                ? "Every loan is repaid"
                : `${you ? "You haven't" : "The player hasn't"} lent the club money`
          }
        />
      </div>

      <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat
          label="Total charged"
          value={formatMoney(charged)}
          hint="Monthly fees and other charges"
        />
        <Stat label="Total paid" value={formatMoney(paid)} hint="Monthly and one-time payments" />
        <Stat
          label="Total loan"
          value={formatMoney(loaned)}
          hint={`Money ${you ? "you" : "the player"} lent the club`}
        />
        <Stat
          label="Total repayment"
          value={formatMoney(repaid)}
          hint="Loans the club has paid back"
        />
      </div>
    </div>
  );
}

/**
 * The single figure to settle: loans the club still has to repay minus what the
 * player still owes. Positive: the club pays the player. Negative: the player pays.
 */
function NetBalance({
  loanLeft,
  owes,
  you,
  asOf,
}: {
  loanLeft: number;
  owes: number;
  you: boolean;
  asOf: string;
}) {
  const net = loanLeft - owes;
  const settled = Math.abs(net) < 0.005;
  const title = settled
    ? "All settled"
    : net > 0
      ? you
        ? "The club owes you"
        : "Payable to the player"
      : you
        ? "You owe the club"
        : "Receivable from the player";
  const explain = settled
    ? "Nothing to pay either way."
    : net > 0
      ? `The club pays this to ${you ? "you" : "the player"}.`
      : `${you ? "You pay" : "The player pays"} this to the club.`;
  const gets = net > 0;
  const tone = settled ? "text-navy" : gets ? "text-emerald-700" : "text-ball";
  return (
    <div
      className={`rounded-md border p-6 ${settled ? "border-border bg-card" : gets ? "border-emerald-600/30 bg-emerald-50" : "border-ball/40 bg-ball/5"}`}
    >
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm font-semibold text-muted-foreground">
            Net balance
            <span className="rounded-full bg-white/80 px-2.5 py-0.5 text-xs font-medium ring-1 ring-border">
              As of today, {formatDate(asOf)}
            </span>
          </p>
          <p className="mt-2 font-display text-2xl font-semibold text-navy">{title}</p>
          <p className={`mt-1 font-display text-6xl leading-none font-bold tabular-nums ${tone}`}>
            {settled ? "" : gets ? "+" : "−"}
            {formatMoney(Math.abs(net))}
          </p>
          <p className="mt-2 text-sm text-muted-foreground">{explain}</p>
        </div>
        <dl className="grid grid-cols-[auto_auto] gap-x-4 gap-y-1 text-sm tabular-nums">
          <dt className="text-muted-foreground">Club still has to repay</dt>
          <dd className="text-right font-semibold text-emerald-700">+{formatMoney(loanLeft)}</dd>
          <dt className="text-muted-foreground">
            {owes < 0
              ? you
                ? "Your credit"
                : "Player credit"
              : you
                ? "You still have to pay"
                : "Player still has to pay"}
          </dt>
          <dd className={`text-right font-semibold ${owes < 0 ? "text-emerald-700" : "text-ball"}`}>
            {owes < 0 ? "+" : "−"}
            {formatMoney(Math.abs(owes))}
          </dd>
          <dt className="border-t border-border pt-1 font-semibold text-navy">Net</dt>
          <dd className={`border-t border-border pt-1 text-right font-bold ${tone}`}>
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
function OpenAmount({ label, amount, detail }: { label: string; amount: number; detail: string }) {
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
