import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { Package, Receipt, UserRound, Wallet } from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import { formatDate, formatMoney, formatReference, today } from "@/lib/admin";
import { PushPrompt } from "@/components/PushNotifications";
import { AssignedToMeCard } from "@/components/work-tasks";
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

      {!subject.readOnly && (
        <PushPrompt
          accountLink={
            <Link to="/portal/account" className="font-semibold underline underline-offset-4">
              Show me how
            </Link>
          }
        />
      )}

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

      <AssignedToMeCard
        playerId={subject.playerId}
        readOnly={subject.readOnly}
        allLink={
          <Link
            to="/portal/todo"
            className="text-sm text-muted-foreground underline-offset-4 hover:text-navy hover:underline"
          >
            All my work
          </Link>
        }
      />
      <MyEquipment playerId={subject.playerId} />
    </div>
  );
}

/** Club items lent to this player and not returned yet. */
function MyEquipment({ playerId }: { playerId: string | null }) {
  const { data } = useQuery({
    queryKey: ["portal", "equipment", playerId],
    enabled: !!playerId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("logistics_loans")
        .select("id, quantity, given_on, due_on, item:logistics_items(name)")
        .eq("player_id", playerId!)
        .is("returned_on", null)
        .order("given_on", { ascending: false });
      if (error) throw error;
      return data;
    },
  });
  if (!data || data.length === 0) return null;
  const now = today();
  return (
    <section className="mt-10">
      <h3 className="flex items-center gap-2 text-xl text-navy">
        <Package className="size-5 text-primary" aria-hidden /> Club equipment with you
      </h3>
      <ul className="mt-3 divide-y divide-border rounded-md border border-border bg-card">
        {data.map((l) => {
          const overdue = l.due_on && l.due_on < now;
          return (
            <li key={l.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
              <span className="font-semibold text-navy">
                {l.quantity > 1 && `${l.quantity} × `}
                {l.item?.name ?? "Item"}
              </span>
              <span className="text-sm text-muted-foreground">
                Given {formatDate(l.given_on)}
                {l.due_on && (
                  <span className={overdue ? "font-semibold text-ball" : undefined}>
                    {" "}
                    · return by {formatDate(l.due_on)}
                    {overdue && " (overdue)"}
                  </span>
                )}
              </span>
            </li>
          );
        })}
      </ul>
    </section>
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
