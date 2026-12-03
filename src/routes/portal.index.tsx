import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { Receipt, UserRound, Wallet } from "lucide-react";

import { formatMoney, formatReference } from "@/lib/admin";
import { myPaymentsQuery, myPlayerQuery } from "@/lib/portal";
import { usePortalSubject } from "@/lib/portal-subject";

export const Route = createFileRoute("/portal/")({
  component: PortalHome,
});

function greeting() {
  const hour = Number(
    new Intl.DateTimeFormat("en-GB", { hour: "numeric", timeZone: "Europe/Helsinki" }).format(
      new Date(),
    ),
  );
  return hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
}

/** "MD SHAFIUR RAHMAN" -> "Shafiur Rahman", "Md Jobaer" -> "Jobaer". */
function callName(firstName: string) {
  const name =
    firstName.trim().replace(/^(md|mohammad|mohammed|muhammad|sk)\.?\s+/i, "") || firstName;
  return name === name.toUpperCase()
    ? name.toLowerCase().replace(/\b\p{L}/gu, (c) => c.toUpperCase())
    : name;
}

const card =
  "group flex flex-col rounded-md border border-border bg-card p-5 transition-colors hover:border-navy focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";

export function PortalHome() {
  const subject = usePortalSubject();
  const showProfile = subject.can("my_profile");
  const showPayments = subject.can("my_payments");
  const showExpenses = subject.can("submit_expenses");
  const { data: me } = useQuery(myPlayerQuery(subject.playerId));
  const { data: payments } = useQuery({
    ...myPaymentsQuery(subject.playerId),
    enabled: showPayments,
  });

  const missing = me
    ? [
        !me.photo_path && "a profile photo",
        !me.phone && "your phone number",
        !me.whatsapp && "your WhatsApp number",
        !me.playing_role && "your playing role",
      ].filter(Boolean)
    : [];

  return (
    <div>
      <h2 className="text-3xl text-navy">
        {greeting()}
        {me ? `, ${callName(me.first_name)}` : ""}!
      </h2>
      <p className="mt-2 max-w-2xl text-lg text-muted-foreground">
        Welcome to your player page. Here you can keep your details up to date, see what you've paid
        and claim back money you spent for the club.
      </p>

      {showProfile && missing.length > 0 && (
        <p className="mt-6 rounded-md border border-gold/60 bg-gold/10 p-4 text-sm">
          Your profile is missing {missing.join(", ")}.{" "}
          <Link to="/portal/profile" className="font-semibold underline underline-offset-4">
            Complete your profile
          </Link>
        </p>
      )}

      <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {showPayments && (
          <CardLink to="/portal/payments">
            <Wallet className="size-5 text-primary" aria-hidden />
            <p className="mt-3 text-sm text-muted-foreground">
              {payments && payments.due > 0 ? "Due now" : "Payments"}
            </p>
            <p
              className={`font-display text-3xl font-semibold ${payments && payments.due > 0 ? "text-ball" : "text-navy"}`}
            >
              {payments ? formatMoney(Math.max(payments.due, 0)) : "…"}
            </p>
            <p className="mt-auto pt-3 text-sm text-muted-foreground">
              {me ? `Reference ${formatReference(me.reference_number)}` : "See your history"}
            </p>
          </CardLink>
        )}
        {showProfile && (
          <CardLink to="/portal/profile">
            <UserRound className="size-5 text-primary" aria-hidden />
            <p className="mt-3 text-sm text-muted-foreground">Profile</p>
            <p className="font-display text-3xl font-semibold text-navy">My details</p>
            <p className="mt-auto pt-3 text-sm text-muted-foreground">
              Phone, address, playing style and photo
            </p>
          </CardLink>
        )}
        {showExpenses && (
          <CardLink to="/portal/expenses">
            <Receipt className="size-5 text-primary" aria-hidden />
            <p className="mt-3 text-sm text-muted-foreground">Expenses</p>
            <p className="font-display text-3xl font-semibold text-navy">Claim money back</p>
            <p className="mt-auto pt-3 text-sm text-muted-foreground">
              Upload a receipt for something you paid for the club
            </p>
          </CardLink>
        )}
      </div>
    </div>
  );
}

/** A shortcut card; plain (not a link) in the dashboard's read-only preview. */
function CardLink({
  to,
  children,
}: {
  to: "/portal/payments" | "/portal/profile" | "/portal/expenses";
  children: ReactNode;
}) {
  const { readOnly } = usePortalSubject();
  if (readOnly) return <div className={card}>{children}</div>;
  return (
    <Link to={to} className={card}>
      {children}
    </Link>
  );
}
