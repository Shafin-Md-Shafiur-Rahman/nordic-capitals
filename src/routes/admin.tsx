import {
  createFileRoute,
  Link,
  Outlet,
  redirect,
  useNavigate,
  useRouter,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  BarChart3,
  Bell,
  MailPlus,
  Inbox,
  ListTodo,
  TrendingUp,
  Cake,
  HandCoins,
  ClipboardList,
  Contact,
  Link2,
  Package,
  Building2,
  CalendarClock,
  CalendarDays,
  CreditCard,
  ExternalLink,
  FileText,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Menu,
  Megaphone,
  MessageSquareQuote,
  Receipt,
  Repeat,
  ShieldCheck,
  SlidersHorizontal,
  UserPlus,
  Users,
  UserRound,
  UsersRound,
  Wallet,
  X,
  Handshake,
  Images,
  Newspaper,
  Trophy,
} from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { ClubBadge } from "@/components/site/ClubBadge";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import {
  canUse,
  canUseDashboard,
  getAccount,
  isPlayer,
  isSuperAdmin,
  type Account,
  type Module,
} from "@/lib/account";
import { useClubProfile } from "@/lib/club-profile";

// The role is checked again on every page change; reuse a recent answer so
// moving between dashboard pages doesn't flash a loading screen. Any sign-in
// change clears it, and the database enforces access on every request anyway.
let cachedAccount: { account: Account | null; at: number } | null = null;
const ACCOUNT_CACHE_MS = 60_000;

async function loadAccount() {
  if (cachedAccount && Date.now() - cachedAccount.at < ACCOUNT_CACHE_MS)
    return cachedAccount.account;
  const account = await getAccount();
  cachedAccount = { account, at: Date.now() };
  return account;
}

supabase.auth.onAuthStateChange((event) => {
  if (event !== "TOKEN_REFRESHED") cachedAccount = null;
});

export const Route = createFileRoute("/admin")({
  // The session is kept in the browser, so the server can't check it.
  ssr: false,
  beforeLoad: async () => {
    const account = await loadAccount();
    if (!account) throw redirect({ to: "/signin", replace: true });
    return { account };
  },
  head: () => ({
    meta: [
      { title: "Dashboard — Nordic Capitals" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: AdminLayout,
  pendingComponent: () => <AdminMessage title="Checking your access…" />,
  errorComponent: AdminError,
});

// Add a link here for each new dashboard page (src/routes/admin.<name>.tsx).
// "super" pages are for super admins only; the others need their module
// switched on in Permissions. The database enforces both.
type NavItem = {
  to: string;
  label: string;
  icon: typeof Users;
  access: Module | "super" | "all" | "tasks_or_mine";
  group: "Overview" | "People" | "Money" | "Website" | "Settings";
};
const nav = [
  {
    to: "/admin",
    label: "Dashboard",
    icon: LayoutDashboard,
    access: "dashboard",
    group: "Overview",
  },
  { to: "/admin/players", label: "Players", icon: Users, access: "players", group: "People" },
  {
    to: "/admin/registrations",
    label: "Registrations",
    icon: UserPlus,
    access: "registrations",
    group: "People",
  },
  { to: "/admin/forms", label: "Forms", icon: ClipboardList, access: "forms", group: "People" },
  {
    to: "/admin/club-contacts",
    label: "Club communication",
    icon: Contact,
    access: "club_contacts",
    group: "People",
  },
  {
    to: "/admin/birthdays",
    label: "Birthdays",
    icon: Cake,
    access: "birthdays",
    group: "People",
  },
  {
    to: "/admin/communication",
    label: "Communication",
    icon: MailPlus,
    access: "communication",
    group: "People",
  },
  {
    to: "/admin/inbox",
    label: "Contact messages",
    icon: Inbox,
    access: "inbox",
    group: "People",
  },
  {
    to: "/admin/tasks",
    label: "Work to do",
    icon: ListTodo,
    access: "tasks_or_mine",
    group: "People",
  },
  {
    to: "/admin/payment-record",
    label: "Payment record",
    icon: HandCoins,
    access: "payment_record",
    group: "Money",
  },
  { to: "/admin/reports", label: "Due report", icon: FileText, access: "reports", group: "Money" },
  {
    to: "/admin/year-end",
    label: "Year-end balances",
    icon: CalendarClock,
    access: "year_end",
    group: "Money",
  },
  { to: "/admin/finance", label: "Financial", icon: Wallet, access: "finance", group: "Money" },
  {
    to: "/admin/budget",
    label: "Budget projection",
    icon: TrendingUp,
    access: "budget",
    group: "Money",
  },
  {
    to: "/admin/claims",
    label: "Expense claims",
    icon: Receipt,
    access: "expense_claims",
    group: "Money",
  },
  {
    to: "/admin/subscriptions",
    label: "Subscriptions",
    icon: Repeat,
    access: "subscriptions",
    group: "Money",
  },
  {
    to: "/admin/logistics",
    label: "Logistics",
    icon: Package,
    access: "logistics",
    group: "Money",
  },
  {
    to: "/admin/notifications",
    label: "Notifications",
    icon: Bell,
    access: "notifications",
    group: "People",
  },
  {
    to: "/admin/management",
    label: "Management",
    icon: UsersRound,
    access: "management",
    group: "Website",
  },
  {
    to: "/admin/events",
    label: "Matches",
    icon: CalendarDays,
    access: "matches",
    group: "Website",
  },
  {
    to: "/admin/performance",
    label: "Performance",
    icon: BarChart3,
    access: "performance",
    group: "Website",
  },
  {
    to: "/admin/news",
    label: "Club news",
    icon: Newspaper,
    access: "news",
    group: "Website",
  },
  {
    to: "/admin/achievements",
    label: "Achievements",
    icon: Trophy,
    access: "achievements",
    group: "Website",
  },
  {
    to: "/admin/speeches",
    label: "Public speech",
    icon: MessageSquareQuote,
    access: "management",
    group: "Website",
  },
  {
    to: "/admin/home-pictures",
    label: "Home pictures",
    icon: Images,
    access: "home_pictures",
    group: "Website",
  },
  {
    to: "/admin/menu-links",
    label: "Menu links",
    icon: Link2,
    access: "menu_links",
    group: "Website",
  },
  {
    to: "/admin/partners",
    label: "Media partners",
    icon: Megaphone,
    access: "partners",
    group: "Website",
  },
  {
    to: "/admin/sponsors",
    label: "Sponsorship",
    icon: Handshake,
    access: "sponsors",
    group: "Website",
  },
  {
    to: "/admin/permissions",
    label: "Permissions",
    icon: SlidersHorizontal,
    access: "permissions",
    group: "Settings",
  },
  {
    to: "/admin/payment-account",
    label: "Payment account",
    icon: CreditCard,
    access: "payment_account",
    group: "Settings",
  },
  { to: "/admin/club", label: "Club", icon: Building2, access: "club", group: "Settings" },
  { to: "/admin/admins", label: "Admins", icon: ShieldCheck, access: "admins", group: "Settings" },
  { to: "/admin/account", label: "My account", icon: KeyRound, access: "all", group: "Settings" },
] as const satisfies readonly NavItem[];

function canSee(account: Account, access: NavItem["access"]) {
  if (access === "all") return true;
  // Anyone linked to a player sees their own work there; task admins see everyone's.
  if (access === "tasks_or_mine") return canUse(account, "tasks") || !!account.playerId;
  if (access === "super") return isSuperAdmin(account);
  return canUse(account, access);
}

// The sidebar is navy, like the club badge; the active page gets a gold marker.
const navLink =
  "group relative flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-white/70 transition-colors hover:bg-white/8 hover:text-white focus-visible:outline-2 focus-visible:outline-gold data-[status=active]:bg-white/12 data-[status=active]:text-white data-[status=active]:shadow-[inset_3px_0_0_var(--gold)]";
const navGroups = ["Overview", "People", "Money", "Website", "Settings"] as const;

function AdminLayout() {
  const { account } = Route.useRouteContext();
  const navigate = useNavigate();
  const signOut = useSignOut();
  const queryClient = useQueryClient();
  const hasAccess = canUseDashboard(account);
  const superAdmin = isSuperAdmin(account);
  const club = useClubProfile();
  const [menuOpen, setMenuOpen] = useState(false);
  const { data: pending = {} } = usePendingCounts(account);
  const pendingTotal = Object.values(pending).reduce((sum, n) => sum + n, 0);

  // Add this month's subscription fees to players who don't have them yet.
  // The database skips charges that already exist, so running it on every visit is safe.
  useEffect(() => {
    if (!hasAccess || !canUse(account, "players")) return;
    void supabase.rpc("generate_subscription_charges").then(({ data, error }) => {
      if (error) console.error("Could not add this month's subscription fees", error);
      else if (data) void queryClient.invalidateQueries();
    });
  }, [hasAccess, account, queryClient]);

  // Leave the dashboard if the session ends, including from another tab.
  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT") void navigate({ to: "/signin", replace: true });
    });
    return () => data.subscription.unsubscribe();
  }, [navigate]);

  if (!hasAccess && isPlayer(account)) {
    return (
      <AdminMessage title="This is the admin dashboard">
        <p className="text-muted-foreground">Your player page has your profile and payments.</p>
        <Button asChild>
          <Link to="/portal">Go to my player page</Link>
        </Button>
      </AdminMessage>
    );
  }

  if (!hasAccess) {
    return (
      <AdminMessage title="No dashboard access">
        <p className="text-muted-foreground">
          {account.role && !account.isActive
            ? `${account.email} has been switched off by a super admin.`
            : `${account.email} isn't a club admin.`}{" "}
          Sign out to use a different account.
        </p>
        <SignOutButton {...signOut} />
      </AdminMessage>
    );
  }

  return (
    <div className="min-h-screen bg-background md:grid md:grid-cols-[16.5rem_minmax(0,1fr)]">
      <aside className="bg-[#04102e] text-white md:sticky md:top-0 md:flex md:h-screen md:flex-col md:overflow-y-auto">
        <div className="flex items-center gap-3 px-5 py-4 md:py-6">
          <ClubBadge className="size-10 shrink-0" src={club?.logoUrl} />
          <div className="min-w-0 flex-1">
            <p className="truncate font-display text-base leading-tight text-white">
              {club?.clubName ?? "Nordic Capitals"}
            </p>
          </div>
          <button
            type="button"
            className="relative rounded-lg p-2 text-white/80 hover:bg-white/10 md:hidden"
            aria-expanded={menuOpen}
            aria-controls="admin-nav"
            aria-label={menuOpen ? "Close menu" : "Open menu"}
            onClick={() => setMenuOpen((v) => !v)}
          >
            {menuOpen ? <X className="size-5" /> : <Menu className="size-5" />}
            {!menuOpen && pendingTotal > 0 && (
              <span
                className="absolute top-1 right-1 size-2.5 rounded-full bg-gold ring-2 ring-navy"
                aria-hidden
              />
            )}
          </button>
        </div>

        <nav
          id="admin-nav"
          aria-label="Dashboard"
          className={`${menuOpen ? "block" : "hidden"} space-y-5 px-3 pb-4 md:block`}
        >
          {navGroups.map((group) => {
            const items = nav.filter(
              (item) => item.group === group && canSee(account, item.access),
            );
            if (items.length === 0) return null;
            return (
              <div key={group}>
                <p className="px-3 pb-1.5 text-[0.6875rem] font-semibold tracking-wider text-white/40 uppercase">
                  {group}
                </p>
                <div className="space-y-0.5">
                  {items.map(({ to, label, icon: Icon }) => (
                    <Link
                      key={to}
                      to={to}
                      activeOptions={{ exact: to === "/admin" }}
                      className={navLink}
                      onClick={() => setMenuOpen(false)}
                    >
                      <Icon
                        className="size-[1.125rem] text-white/50 transition-colors group-hover:text-white group-data-[status=active]:text-gold"
                        aria-hidden
                      />
                      {label}
                      {pending[to] ? (
                        <span
                          className="ml-auto min-w-6 rounded-full bg-gold px-1.5 py-0.5 text-center text-xs font-bold text-navy tabular-nums"
                          aria-label={`${pending[to]} waiting`}
                        >
                          {pending[to]}
                        </span>
                      ) : null}
                    </Link>
                  ))}
                </div>
              </div>
            );
          })}
          <Link to="/" className={navLink}>
            <ExternalLink className="size-[1.125rem] text-white/50" aria-hidden />
            View website
          </Link>
        </nav>

        {account.playerId && (
          <div className={`${menuOpen ? "block" : "hidden"} px-3 pb-3 md:mt-auto md:block`}>
            <Link
              to="/portal"
              className="flex items-center justify-center gap-2 rounded-md border border-gold/60 px-3 py-2 text-sm font-semibold text-gold transition-colors hover:bg-gold hover:text-navy"
            >
              <UserRound className="size-4" aria-hidden /> Act as player
            </Link>
          </div>
        )}
        <div
          className={`${menuOpen ? "flex" : "hidden"} items-center gap-3 border-t border-white/10 px-4 py-4 ${account.playerId ? "" : "md:mt-auto"} md:flex`}
        >
          <span
            aria-hidden
            className="flex size-9 shrink-0 items-center justify-center rounded-full bg-gold font-display text-sm text-navy"
          >
            {account.email.slice(0, 1).toUpperCase()}
          </span>
          <div className="min-w-0 flex-1 text-sm">
            <p className="truncate font-medium text-white" title={account.email}>
              {account.email}
            </p>
            <p className="text-xs text-white/50">
              {superAdmin ? "Super admin" : "Admin"}
              {account.playerId && ", also a player"}
            </p>
          </div>
          <Button
            variant="ghost"
            size="icon"
            className="text-white/70 hover:bg-white/10 hover:text-white"
            aria-label="Sign out"
            title="Sign out"
            disabled={signOut.pending}
            onClick={signOut.signOut}
          >
            <LogOut aria-hidden />
          </Button>
        </div>
      </aside>

      <div className="min-w-0">
        <div className="mx-auto max-w-6xl px-5 py-8 md:px-10 md:py-10">
          <Outlet />
        </div>
      </div>
    </div>
  );
}

function useSignOut() {
  const navigate = useNavigate();
  const [pending, setPending] = useState(false);

  async function signOut() {
    setPending(true);
    const { error } = await supabase.auth.signOut({ scope: "local" });
    setPending(false);
    if (error) {
      toast.error("You're still signed in. Check your connection and try again.");
      return;
    }
    // The error screen replaces AdminLayout, so its session listener isn't running there.
    await navigate({ to: "/signin", replace: true });
  }

  return { pending, signOut };
}

function SignOutButton({ pending, signOut }: ReturnType<typeof useSignOut>) {
  return (
    <Button variant="secondary" disabled={pending} onClick={signOut}>
      <LogOut aria-hidden />
      {pending ? "Signing out…" : "Sign out"}
    </Button>
  );
}

function AdminMessage({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="flex min-h-screen items-center px-5">
      <div className="mx-auto w-full max-w-md space-y-4">
        <h1 className="text-3xl">{title}</h1>
        {children}
      </div>
    </div>
  );
}

function AdminError({ error, reset }: ErrorComponentProps) {
  const router = useRouter();
  const signOut = useSignOut();

  useEffect(() => console.error(error), [error]);

  return (
    <AdminMessage title="Dashboard unavailable">
      <p className="text-muted-foreground">
        Your access couldn't be checked. Check your connection and try again.
      </p>
      <div className="flex flex-wrap gap-3">
        <Button
          onClick={() => {
            reset();
            void router.invalidate();
          }}
        >
          Try again
        </Button>
        <SignOutButton {...signOut} />
        <Button asChild variant="secondary">
          <Link to="/">View site</Link>
        </Button>
      </div>
    </AdminMessage>
  );
}

/**
 * Items waiting for an admin: new registrations, expense claims, unread contact
 * messages and every work task not finished yet. Shown as a count next to the
 * menu entry. Refreshes every minute and after any change.
 */
function usePendingCounts(account: Account) {
  const registrations = canUse(account, "registrations");
  const claims = canUse(account, "expense_claims");
  const inbox = canUse(account, "inbox");
  const tasks = canUse(account, "tasks");
  const playerId = account.playerId;
  return useQuery({
    queryKey: ["pending-counts", registrations, claims, inbox, tasks, playerId],
    refetchInterval: 60 * 1000,
    queryFn: async () => {
      const [r, c, m, t, mine] = await Promise.all([
        registrations
          ? supabase
              .from("players")
              .select("id", { count: "exact", head: true })
              .eq("status", "pending")
          : null,
        claims
          ? supabase
              .from("expense_claims")
              .select("id", { count: "exact", head: true })
              .eq("status", "pending")
          : null,
        inbox
          ? supabase
              .from("contact_messages")
              .select("id", { count: "exact", head: true })
              .is("read_at", null)
          : null,
        tasks
          ? supabase
              .from("work_tasks")
              .select("id", { count: "exact", head: true })
              .neq("status", "finished")
          : null,
        playerId ? supabase.rpc("player_work_tasks", { p_player_id: playerId }) : null,
      ]);
      const counts: Record<string, number> = {};
      if (r?.count) counts["/admin/registrations"] = r.count;
      if (c?.count) counts["/admin/claims"] = c.count;
      if (m?.count) counts["/admin/inbox"] = m.count;
      // Every task not finished yet. Without the Tasks menu: just my own.
      const myOpen = (mine?.data ?? []).filter((x) => x.status !== "finished").length;
      const tasksOpen = tasks ? (t?.count ?? 0) : myOpen;
      if (tasksOpen) counts["/admin/tasks"] = tasksOpen;
      return counts;
    },
  });
}
