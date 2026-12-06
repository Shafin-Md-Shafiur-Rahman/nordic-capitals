// Sends club email through the provider chosen under Notifications > Email sending:
// Gmail (SMTP with an app password) or Resend (API key). The password or key is
// read from the database with the service role and never reaches the browser.
//
// Callers must be active super admins, or admins with the "notifications" module.
//
// Actions (POST JSON):
//   { action: "test", to }
//       Sends a short test email to one address.
//   { action: "send_template", templateId, playerIds, siteUrl? }
//       Fills the email template for each player and sends it to their email
//       address. Returns { sent, skipped, failed }. A template that uses
//       {{sign_in_link}} gets a fresh one-time sign-in link for each player,
//       made here (their player account is created if they don't have one).
//   { action: "sign_in_link", playerId, link, delaySeconds }
//       Sends the "Sign-in link" template with {{sign_in_link}} after a short
//       delay (default 30 s, so it arrives after the approval email). Answers
//       straight away; the email goes out in the background.
//
// Public action (no sign-in; the register page calls it right after sign-up):
//   { action: "registration_received", email }
//       Sends the "Registration received" template to a registration made in
//       the last 15 minutes with that email address, once. Nothing else can be
//       sent this way, and only to the address on the registration.
//   { action: "password_reset", email, siteUrl? }
//       Emails a one-time link to choose a new password, if that address
//       belongs to an active account. Always answers { ok: true }, so it can't
//       be used to find out who has an account. At most one email a minute and
//       five an hour per address.

import { createClient } from "npm:@supabase/supabase-js@2.49.8";
import nodemailer from "npm:nodemailer@6.9.16";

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

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_RECIPIENTS = 200;

/** Same rule as private.can_access('notifications') in the database. */
async function callerMaySendEmail(userId: string) {
  const { data, error } = await admin.rpc("user_can_access", {
    p_user: userId,
    p_module: "notifications",
  });
  if (error) throw error;
  return data === true;
}

type Message = { to: string; subject: string; html: string; text: string };
type Sender = (message: Message) => Promise<void>;

/** Builds a sender for the configured provider, or explains what's missing. */
async function loadSender(): Promise<Sender | string> {
  const { data: settings, error } = await admin
    .from("email_settings")
    .select("*")
    .eq("id", 1)
    .single();
  if (error) throw error;
  if (!settings.provider) return "Choose Gmail or Resend under Email sending first.";

  const { data: secret, error: secretError } = await admin.rpc("email_secret_for_sending", {
    p_provider: settings.provider,
  });
  if (secretError) throw secretError;
  if (!secret)
    return settings.provider === "gmail"
      ? "Add the Gmail app password under Email sending."
      : "Add the Resend API key under Email sending.";

  const fromName = (settings.from_name ?? "Nordic Capitals").replace(/["<>]/g, "");
  const replyTo = settings.reply_to ?? undefined;

  if (settings.provider === "gmail") {
    if (!settings.gmail_user) return "Add the Gmail address under Email sending.";
    const fromEmail = settings.from_email ?? settings.gmail_user;
    const transport = nodemailer.createTransport({
      host: "smtp.gmail.com",
      port: 465,
      secure: true,
      auth: { user: settings.gmail_user, pass: secret.replace(/\s/g, "") },
    });
    return async (m) => {
      await transport.sendMail({
        from: `"${fromName}" <${fromEmail}>`,
        to: m.to,
        replyTo,
        subject: m.subject,
        html: m.html,
        text: m.text,
      });
    };
  }

  if (!settings.from_email)
    return "Add the From address under Email sending. With Resend it must be on a domain you verified there.";
  const from = `${fromName} <${settings.from_email}>`;
  return async (m) => {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${secret}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from,
        to: [m.to],
        reply_to: replyTo,
        subject: m.subject,
        html: m.html,
        text: m.text,
      }),
    });
    if (!response.ok) {
      const detail = await response.json().catch(() => null);
      throw new Error(detail?.message ?? `Resend answered ${response.status}`);
    }
  };
}

function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function fill(text: string, values: Record<string, string>, html: boolean) {
  return text.replace(/\{\{\s*(\w+)\s*\}\}/g, (match, key: string) =>
    key in values ? (html ? escapeHtml(values[key]) : values[key]) : match,
  );
}

function htmlToText(html: string) {
  return html
    .replace(/<(br|\/p|\/div|\/tr|\/h\d)[^>]*>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

const money = new Intl.NumberFormat("fi-FI", { style: "currency", currency: "EUR" });

function formatIban(iban: string) {
  return iban.replace(/(.{4})/g, "$1 ").trim();
}

function formatReference(ref: string) {
  return ref.replace(/^(\d{3})(\d+)$/, "$1 $2");
}

function errorText(error: unknown) {
  const message = error instanceof Error ? error.message : String(error);
  if (/Invalid login|Username and Password not accepted|535/i.test(message))
    return "Gmail refused the sign-in. Check the Gmail address and use an app password, not your normal password.";
  return message.slice(0, 300);
}

async function sendTest(to: unknown) {
  if (typeof to !== "string" || !EMAIL.test(to.trim()))
    return json({ error: "Enter a valid email address." }, 400);
  const sender = await loadSender();
  if (typeof sender === "string") return json({ error: sender }, 400);
  try {
    await sender({
      to: to.trim(),
      subject: "Test email from Nordic Capitals",
      html: '<div style="font-family:Arial,Helvetica,sans-serif;font-size:15px;color:#0d1b33"><p>Email sending works.</p><p>Nordic Capitals</p></div>',
      text: "Email sending works.\n\nNordic Capitals",
    });
  } catch (error) {
    console.error(error);
    return json({ error: `The email wasn't sent: ${errorText(error)}` }, 502);
  }
  return json({ ok: true });
}

// The club's own domain may be served over plain HTTP until its certificate is issued.
const HTTP_ALLOWED_HOSTS = new Set([
  "nordiccapitals.fi",
  "www.nordiccapitals.fi",
  "localhost",
  "127.0.0.1",
]);

/** A page on the site that asked (if it's one of ours), else on nordiccapitals.fi. */
function siteRedirect(siteUrl: unknown, path: string) {
  try {
    const url = new URL(typeof siteUrl === "string" ? siteUrl : "https://nordiccapitals.fi");
    if (url.protocol !== "https:" && !HTTP_ALLOWED_HOSTS.has(url.hostname)) throw new Error();
    return `${url.origin}${path}`;
  } catch {
    return `https://nordiccapitals.fi${path}`;
  }
}

/** Where a sign-in link lands: the player's account page on the site that asked. */
function portalRedirect(siteUrl: unknown) {
  return siteRedirect(siteUrl, "/portal/account");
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

/**
 * A new one-time sign-in link for an approved, active player. Creates their
 * player account if they have none (same as Players > Create sign-in link).
 */
async function freshSignInLink(
  player: {
    id: string;
    email: string | null;
    status: string;
    is_active: boolean;
    user_id: string | null;
  },
  redirectTo: string,
): Promise<string> {
  if (player.status !== "approved" || !player.is_active)
    throw new Error("approve the player (and keep them active) first");
  const email = (player.email ?? "").trim().toLowerCase();
  const existing = player.user_id
    ? (await admin.auth.admin.getUserById(player.user_id)).data.user
    : await findUserByEmail(email);

  let userId: string;
  let link: string;
  let keepRole = false;
  if (existing) {
    userId = existing.id;
    const { data: current } = await admin
      .from("user_roles")
      .select("role")
      .eq("user_id", userId)
      .maybeSingle();
    keepRole = !!current && current.role !== "player";
    if (existing.banned_until && !keepRole)
      await admin.auth.admin.updateUserById(userId, { ban_duration: "none" });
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

  const { data: other } = await admin
    .from("players")
    .select("id")
    .eq("user_id", userId)
    .neq("id", player.id)
    .maybeSingle();
  if (other) throw new Error("this email is already used by another player");
  if (!keepRole) {
    const { error } = await admin
      .from("user_roles")
      .upsert({ user_id: userId, role: "player", is_active: true }, { onConflict: "user_id" });
    if (error) throw error;
  }
  if (player.user_id !== userId) {
    const { error } = await admin.from("players").update({ user_id: userId }).eq("id", player.id);
    if (error) throw error;
  }
  return link;
}

async function sendTemplate(
  templateId: unknown,
  playerIds: unknown,
  extraValues: Record<string, string> = {},
  siteUrl?: unknown,
) {
  if (typeof templateId !== "string" || !UUID.test(templateId))
    return json({ error: "Choose a template." }, 400);
  if (
    !Array.isArray(playerIds) ||
    playerIds.length === 0 ||
    playerIds.length > MAX_RECIPIENTS ||
    !playerIds.every((id) => typeof id === "string" && UUID.test(id))
  )
    return json({ error: `Choose between 1 and ${MAX_RECIPIENTS} players.` }, 400);

  const [{ data: template }, { data: settings }, { data: players }, { data: balances }] =
    await Promise.all([
      admin.from("message_templates").select("*").eq("id", templateId).maybeSingle(),
      admin.from("club_settings").select("account_name, iban, bic").eq("id", 1).single(),
      admin
        .from("players")
        .select("id, first_name, last_name, email, reference_number, status, is_active, user_id")
        .in("id", playerIds),
      admin.from("player_balances").select("player_id, owes").in("player_id", playerIds),
    ]);
  if (!template || template.channel !== "email")
    return json({ error: "That email template was not found." }, 404);
  if (!template.subject) return json({ error: "The template has no subject." }, 400);

  const sender = await loadSender();
  if (typeof sender === "string") return json({ error: sender }, 400);

  // A template with a sign-in link button gets a new link for each player.
  const needsLink =
    extraValues.sign_in_link === undefined &&
    /\{\{\s*sign_in_link\s*\}\}/.test(
      `${template.subject} ${template.body ?? ""} ${template.body_html ?? ""}`,
    );
  const redirectTo = portalRedirect(siteUrl);

  const owes = new Map((balances ?? []).map((b) => [b.player_id, Number(b.owes ?? 0)]));
  let sent = 0;
  const skipped: string[] = [];
  const failed: { name: string; error: string }[] = [];

  for (const p of players ?? []) {
    const name = `${p.first_name} ${p.last_name}`;
    if (!p.email || !EMAIL.test(p.email)) {
      skipped.push(name);
      continue;
    }
    const values: Record<string, string> = {
      first_name: p.first_name,
      last_name: p.last_name,
      amount_due: money.format(Math.max(owes.get(p.id) ?? 0, 0)),
      reference_number: formatReference(p.reference_number),
      account_name: settings?.account_name ?? "",
      iban: settings?.iban ? formatIban(settings.iban) : "",
      bic: settings?.bic ?? "",
      ...extraValues,
    };
    if (needsLink) {
      try {
        values.sign_in_link = await freshSignInLink(p, redirectTo);
      } catch (error) {
        console.error(error);
        failed.push({ name, error: `no sign-in link: ${errorText(error)}` });
        continue;
      }
    }
    const html = template.body_html
      ? fill(template.body_html, values, true)
      : `<div style="white-space:pre-wrap;font-family:Arial,Helvetica,sans-serif">${fill(escapeHtml(template.body), values, false)}</div>`;
    const text = template.body ? fill(template.body, values, false) : htmlToText(html);
    try {
      await sender({ to: p.email, subject: fill(template.subject, values, false), html, text });
      sent++;
    } catch (error) {
      console.error(error);
      failed.push({ name, error: errorText(error) });
    }
  }
  return json({ sent, skipped, failed });
}

// Sign-in links come from Supabase Auth on this project.
function isSignInLink(value: unknown): value is string {
  if (typeof value !== "string") return false;
  try {
    const url = new URL(value);
    return url.origin === new URL(SUPABASE_URL).origin && url.pathname === "/auth/v1/verify";
  } catch {
    return false;
  }
}

async function sendSignInLink(playerId: unknown, link: unknown, delaySeconds: unknown) {
  if (typeof playerId !== "string" || !UUID.test(playerId))
    return json({ error: "Choose a player." }, 400);
  if (!isSignInLink(link)) return json({ error: "That isn't a sign-in link." }, 400);
  const delay = typeof delaySeconds === "number" ? Math.min(Math.max(delaySeconds, 0), 120) : 30;

  const { data: template } = await admin
    .from("message_templates")
    .select("id")
    .eq("channel", "email")
    .eq("purpose", "sign_in_link")
    .maybeSingle();
  if (!template) return json({ error: "The Sign-in link email template is missing." }, 400);

  const send = async () => {
    await new Promise((resolve) => setTimeout(resolve, delay * 1000));
    const response = await sendTemplate(template.id, [playerId], { sign_in_link: link });
    const result = await response.json().catch(() => null);
    if (!result || result.sent !== 1) console.error("sign_in_link not sent", result);
  };
  // Keep the function alive until the email is sent, but answer now.
  // deno-lint-ignore no-explicit-any
  const runtime = (globalThis as any).EdgeRuntime;
  if (runtime?.waitUntil) runtime.waitUntil(send());
  else await send();
  return json({ ok: true, delaySeconds: delay });
}

const RECEIVED_WINDOW_MS = 15 * 60 * 1000;

async function registrationReceived(email: unknown) {
  if (typeof email !== "string" || !EMAIL.test(email.trim()))
    return json({ error: "Invalid email." }, 400);
  const since = new Date(Date.now() - RECEIVED_WINDOW_MS).toISOString();
  const { data: player, error } = await admin
    .from("players")
    .select("id")
    .eq("status", "pending")
    .ilike("email", email.trim())
    .is("registration_email_sent_at", null)
    .gte("registered_at", since)
    .order("registered_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  // Same answer either way, so this can't be used to check who registered.
  if (!player) return json({ ok: true });

  // Claim it first so two calls can't both send.
  const { data: claimed } = await admin
    .from("players")
    .update({ registration_email_sent_at: new Date().toISOString() })
    .eq("id", player.id)
    .is("registration_email_sent_at", null)
    .select("id");
  if (!claimed?.length) return json({ ok: true });

  const { data: template } = await admin
    .from("message_templates")
    .select("id")
    .eq("channel", "email")
    .eq("purpose", "registration_received")
    .maybeSingle();
  if (!template) return json({ ok: true });

  const response = await sendTemplate(template.id, [player.id]);
  const result = await response
    .clone()
    .json()
    .catch(() => null);
  if (!result || result.sent !== 1) {
    // Let a retry try again.
    await admin.from("players").update({ registration_email_sent_at: null }).eq("id", player.id);
    console.error("registration_received not sent", result);
  }
  return json({ ok: true });
}

const RESET_PER_HOUR = 5;
const RESET_GAP_MS = 60 * 1000;

const resetFallbackHtml = `<div style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.6;color:#0d1b33;max-width:560px">
<p>Hi {{first_name}},</p>
<p>Use this link to choose a new password for your Nordic Capitals account:</p>
<p><a href="{{reset_link}}">Choose a new password</a></p>
<p>The link works once and expires after 24 hours. If you didn't ask for this, ignore this email.</p>
<p>Nordic Capitals</p></div>`;

async function passwordReset(emailInput: unknown, siteUrl: unknown) {
  if (typeof emailInput !== "string" || !EMAIL.test(emailInput.trim()))
    return json({ error: "Enter a valid email address." }, 400);
  const email = emailInput.trim().toLowerCase();
  const ok = json({ ok: true });

  // Throttle per address, whether or not it has an account.
  const hourAgo = new Date(Date.now() - 60 * 60 * 1000).toISOString();
  const { data: recent, error: recentError } = await admin
    .from("password_reset_requests")
    .select("requested_at")
    .eq("email", email)
    .gte("requested_at", hourAgo)
    .order("requested_at", { ascending: false });
  if (recentError) throw recentError;
  if (
    (recent?.length ?? 0) >= RESET_PER_HOUR ||
    (recent?.[0] && Date.now() - new Date(recent[0].requested_at).getTime() < RESET_GAP_MS)
  )
    return json({ ok: true, throttled: true });
  await admin.from("password_reset_requests").insert({ email });

  const user = await findUserByEmail(email);
  if (!user || (user.banned_until && new Date(user.banned_until) > new Date())) return ok;
  const { data: role } = await admin
    .from("user_roles")
    .select("is_active")
    .eq("user_id", user.id)
    .maybeSingle();
  if (!role?.is_active) return ok;

  const { data: link, error: linkError } = await admin.auth.admin.generateLink({
    type: "recovery",
    email: user.email ?? email,
    options: { redirectTo: siteRedirect(siteUrl, "/reset-password") },
  });
  if (linkError) throw linkError;

  const [{ data: player }, { data: template }] = await Promise.all([
    admin.from("players").select("first_name").eq("user_id", user.id).maybeSingle(),
    admin
      .from("message_templates")
      .select("subject, body, body_html")
      .eq("channel", "email")
      .eq("purpose", "password_reset")
      .maybeSingle(),
  ]);
  const values = {
    first_name: player?.first_name ?? "there",
    reset_link: link.properties.action_link,
  };
  const subject = fill(template?.subject ?? "Reset your Nordic Capitals password", values, false);
  const html = fill(template?.body_html || resetFallbackHtml, values, true);
  const text = template?.body ? fill(template.body, values, false) : htmlToText(html);

  const sender = await loadSender();
  if (typeof sender === "string") {
    console.error("password_reset not sent:", sender);
    return ok;
  }
  try {
    await sender({ to: user.email ?? email, subject, html, text });
  } catch (error) {
    console.error("password_reset not sent", error);
  }
  return ok;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  try {
    const body = await req.json().catch(() => ({}));
    if (body.action === "registration_received") return await registrationReceived(body.email);
    if (body.action === "password_reset") return await passwordReset(body.email, body.siteUrl);

    const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
    const { data: caller, error: callerError } = await admin.auth.getUser(token);
    if (callerError || !caller.user) return json({ error: "Sign in again." }, 401);
    if (!(await callerMaySendEmail(caller.user.id)))
      return json({ error: "You don't have permission to send email." }, 403);

    switch (body.action) {
      case "test":
        return await sendTest(body.to);
      case "sign_in_link":
        return await sendSignInLink(body.playerId, body.link, body.delaySeconds);
      case "send_template":
        return await sendTemplate(body.templateId, body.playerIds, {}, body.siteUrl);
      default:
        return json({ error: "Unknown action." }, 400);
    }
  } catch (error) {
    console.error(error);
    return json({ error: "Something went wrong. Try again." }, 500);
  }
});
