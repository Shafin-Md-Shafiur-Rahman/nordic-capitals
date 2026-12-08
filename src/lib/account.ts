import { isAuthRetryableFetchError } from "@supabase/supabase-js";
import { z } from "zod";

import { supabase } from "@/integrations/supabase/client";

const roleRowSchema = z
  .object({ role: z.enum(["super_admin", "admin", "player"]), is_active: z.boolean() })
  .nullable();

export type AppRole = NonNullable<z.infer<typeof roleRowSchema>>["role"];
export type Account = {
  userId: string;
  email: string;
  role: AppRole | null;
  isActive: boolean;
  /** Modules this account may use (see role_module_access). Super admins get all. */
  modules: ReadonlySet<Module>;
  /** The player this account is linked to; admins can be players too. */
  playerId: string | null;
};

// One permission per dashboard menu item, in menu order.
export const adminModules = [
  "dashboard",
  "players",
  "registrations",
  "forms",
  "club_contacts",
  "birthdays",
  "communication",
  "inbox",
  "tasks",
  "notifications",
  "payment_record",
  "reports",
  "year_end",
  "finance",
  "budget",
  "expense_claims",
  "subscriptions",
  "logistics",
  "management",
  "matches",
  "performance",
  "news",
  "achievements",
  "home_pictures",
  "menu_links",
  "partners",
  "sponsors",
  "permissions",
  "payment_account",
  "club",
  "admins",
] as const;
export const playerModules = ["my_profile", "my_payments", "submit_expenses"] as const;
export type Module = (typeof adminModules)[number] | (typeof playerModules)[number];

export const moduleLabels: Record<Module, string> = {
  dashboard: "Dashboard",
  players: "Players",
  registrations: "Registrations",
  forms: "Forms",
  club_contacts: "Club communication",
  birthdays: "Birthdays",
  communication: "Communication",
  inbox: "Contact messages",
  tasks: "Work to do",
  notifications: "Notifications",
  payment_record: "Payment record",
  reports: "Due report",
  year_end: "Year-end balances",
  finance: "Financial",
  budget: "Budget projection",
  expense_claims: "Expense claims",
  subscriptions: "Subscriptions",
  logistics: "Logistics",
  management: "Management",
  matches: "Matches",
  performance: "Performance",
  news: "Club news",
  achievements: "Achievements",
  home_pictures: "Home pictures",
  menu_links: "Menu links",
  partners: "Media partners",
  sponsors: "Sponsorship",
  permissions: "Permissions",
  payment_account: "Payment account",
  club: "Club",
  admins: "Admins",
  my_profile: "My profile",
  my_payments: "My payments",
  submit_expenses: "Submit expenses",
};

/** Menu groups, as in the dashboard sidebar. */
export const adminModuleGroups: { label: string; modules: (typeof adminModules)[number][] }[] = [
  { label: "Overview", modules: ["dashboard"] },
  {
    label: "People",
    modules: [
      "players",
      "registrations",
      "forms",
      "club_contacts",
      "birthdays",
      "communication",
      "inbox",
      "tasks",
      "notifications",
    ],
  },
  {
    label: "Money",
    modules: [
      "payment_record",
      "reports",
      "year_end",
      "finance",
      "budget",
      "expense_claims",
      "subscriptions",
      "logistics",
    ],
  },
  {
    label: "Website",
    modules: [
      "management",
      "matches",
      "performance",
      "news",
      "achievements",
      "home_pictures",
      "menu_links",
      "partners",
      "sponsors",
    ],
  },
  { label: "Settings", modules: ["permissions", "payment_account", "club", "admins"] },
];

/** Whether the account may use a module. The database enforces the same rule. */
export function canUse(account: Account, module: Module) {
  return account.isActive && account.modules.has(module);
}

/** Active players can open the player portal. */
export function isPlayer(account: Account) {
  return account.isActive && account.role === "player";
}

/** An admin account that is also linked to a player can switch between the two views. */
export function hasPlayerPage(account: Account) {
  return isPlayer(account) || (account.isActive && account.playerId !== null);
}

/** Active super admins and admins can open the dashboard. */
export function canUseDashboard(account: Account) {
  return account.isActive && (account.role === "super_admin" || account.role === "admin");
}

/** Only active super admins manage admins, the club profile and the payment account. */
export function isSuperAdmin(account: Account) {
  return account.isActive && account.role === "super_admin";
}

/**
 * Returns the signed-in account, or null when nobody is signed in.
 *
 * This decides which screens to show. It does not protect data: every table the
 * dashboard uses must also enforce the role with its own RLS policies.
 */
export async function getAccount(): Promise<Account | null> {
  // getUser() checks the session with Supabase instead of trusting browser storage.
  const { data, error } = await supabase.auth.getUser();
  if (error) {
    if (isAuthRetryableFetchError(error)) throw error;
    return null;
  }

  const { data: row, error: roleError } = await supabase
    .from("user_roles")
    .select("role, is_active")
    .eq("user_id", data.user.id)
    .maybeSingle();
  if (roleError) throw new Error(`Could not load the account role: ${roleError.message}`);

  const parsed = roleRowSchema.parse(row);
  const role = parsed?.role ?? null;
  const isActive = parsed?.is_active ?? false;

  // Linked player, if any (players.user_id). Admins can be players too.
  const { data: playerId } = await supabase.rpc("my_player_id");

  let modules = new Set<Module>();
  if (role === "super_admin" && isActive) {
    modules = new Set([...adminModules, ...playerModules]);
  } else if (role && isActive) {
    // The database works out the modules: the admin's custom role, the player
    // switches, and player modules for an admin who is also a player.
    const { data: rows, error: modulesError } = await supabase.rpc("my_modules");
    if (modulesError) throw new Error(`Could not load permissions: ${modulesError.message}`);
    modules = new Set((rows ?? []) as Module[]);
  }

  return {
    userId: data.user.id,
    email: data.user.email ?? "",
    role,
    isActive,
    modules,
    playerId: (playerId as string | null) ?? null,
  };
}
