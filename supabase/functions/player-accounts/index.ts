// Player sign-in accounts. Callers must be active admins with the
// "registrations" or "players" module (or super admins).
//
// Actions (POST JSON):
//   { action: "invite", playerId, redirectTo }
//       For an approved, active player with an email address: creates the
//       account (or reuses one), gives it the "player" role, links it to the
//       player and returns a one-time sign-in link to send them. No email is
//       sent from here.
//   { action: "set_active", playerId, isActive }
//       Switches the player's sign-in on or off.
//
// The service role key is provided by Supabase inside Edge Functions and never
// leaves the server.

import { createClient } from "npm:@supabase/supabase-js@2.49.8";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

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

const BANNED = "876000h";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Same rule as private.can_access() in the database. */
async function callerMayManagePlayers(userId: string) {
  const { data: role } = await admin
    .from("user_roles")
    .select("role, is_active")
    .eq("user_id", userId)
    .maybeSingle();
  if (!role || !role.is_active) return false;
  if (role.role === "super_admin") return true;
  if (role.role !== "admin") return false;
  const { data: modules } = await admin
    .from("role_module_access")
    .select("module")
    .eq("role", "admin")
    .eq("allowed", true)
    .in("module", ["registrations", "players"]);
  return (modules ?? []).length > 0;
}

async function findUserByEmail(email: string) {
  for (let page = 1; page <= 20; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw error;
    const match = data.users.find((u) => u.email?.toLowerCase() === email);
    if (match) return match;
    if (data.users.length < 200) return null;
  }
  return null;
}

// The club's own domain may be served over plain HTTP until its certificate is issued.
const HTTP_ALLOWED_HOSTS = new Set(["nordiccapitals.fi", "www.nordiccapitals.fi", "localhost"]);

function safeRedirect(value: unknown) {
  if (typeof value !== "string") return undefined;
  try {
    const url = new URL(value);
    return url.protocol === "https:" || HTTP_ALLOWED_HOSTS.has(url.hostname)
      ? url.toString()
      : undefined;
  } catch {
    return undefined;
  }
}

async function loadPlayer(playerId: unknown) {
  if (typeof playerId !== "string" || !UUID.test(playerId)) return null;
  const { data, error } = await admin
    .from("players")
    .select("id, email, status, is_active, user_id")
    .eq("id", playerId)
    .maybeSingle();
  if (error) throw error;
  return data;
}

async function invite(playerId: unknown, redirectInput: unknown) {
  const player = await loadPlayer(playerId);
  if (!player) return json({ error: "Player not found." }, 404);
  if (player.status !== "approved" || !player.is_active)
    return json({ error: "Approve the player (and keep them active) first." }, 400);
  const email = (player.email ?? "").trim().toLowerCase();
  if (!email) return json({ error: "Add an email address to the player first." }, 400);
  const redirectTo = safeRedirect(redirectInput);

  let userId: string;
  let link: string | null = null;
  let keepRole = false;
  const existing = player.user_id
    ? (await admin.auth.admin.getUserById(player.user_id)).data.user
    : await findUserByEmail(email);

  if (existing) {
    userId = existing.id;
    const { data: current } = await admin
      .from("user_roles")
      .select("role")
      .eq("user_id", userId)
      .maybeSingle();
    // An admin can also be a player: link the account but keep the admin role.
    keepRole = !!current && current.role !== "player";
    if (existing.banned_until && !keepRole)
      await admin.auth.admin.updateUserById(userId, { ban_duration: "none" });
    // A new link either way, so a player who lost theirs can get another.
    const { data, error } = await admin.auth.admin.generateLink({
      type: "recovery",
      email: existing.email ?? email,
      options: { redirectTo },
    });
    if (error) throw error;
    link = data.properties.action_link;
  } else {
    const { data, error } = await admin.auth.admin.generateLink({
      type: "invite",
      email,
      options: { redirectTo },
    });
    if (error) throw error;
    userId = data.user.id;
    link = data.properties.action_link;
  }

  // Another player already linked to this account?
  const { data: other } = await admin
    .from("players")
    .select("id")
    .eq("user_id", userId)
    .neq("id", player.id)
    .maybeSingle();
  if (other) return json({ error: "This email is already used by another player." }, 400);

  if (!keepRole) {
    const { error: roleError } = await admin
      .from("user_roles")
      .upsert({ user_id: userId, role: "player", is_active: true }, { onConflict: "user_id" });
    if (roleError) throw roleError;
  }

  const { error: linkError } = await admin
    .from("players")
    .update({ user_id: userId })
    .eq("id", player.id);
  if (linkError) throw linkError;

  return json({ ok: true, link });
}

async function setActive(playerId: unknown, isActive: unknown) {
  if (typeof isActive !== "boolean") return json({ error: "Invalid status." }, 400);
  const player = await loadPlayer(playerId);
  if (!player) return json({ error: "Player not found." }, 404);
  if (!player.user_id) return json({ ok: true });

  const { data: role } = await admin
    .from("user_roles")
    .select("role")
    .eq("user_id", player.user_id)
    .maybeSingle();
  // An admin who is also a player keeps their admin sign-in.
  if (role && role.role !== "player") return json({ ok: true });

  const { error } = await admin
    .from("user_roles")
    .update({ is_active: isActive })
    .eq("user_id", player.user_id);
  if (error) throw error;
  const { error: banError } = await admin.auth.admin.updateUserById(player.user_id, {
    ban_duration: isActive ? "none" : BANNED,
  });
  if (banError) throw banError;
  return json({ ok: true });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  try {
    const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
    const { data: caller, error: callerError } = await admin.auth.getUser(token);
    if (callerError || !caller.user) return json({ error: "Sign in again." }, 401);
    if (!(await callerMayManagePlayers(caller.user.id)))
      return json({ error: "You don't have permission to manage player accounts." }, 403);

    const body = await req.json().catch(() => ({}));
    switch (body.action) {
      case "invite":
        return await invite(body.playerId, body.redirectTo);
      case "set_active":
        return await setActive(body.playerId, body.isActive);
      default:
        return json({ error: "Unknown action." }, 400);
    }
  } catch (error) {
    console.error(error);
    return json({ error: "Something went wrong. Try again." }, 500);
  }
});
