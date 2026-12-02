import { createFileRoute, Link, Outlet, redirect, useNavigate } from "@tanstack/react-router";
import { KeyRound, LayoutDashboard, LogOut, Receipt, UserRound } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { canUse, canUseDashboard, getAccount, hasPlayerPage } from "@/lib/account";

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

const tab =
  "inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold text-muted-foreground transition-colors hover:text-navy data-[status=active]:bg-card data-[status=active]:text-navy data-[status=active]:shadow-card";

function PortalLayout() {
  const { account } = Route.useRouteContext();
  const navigate = useNavigate();
  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT") void navigate({ to: "/signin", replace: true });
    });
    return () => data.subscription.unsubscribe();
  }, [navigate]);

  async function signOut() {
    setSigningOut(true);
    const { error } = await supabase.auth.signOut({ scope: "local" });
    setSigningOut(false);
    if (error) toast.error("You're still signed in. Try again.");
    else void navigate({ to: "/signin", replace: true });
  }

  const player = hasPlayerPage(account);

  return (
    <div className="mx-auto max-w-5xl px-4 py-10">
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-navy via-[oklch(0.33_0.13_263)] to-primary p-6 text-white shadow-card sm:p-8">
        <div
          aria-hidden
          className="pointer-events-none absolute -top-16 -right-16 size-56 rounded-full bg-sky/25 blur-2xl"
        />
        <div className="relative flex flex-wrap items-center justify-between gap-5">
          <div className="flex min-w-0 items-center gap-4">
            <span
              aria-hidden
              className="flex size-14 shrink-0 items-center justify-center rounded-full bg-gold font-display text-xl text-navy ring-4 ring-white/20"
            >
              {account.email.slice(0, 1).toUpperCase()}
            </span>
            <div className="min-w-0">
              <p className="text-sm font-medium text-sky">Player portal</p>
              <h1 className="text-2xl text-white sm:text-3xl">My player page</h1>
              <p className="truncate text-sm text-white/70">{account.email}</p>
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
            <Button
              variant="secondary"
              className="border-white/20 bg-white/10 text-white hover:bg-white/20"
              disabled={signingOut}
              onClick={signOut}
            >
              <LogOut aria-hidden /> {signingOut ? "Signing out…" : "Sign out"}
            </Button>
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
            className="mt-6 inline-flex flex-wrap gap-1 rounded-xl bg-muted p-1 ring-1 ring-border"
          >
            {(canUse(account, "my_profile") || canUse(account, "my_payments")) && (
              <Link to="/portal" activeOptions={{ exact: true }} className={tab}>
                <UserRound className="size-4" aria-hidden /> Profile and payments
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
            <Outlet />
          </div>
        </>
      )}
    </div>
  );
}
