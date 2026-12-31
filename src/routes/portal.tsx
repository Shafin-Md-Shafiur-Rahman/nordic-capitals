import { createFileRoute, Link, Outlet, redirect, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";

import { useMyTasks } from "@/components/work-tasks";
import {
  BarChart3,
  CalendarDays,
  Home,
  KeyRound,
  LayoutDashboard,
  ListTodo,
  Receipt,
  UserRound,
  Wallet,
} from "lucide-react";
import { useEffect } from "react";

import { ReferenceLine } from "@/components/ReferenceLine";
import { Initials } from "@/components/site/Initials";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { canUse, canUseDashboard, getAccount, hasPlayerPage } from "@/lib/account";
import { leadershipLabels, playingRoleLabels, squadPhotoUrl } from "@/lib/players";
import { myPlayerQuery } from "@/lib/portal";
import { PortalSubjectProvider } from "@/lib/portal-subject";

// The player's own page: profile, payments and expense claims.
// The database only returns the signed-in player's own rows.
export const Route = createFileRoute("/portal")({
  ssr: false,
  beforeLoad: async () => {
    const account = await getAccount();
    if (!account) throw redirect({ to: "/signin", replace: true });
    return { account };
  },
  head: () => ({
    meta: [
      { title: "My player page — Nordic Capitals" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: PortalLayout,
  pendingComponent: () => (
    <p className="mx-auto max-w-4xl px-4 py-16 text-muted-foreground" role="status">
      Loading…
    </p>
  ),
});

// On phones the tabs sit in an even grid, icon above label; from sm up they
// line up in one row.
const tab =
  "relative flex min-w-0 flex-col items-center justify-center gap-1 rounded-lg px-1 py-2 text-[0.7rem] leading-tight font-semibold text-muted-foreground transition-colors hover:text-navy data-[status=active]:bg-card data-[status=active]:text-navy data-[status=active]:shadow-card sm:flex-row sm:gap-2 sm:px-4 sm:text-sm [&>svg]:size-5 sm:[&>svg]:size-4";

function PortalLayout() {
  const { account } = Route.useRouteContext();
  const navigate = useNavigate();

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT") void navigate({ to: "/signin", replace: true });
    });
    return () => data.subscription.unsubscribe();
  }, [navigate]);

  const player = hasPlayerPage(account);
  const { data: me } = useQuery({ ...myPlayerQuery(account.playerId), enabled: player });
  const photo = squadPhotoUrl(me?.photo_path);
  const fullName = me ? `${me.first_name} ${me.last_name}` : null;
  const details = me
    ? [
        me.leadership && leadershipLabels[me.leadership],
        me.playing_role && playingRoleLabels[me.playing_role],
      ].filter(Boolean)
    : [];

  return (
    <div className="mx-auto max-w-5xl px-4 py-10">
      <div className="relative overflow-hidden rounded-md bg-[#04102e] p-6 text-white sm:p-8">
        <div
          aria-hidden
          className="pointer-events-none absolute -top-16 -right-16 size-56 rounded-full bg-sky/25 blur-2xl"
        />
        <div className="relative flex flex-wrap items-center justify-between gap-5">
          <div className="flex min-w-0 items-center gap-5">
            {photo ? (
              <img
                src={photo}
                alt=""
                className="size-20 shrink-0 rounded-full object-cover ring-4 ring-white/25 sm:size-24"
              />
            ) : fullName ? (
              <Initials
                name={fullName}
                className="size-20 text-3xl ring-4 ring-white/25 sm:size-24"
              />
            ) : (
              <span
                aria-hidden
                className="flex size-20 shrink-0 items-center justify-center rounded-full bg-gold font-display text-3xl text-navy ring-4 ring-white/25"
              >
                {account.email.slice(0, 1).toUpperCase()}
              </span>
            )}
            <div className="min-w-0">
              <p className="text-sm font-medium text-sky">Welcome back</p>
              <h1 className="truncate text-3xl text-white sm:text-4xl">
                {fullName ?? "My player page"}
              </h1>
              <p className="truncate text-sm text-white/70">
                {details.length ? details.join(", ") : account.email}
              </p>
              {me && <ReferenceLine reference={me.reference_number} />}
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {canUseDashboard(account) && (
              <Button asChild className="bg-gold text-navy hover:bg-gold/90">
                <Link to="/admin">
                  <LayoutDashboard aria-hidden /> Act as admin
                </Link>
              </Button>
            )}
          </div>
        </div>
      </div>

      {!player ? (
        <p className="mt-10 rounded-xl border border-border bg-card shadow-card p-6">
          {account.role && !account.isActive
            ? "Your account has been switched off. Contact the club if you think this is a mistake."
            : canUseDashboard(account)
              ? "This admin account isn't linked to a player. To use the player page too, open your player profile in the dashboard and create a sign-in link for it with this email address."
              : "This account isn't linked to a player yet. Contact the club."}
        </p>
      ) : (
        <>
          <nav
            aria-label="Player page"
            className={cn(
              "mt-6 grid gap-1 rounded-xl bg-muted p-1 ring-1 ring-border sm:inline-flex sm:flex-wrap",
              // 5 or 6 tabs: 3 a row; 7 or 8: 4 a row.
              5 +
                Number(canUse(account, "my_profile")) +
                Number(canUse(account, "my_payments")) +
                Number(canUse(account, "submit_expenses")) >
                6
                ? "grid-cols-4"
                : "grid-cols-3",
            )}
          >
            <Link to="/portal" activeOptions={{ exact: true }} className={tab}>
              <Home className="size-4" aria-hidden /> Home
            </Link>
            <Link to="/portal/matches" className={tab}>
              <CalendarDays className="size-4" aria-hidden /> Matches
            </Link>
            <Link to="/portal/todo" className={tab}>
              <ListTodo className="size-4" aria-hidden /> To do
              <OpenTaskCount playerId={account.playerId} />
            </Link>
            <Link to="/portal/performance" className={tab}>
              <BarChart3 className="size-4" aria-hidden /> Performance
            </Link>
            {canUse(account, "my_profile") && (
              <Link to="/portal/profile" className={tab}>
                <UserRound className="size-4" aria-hidden /> Profile
              </Link>
            )}
            {canUse(account, "my_payments") && (
              <Link to="/portal/payments" className={tab}>
                <Wallet className="size-4" aria-hidden /> Payments
              </Link>
            )}
            {canUse(account, "submit_expenses") && (
              <Link to="/portal/expenses" className={tab}>
                <Receipt className="size-4" aria-hidden /> Expenses
              </Link>
            )}
            <Link to="/portal/account" className={tab}>
              <KeyRound className="size-4" aria-hidden /> Password
            </Link>
          </nav>
          <div className="mt-8">
            <PortalSubjectProvider
              value={{
                playerId: account.playerId,
                userId: account.userId,
                readOnly: false,
                can: (module) => canUse(account, module),
              }}
            >
              <Outlet />
            </PortalSubjectProvider>
          </div>
        </>
      )}
    </div>
  );
}

/** Tasks not finished yet (open, done or received), shown on the To do tab. */
function OpenTaskCount({ playerId }: { playerId: string | null }) {
  const { data } = useMyTasks(playerId);
  const open = data?.filter((t) => t.status !== "finished").length ?? 0;
  if (!open) return null;
  return (
    <span
      aria-label={`${open} not finished`}
      className="absolute top-1 right-1 rounded-full bg-gold px-1.5 text-[0.65rem] leading-4 font-bold text-navy sm:static sm:text-xs sm:leading-5"
    >
      {open}
    </span>
  );
}
