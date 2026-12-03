// Admin management for the club dashboard. Super admins, and admins whose role
// has the Admins permission, can call it. Only super admins can make or change
// super admins.
//
// Actions (POST JSON):
//   { action: "list" }
//   { action: "invite", email? | playerId?, role: "admin" | "super_admin", adminRoleId?, redirectTo }
//       Creates the account (or reuses an existing one), gives it the role and
//       returns a one-time sign-in link the super admin sends to the new admin.
//       With playerId the player's own account (or email) is used and the
//       admin stays linked to the player, so they keep their player page.
//       Admins need adminRoleId: the custom role whose permissions they get.
//       No email is sent: Supabase's built-in email only reaches project members.
//   { action: "update", userId, role?, adminRoleId?, isActive? }
//       Changes the role or switches the admin on/off. Inactive admins are also
//       blocked from signing in.
//
// The service role key is provided by Supabase inside Edge Functions and never
// leaves the server.

import { createClient } from "npm:@supabase/supabase-js@2.49.8";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

const ROLES = ["admin", "super_admin"] as const;
type Role = (typeof ROLES)[number];

// The dashboard runs on the site's own origin; allow the browser to call us.
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});

// Blocks sign-in for about 100 years; "none" lifts it.
const BANNED = "876000h";

async function listAdmins() {
  const { data: roles, error } = await admin
    .from("user_roles")
    .select("user_id, role, is_active, created_at, admin_role_id")
    .in("role", ROLES as unknown as string[]);
  if (error) throw error;

  const { data: linked } = await admin
    .from("players")
    .select("id, user_id, first_name, last_name")
    .in("user_id", roles.map((r) => r.user_id));
  const playerOf = new Map((linked ?? []).map((p) => [p.user_id, p]));

  const admins = [];
  for (const row of roles) {
    const { data } = await admin.auth.admin.getUserById(row.user_id);
    admins.push({
      userId: row.user_id,
      email: data.user?.email ?? "(account removed)",
      role: row.role,
      adminRoleId: row.admin_role_id,
      playerId: playerOf.get(row.user_id)?.id ?? null,
      playerName: playerOf.has(row.user_id)
        ? `${playerOf.get(row.user_id)!.first_name} ${playerOf.get(row.user_id)!.last_name}`
        : null,
      isActive: row.is_active,
      addedAt: row.created_at,
      lastSignInAt: data.user?.last_sign_in_at ?? null,
      hasSignedIn: !!data.user?.last_sign_in_at,
    });
  }
  admins.sort((a, b) => a.email.localeCompare(b.email));
  return admins;
}

async function findUserByEmail(email: string) {
  // Small club: a few pages of users at most.
  for (let page = 1; page <= 20; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw error;
    const match = data.users.find((u) => u.email?.toLowerCase() === email);
    if (match) return match;
    if (data.users.length < 200) return null;
  }
  return null;
}

function safeRedirect(value: unknown) {
  if (typeof value !== "string") return undefined;
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.hostname === "localhost" ? url.toString() : undefined;
  } catch {
    return undefined;
  }
}

async function checkAdminRole(role: Role, adminRoleId: unknown) {
  if (role === "super_admin") return { id: null as string | null };
  if (typeof adminRoleId !== "string") return { error: "Pick which admin role they get." };
  const { data } = await admin.from("admin_roles").select("id").eq("id", adminRoleId).maybeSingle();
  if (!data) return { error: "That admin role doesn't exist any more." };
  return { id: data.id as string };
}

async function invite(
  emailInput: unknown,
  playerIdInput: unknown,
  roleInput: unknown,
  adminRoleIdInput: unknown,
  redirectInput: unknown,
) {
  if (!ROLES.includes(roleInput as Role)) return json({ error: "Pick a role." }, 400);
  const role = roleInput as Role;
  const adminRole = await checkAdminRole(role, adminRoleIdInput);
  if ("error" in adminRole) return json({ error: adminRole.error }, 400);
  const redirectTo = safeRedirect(redirectInput);

  // From a player: use their account if they have one, else their email.
  let player: { id: string; user_id: string | null; email: string | null } | null = null;
  if (playerIdInput !== undefined && playerIdInput !== null && playerIdInput !== "") {
    if (typeof playerIdInput !== "string") return json({ error: "Pick a player." }, 400);
    const { data } = await admin
      .from("players")
      .select("id, user_id, email")
      .eq("id", playerIdInput)
      .maybeSingle();
    if (!data) return json({ error: "That player doesn't exist." }, 400);
    player = data;
  }

  let existing: Awaited<ReturnType<typeof findUserByEmail>> = null;
  let email = typeof emailInput === "string" ? emailInput.trim().toLowerCase() : "";
  if (player?.user_id) {
    const { data } = await admin.auth.admin.getUserById(player.user_id);
    existing = data.user ?? null;
    email = existing?.email?.toLowerCase() ?? "";
  } else if (player) {
    email = (player.email ?? "").trim().toLowerCase();
    if (!email) return json({ error: "This player has no email. Add one to their profile first." }, 400);
  }
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return json({ error: "Enter a valid email address." }, 400);
  if (!existing) existing = await findUserByEmail(email);

  let userId: string;
  let link: string | null = null;

  if (existing) {
    userId = existing.id;
    const { data: current } = await admin.from("user_roles").select("role").eq("user_id", userId).maybeSingle();
    if (current && ROLES.includes(current.role as Role)) {
      return json({ error: "This person is already an admin." }, 400);
    }
    // Existing account (e.g. a player): they sign in with their own password.
    if (existing.banned_until) await admin.auth.admin.updateUserById(userId, { ban_duration: "none" });
    if (!existing.last_sign_in_at) {
      const { data, error } = await admin.auth.admin.generateLink({ type: "recovery", email, options: { redirectTo } });
      if (error) throw error;
      link = data.properties.action_link;
    }
  } else {
    const { data, error } = await admin.auth.admin.generateLink({ type: "invite", email, options: { redirectTo } });
    if (error) throw error;
    userId = data.user.id;
    link = data.properties.action_link;
  }

  const { error } = await admin
    .from("user_roles")
    .upsert({ user_id: userId, role, is_active: true, admin_role_id: adminRole.id }, { onConflict: "user_id" });
  if (error) throw error;

  // Keep the admin linked to their player profile.
  if (player && !player.user_id) {
    const { error: linkError } = await admin.from("players").update({ user_id: userId }).eq("id", player.id);
    if (linkError) console.error("Could not link the player", linkError);
  }

  return json({ ok: true, link });
}

async function update(
  callerId: string,
  userId: unknown,
  roleInput: unknown,
  adminRoleIdInput: unknown,
  isActive: unknown,
) {
  if (typeof userId !== "string") return json({ error: "Missing admin." }, 400);
  if (userId === callerId) return json({ error: "You can't change your own access." }, 400);

  const changes: { role?: Role; admin_role_id?: string | null; is_active?: boolean } = {};
  if (roleInput !== undefined) {
    if (!ROLES.includes(roleInput as Role)) return json({ error: "Pick a role." }, 400);
    changes.role = roleInput as Role;
    const adminRole = await checkAdminRole(changes.role, adminRoleIdInput);
    if ("error" in adminRole) return json({ error: adminRole.error }, 400);
    changes.admin_role_id = adminRole.id;
  }
  if (isActive !== undefined) {
    if (typeof isActive !== "boolean") return json({ error: "Invalid status." }, 400);
    changes.is_active = isActive;
  }
  if (Object.keys(changes).length === 0) return json({ error: "Nothing to change." }, 400);

  const { data: row, error: readError } = await admin.from("user_roles").select("role").eq("user_id", userId).maybeSingle();
  if (readError) throw readError;
  if (!row || !ROLES.includes(row.role as Role)) return json({ error: "That person isn't an admin." }, 404);

  const { error } = await admin.from("user_roles").update(changes).eq("user_id", userId);
  if (error) throw error;

  if (changes.is_active !== undefined) {
    const { error: banError } = await admin.auth.admin.updateUserById(userId, {
      ban_duration: changes.is_active ? "none" : BANNED,
    });
    if (banError) throw banError;
  }
  return json({ ok: true });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  try {
    // Who is calling? getUser() checks the token with Supabase Auth.
    const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
    const { data: caller, error: callerError } = await admin.auth.getUser(token);
    if (callerError || !caller.user) return json({ error: "Sign in again." }, 401);

    const { data: callerRole } = await admin
      .from("user_roles")
      .select("role, is_active")
      .eq("user_id", caller.user.id)
      .maybeSingle();
    if (!callerRole || !callerRole.is_active) return json({ error: "No access." }, 403);
    const callerIsSuper = callerRole.role === "super_admin";
    if (!callerIsSuper) {
      const { data: allowed, error: accessError } = await admin.rpc("user_can_access", {
        p_user: caller.user.id,
        p_module: "admins",
      });
      if (accessError) throw accessError;
      if (allowed !== true) return json({ error: "You don't have the Admins permission." }, 403);
    }

    const body = await req.json().catch(() => ({}));
    switch (body.action) {
      case "list":
        return json({ admins: await listAdmins() });
      case "invite":
        if (!callerIsSuper && body.role === "super_admin")
          return json({ error: "Only super admins can add super admins." }, 403);
        return await invite(body.email, body.playerId, body.role, body.adminRoleId, body.redirectTo);
      case "update":
        if (!callerIsSuper) {
          if (body.role === "super_admin")
            return json({ error: "Only super admins can make someone a super admin." }, 403);
          const { data: target } = await admin
            .from("user_roles")
            .select("role")
            .eq("user_id", body.userId)
            .maybeSingle();
          if (target?.role === "super_admin")
            return json({ error: "Only super admins can change a super admin." }, 403);
        }
        return await update(caller.user.id, body.userId, body.role, body.adminRoleId, body.isActive);
      default:
        return json({ error: "Unknown action." }, 400);
    }
  } catch (error) {
    console.error(error);
    return json({ error: "Something went wrong. Try again." }, 500);
  }
});
