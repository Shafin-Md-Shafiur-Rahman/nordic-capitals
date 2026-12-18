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
//   { action: "task_reminder", taskIds, siteUrl? }
//       Emails the "Task reminder" template to everyone on the tasks again.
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
import webpush from "npm:web-push@3.6.7";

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

/** Same rule as private.can_access(module) in the database. */
async function callerCan(userId: string, module: string) {
  const { data, error } = await admin.rpc("user_can_access", {
    p_user: userId,
    p_module: module,
  });
  if (error) throw error;
  return data === true;
}

/**
 * Notifications may send any email. Due report users may send the payment
 * reminder, and Birthdays users the birthday wish.
 */
async function callerMaySendTemplate(userId: string, templateId: unknown) {
  if (await callerCan(userId, "notifications")) return true;
  if (typeof templateId !== "string" || !UUID.test(templateId)) return false;
  const { data } = await admin
    .from("message_templates")
    .select("purpose")
    .eq("id", templateId)
    .maybeSingle();
  if (data?.purpose === "payment_reminder") return await callerCan(userId, "reports");
  if (data?.purpose === "birthday") return await callerCan(userId, "birthdays");
  return false;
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
  let active = !!user && !(user.banned_until && new Date(user.banned_until) > new Date());
  if (user && active) {
    const { data: role } = await admin
      .from("user_roles")
      .select("is_active")
      .eq("user_id", user.id)
      .maybeSingle();
    active = !!role?.is_active;
  }
  // No active account: say so by email, so the person isn't left waiting.
  // The page shows the same message either way.
  if (!user || !active) return await sendNoAccountEmail(email, siteUrl);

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

  return await sendResetMail(user.email ?? email, { subject, html, text });
}

async function sendResetMail(to: string, message: Omit<Message, "to">) {
  const sender = await loadSender();
  if (typeof sender === "string") {
    console.error("password reset email not sent:", sender);
    return json({ error: "Email sending isn't set up. Ask a board member." }, 503);
  }
  try {
    await sender({ to, ...message });
  } catch (error) {
    console.error("password reset email not sent", error);
    return json({ error: "The email couldn't be sent right now." }, 502);
  }
  return json({ ok: true });
}

async function sendNoAccountEmail(email: string, siteUrl: unknown) {
  const signIn = siteRedirect(siteUrl, "/signin");
  const register = siteRedirect(siteUrl, "/register");
  const html = `<div style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.6;color:#0d1b33;max-width:560px">
<p>Hi,</p>
<p>Someone asked to reset the Nordic Capitals password for <strong>${escapeHtml(email)}</strong>, but there's no active account with this email address.</p>
<p>If you have an account, try again with the email address you signed up with. If your account has been switched off, or you're not sure which address you used, ask a board member.</p>
<p>New to the club? <a href="${register}">Register as a player</a>.</p>
<p><a href="${signIn}">Back to sign in</a></p>
<p>If you didn't ask for this, you can ignore this email.</p>
<p>Nordic Capitals</p></div>`;
  return await sendResetMail(email, {
    subject: "Nordic Capitals password reset",
    html,
    text: htmlToText(html),
  });
}

// ---------------------------------------------------------------------------
// Birthday wishes. The database calls birthday_run every hour on the hour
// (see the payment_record_and_birthdays migration); the first run of a
// Helsinki day is at exactly 00:00 Helsinki time. Each player gets one
// birthday email a year; a failed one is tried again in later runs that day.
// ---------------------------------------------------------------------------

const MAX_BIRTHDAY_ATTEMPTS = 5;
const STUCK_MS = 60 * 60 * 1000;

/** Today in Helsinki as { year, month, day }. */
function helsinkiToday() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Helsinki",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  return { year: get("year"), month: get("month"), day: get("day") };
}

function isLeapYear(year: number) {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

/** Born on 29 February: celebrated on the 28th in other years. */
function hasBirthdayOn(dateOfBirth: string, today: { year: number; month: number; day: number }) {
  const [, m, d] = dateOfBirth.split("-").map(Number);
  if (m === 2 && d === 29 && !isLeapYear(today.year)) return today.month === 2 && today.day === 28;
  return m === today.month && d === today.day;
}

type BirthdayPlayer = {
  id: string;
  first_name: string;
  last_name: string;
  email: string | null;
  date_of_birth: string | null;
};

async function birthdayTemplate() {
  const { data } = await admin
    .from("message_templates")
    .select("*")
    .eq("channel", "email")
    .eq("purpose", "birthday")
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  return data;
}

/**
 * Claims this year's wish for a player so two runs can't both send it.
 * Returns false if it was sent already (or is being sent, or gave up).
 */
async function claimWish(playerId: string, year: number, automatic: boolean, force: boolean) {
  const { error } = await admin
    .from("birthday_wishes")
    .insert({ player_id: playerId, year, status: "sending", automatic });
  if (!error) return true;
  if (error.code !== "23505") throw error;

  const { data: wish } = await admin
    .from("birthday_wishes")
    .select("id, status, attempts, created_at, sent_at")
    .eq("player_id", playerId)
    .eq("year", year)
    .single();
  if (!wish) return false;
  const stuck =
    wish.status === "sending" && Date.now() - new Date(wish.created_at).getTime() > STUCK_MS;
  const retry = wish.status === "failed" && wish.attempts < MAX_BIRTHDAY_ATTEMPTS;
  if (!force && !stuck && !retry) return false;
  if (force && wish.status === "sending" && !stuck) return false;

  const { data: claimed } = await admin
    .from("birthday_wishes")
    .update({
      status: "sending",
      attempts: wish.attempts + 1,
      error: null,
      automatic,
      created_at: new Date().toISOString(),
    })
    .eq("id", wish.id)
    .eq("status", wish.status)
    .select("id");
  return (claimed ?? []).length > 0;
}

async function sendBirthdayWishes(players: BirthdayPlayer[], automatic: boolean) {
  const today = helsinkiToday();
  const template = await birthdayTemplate();
  if (!template?.subject) return { error: "Add an email template for the Birthday wish purpose." };
  const sender = await loadSender();
  if (typeof sender === "string") return { error: sender };

  let sent = 0;
  const skipped: string[] = [];
  const failed: { name: string; error: string }[] = [];
  for (const p of players) {
    const name = `${p.first_name} ${p.last_name}`;
    if (!p.email || !EMAIL.test(p.email)) {
      skipped.push(name);
      continue;
    }
    if (!(await claimWish(p.id, today.year, automatic, !automatic))) {
      skipped.push(name);
      continue;
    }
    const born = p.date_of_birth ? Number(p.date_of_birth.slice(0, 4)) : null;
    const values: Record<string, string> = {
      first_name: p.first_name,
      last_name: p.last_name,
      age: born ? String(today.year - born) : "",
    };
    const html = template.body_html
      ? fill(template.body_html, values, true)
      : `<div style="white-space:pre-wrap;font-family:Arial,Helvetica,sans-serif">${fill(escapeHtml(template.body), values, false)}</div>`;
    const text = template.body ? fill(template.body, values, false) : htmlToText(html);
    try {
      await sender({ to: p.email, subject: fill(template.subject, values, false), html, text });
      await admin
        .from("birthday_wishes")
        .update({ status: "sent", sent_at: new Date().toISOString(), error: null })
        .eq("player_id", p.id)
        .eq("year", today.year);
      sent++;
      const { data: account } = await admin
        .from("players")
        .select("user_id")
        .eq("id", p.id)
        .maybeSingle();
      await sendPush([account?.user_id], {
        title: `Happy birthday, ${p.first_name}! 🎂`,
        body: "Everyone at Nordic Capitals wishes you a wonderful day.",
        url: "/portal",
        tag: `birthday-${p.id}-${today.year}`,
      });
    } catch (error) {
      console.error(error);
      const message = errorText(error);
      await admin
        .from("birthday_wishes")
        .update({ status: "failed", error: message.slice(0, 500) })
        .eq("player_id", p.id)
        .eq("year", today.year);
      failed.push({ name, error: message });
    }
  }
  return { sent, skipped, failed };
}

/** The hourly run: everyone whose birthday it is today in Helsinki. */
async function birthdayRun(secret: string | null) {
  if (!secret) return json({ error: "Not allowed." }, 401);
  const { data: ok } = await admin.rpc("check_cron_secret", { p_secret: secret });
  if (ok !== true) return json({ error: "Not allowed." }, 401);

  const { data: settings } = await admin
    .from("birthday_settings")
    .select("auto_send, remind_management")
    .eq("id", 1)
    .single();

  const reminders = settings?.remind_management
    ? await sendBirthdayReminders().catch((error) => {
        console.error("birthday reminders failed", error);
        return { reminders: 0, error: errorText(error) };
      })
    : { reminders: 0, off: true };

  if (!settings?.auto_send) return json({ sent: 0, off: true, reminders });
  const today = helsinkiToday();
  const { data: players, error } = await admin
    .from("players")
    .select("id, first_name, last_name, email, date_of_birth")
    .eq("status", "approved")
    .eq("is_active", true)
    .not("date_of_birth", "is", null);
  if (error) throw error;
  const due = (players ?? []).filter((p) => hasBirthdayOn(p.date_of_birth!, today));
  if (due.length === 0) return json({ sent: 0, reminders });
  const result = await sendBirthdayWishes(due, true);
  return json({ ...result, reminders }, "error" in result ? 400 : 200);
}

/** An admin sends the wish now, from the Birthdays page. */
async function birthdaySend(playerIds: unknown) {
  if (
    !Array.isArray(playerIds) ||
    playerIds.length === 0 ||
    playerIds.length > MAX_RECIPIENTS ||
    !playerIds.every((id) => typeof id === "string" && UUID.test(id))
  )
    return json({ error: "Choose a player." }, 400);
  const { data: players, error } = await admin
    .from("players")
    .select("id, first_name, last_name, email, date_of_birth")
    .in("id", playerIds);
  if (error) throw error;
  const result = await sendBirthdayWishes(players ?? [], false);
  return json(result, "error" in result ? 400 : 200);
}

// ---------------------------------------------------------------------------
// Communication: an email written on the spot (plain text or HTML) to players,
// admins and management, chosen one by one or by group.
// ---------------------------------------------------------------------------

type Recipient = { key: string; name: string; email: string };

/** Everyone who can be chosen, with their email address (if any). */
async function communicationPeople() {
  const [
    { data: players, error: playersError },
    { data: roles },
    { data: board },
    { data: roleNames },
  ] = await Promise.all([
    admin
      .from("players")
      .select("id, first_name, last_name, email, is_active, user_id")
      .eq("status", "approved")
      .order("first_name"),
    admin
      .from("user_roles")
      .select("user_id, role, is_active, admin_role_id")
      .in("role", ["admin", "super_admin"])
      .eq("is_active", true),
    admin.from("management_members").select("id, name, role, email, player_id").order("sort_order"),
    admin.from("admin_roles").select("id, name"),
  ]);
  if (playersError) throw playersError;

  const playerList = players ?? [];
  const playerByUser = new Map(playerList.filter((p) => p.user_id).map((p) => [p.user_id, p]));
  const playerById = new Map(playerList.map((p) => [p.id, p]));
  const roleName = new Map((roleNames ?? []).map((r) => [r.id, r.name]));

  const admins = await Promise.all(
    (roles ?? []).map(async (r) => {
      const { data } = await admin.auth.admin.getUserById(r.user_id);
      const player = playerByUser.get(r.user_id);
      const email = data.user?.email ?? null;
      return {
        id: r.user_id,
        name: player
          ? `${player.first_name} ${player.last_name}`
          : (email?.split("@")[0] ?? "Admin"),
        email,
        role: r.role === "super_admin" ? "Super admin" : (roleName.get(r.admin_role_id) ?? "Admin"),
      };
    }),
  );

  return {
    players: playerList.map((p) => ({
      id: p.id,
      name: `${p.first_name} ${p.last_name}`,
      email: p.email,
      is_active: p.is_active,
    })),
    admins: admins.sort((a, b) => a.name.localeCompare(b.name)),
    management: (board ?? []).map((m) => ({
      id: m.id,
      name: m.name,
      role: m.role,
      // A board member linked to a player uses the player's address when they have none.
      email: m.email || (m.player_id ? (playerById.get(m.player_id)?.email ?? null) : null),
    })),
  };
}

type Audience = {
  groups?: unknown;
  playerIds?: unknown;
  adminIds?: unknown;
  managementIds?: unknown;
  emails?: unknown;
};

const ids = (value: unknown) =>
  Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : [];

async function sendCommunication(
  caller: { id: string; email?: string },
  body: { subject?: unknown; format?: unknown; content?: unknown; audience?: Audience },
) {
  const subject = typeof body.subject === "string" ? body.subject.trim() : "";
  const format = body.format === "html" ? "html" : "plain";
  const content = typeof body.content === "string" ? body.content : "";
  if (!subject) return json({ error: "Write a subject." }, 400);
  if (subject.length > 300) return json({ error: "The subject is too long." }, 400);
  if (!content.trim()) return json({ error: "Write the message." }, 400);
  if (content.length > 200_000) return json({ error: "The message is too long." }, 400);

  const audience = body.audience ?? {};
  const groups = new Set(ids(audience.groups));
  const people = await communicationPeople();
  const picked = new Map<string, Recipient>();
  const noEmail: string[] = [];
  const add = (key: string, name: string, email: string | null) => {
    if (!email || !EMAIL.test(email)) return void noEmail.push(name);
    const address = email.trim().toLowerCase();
    if (!picked.has(address)) picked.set(address, { key, name, email: email.trim() });
  };

  const playerIds = new Set(ids(audience.playerIds));
  for (const p of people.players) {
    if (
      playerIds.has(p.id) ||
      (groups.has("active_players") && p.is_active) ||
      (groups.has("inactive_players") && !p.is_active)
    )
      add(`player:${p.id}`, p.name, p.email);
  }
  const adminIds = new Set(ids(audience.adminIds));
  for (const a of people.admins) {
    if (groups.has("admins") || adminIds.has(a.id)) add(`admin:${a.id}`, a.name, a.email);
  }
  const managementIds = new Set(ids(audience.managementIds));
  for (const m of people.management) {
    if (groups.has("management") || managementIds.has(m.id))
      add(`management:${m.id}`, m.name, m.email);
  }
  for (const email of ids(audience.emails)) add(`email:${email}`, email, email);

  const recipients = [...picked.values()];
  if (recipients.length === 0)
    return json({ error: "Nobody to send to. Choose people who have an email address." }, 400);
  if (recipients.length > MAX_RECIPIENTS)
    return json(
      { error: `That's ${recipients.length} people; send to at most ${MAX_RECIPIENTS} at once.` },
      400,
    );

  const sender = await loadSender();
  if (typeof sender === "string") return json({ error: sender }, 400);

  let sent = 0;
  const failed: { name: string; error: string }[] = [];
  for (const r of recipients) {
    const first = r.name.includes("@") ? "" : r.name.split(/\s+/)[0];
    const values = { first_name: first || "there", name: r.name };
    const html =
      format === "html"
        ? fill(content, values, true)
        : `<div style="white-space:pre-wrap;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.6;color:#1e293b">${fill(escapeHtml(content), values, false)}</div>`;
    const text = format === "html" ? htmlToText(html) : fill(content, values, false);
    try {
      await sender({ to: r.email, subject: fill(subject, values, false), html, text });
      sent++;
    } catch (error) {
      console.error(error);
      failed.push({ name: r.name, error: errorText(error) });
    }
  }

  const described = [
    groups.has("active_players") && "all active players",
    groups.has("inactive_players") && "inactive players",
    groups.has("admins") && "all admins",
    groups.has("management") && "management",
    playerIds.size && `${playerIds.size} chosen player${playerIds.size === 1 ? "" : "s"}`,
    adminIds.size && `${adminIds.size} chosen admin${adminIds.size === 1 ? "" : "s"}`,
    managementIds.size && `${managementIds.size} from management`,
    ids(audience.emails).length && `${ids(audience.emails).length} other address(es)`,
  ].filter(Boolean);
  await admin.from("communication_messages").insert({
    subject,
    format,
    body: content,
    audience: described.join(", ") || "chosen people",
    recipient_count: recipients.length,
    sent,
    failed,
    sent_by: caller.id,
    sent_by_email: caller.email ?? null,
  });

  return json({ sent, total: recipients.length, failed, noEmail: [...new Set(noEmail)] });
}

// ---------------------------------------------------------------------------
// Contact form: an admin replies to a message by email.
// ---------------------------------------------------------------------------

async function contactReply(
  caller: { id: string; email?: string },
  messageId: unknown,
  replyBody: unknown,
) {
  if (typeof messageId !== "string" || !UUID.test(messageId))
    return json({ error: "That message was not found." }, 400);
  const text = typeof replyBody === "string" ? replyBody.trim() : "";
  if (!text) return json({ error: "Write the reply." }, 400);
  if (text.length > 20_000) return json({ error: "The reply is too long." }, 400);

  const { data: message } = await admin
    .from("contact_messages")
    .select("*")
    .eq("id", messageId)
    .maybeSingle();
  if (!message) return json({ error: "That message was not found." }, 404);

  const sender = await loadSender();
  if (typeof sender === "string") return json({ error: sender }, 400);

  const when = new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Europe/Helsinki",
  }).format(new Date(message.created_at));
  const quoted = message.message
    .split("\n")
    .map((line: string) => `> ${line}`)
    .join("\n");
  const plain = `${text}\n\n---\nOn ${when}, ${message.name} wrote:\n${quoted}`;
  const html = `<div style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.6;color:#1e293b">
<div style="white-space:pre-wrap">${escapeHtml(text)}</div>
<div style="margin-top:24px;padding-left:12px;border-left:3px solid #e2e8f0;color:#64748b;font-size:14px">
<p style="margin:0 0 6px">On ${escapeHtml(when)}, ${escapeHtml(message.name)} wrote:</p>
<div style="white-space:pre-wrap">${escapeHtml(message.message)}</div>
</div></div>`;
  const subject = `Re: ${message.subject || "Your message to Nordic Capitals"}`;

  try {
    await sender({ to: message.email, subject, html, text: plain });
  } catch (error) {
    console.error(error);
    return json({ error: `The reply wasn't sent: ${errorText(error)}` }, 502);
  }
  await admin.from("contact_replies").insert({
    message_id: message.id,
    body: text,
    sent_by: caller.id,
    sent_by_email: caller.email ?? null,
  });
  if (!message.read_at)
    await admin
      .from("contact_messages")
      .update({ read_at: new Date().toISOString() })
      .eq("id", message.id);
  return json({ sent: 1 });
}

// ---------------------------------------------------------------------------
// Work to do: email the people a task was just given to.
// ---------------------------------------------------------------------------

async function taskAssigned(
  taskIds: unknown,
  siteUrl: unknown,
  reworkNote?: unknown,
  reminder = false,
) {
  // With a note, this is the "Task needs rework" email instead; with
  // reminder, the "Task reminder" email for work not done yet.
  const rework = !reminder && typeof reworkNote === "string" && reworkNote.trim() !== "";
  const purpose = reminder
    ? "work_task_reminder"
    : rework
      ? "work_task_rework"
      : "work_task_assigned";
  const templateName = reminder ? "Task reminder" : rework ? "Task needs rework" : "Task assigned";
  const ids = Array.isArray(taskIds)
    ? taskIds.filter((id): id is string => typeof id === "string" && UUID.test(id)).slice(0, 200)
    : [];
  if (!ids.length) return json({ error: "Choose a task." }, 400);

  const [{ data: tasks, error }, { data: template }] = await Promise.all([
    admin
      .from("work_tasks")
      .select(
        "id, title, description, due_date, is_group, status, work_task_assignees(player_id, players(first_name, last_name, email, user_id), management_members(role))",
      )
      .in("id", ids),
    admin
      .from("message_templates")
      .select("subject, body, body_html")
      .eq("channel", "email")
      .eq("purpose", purpose)
      .maybeSingle(),
  ]);
  if (error) throw error;
  if (!template)
    return json(
      {
        error: `The ${templateName} email template is missing.`,
      },
      400,
    );
  const sender = await loadSender();
  if (typeof sender === "string") return json({ error: sender }, 400);

  const portal = siteRedirect(siteUrl, "/portal");
  const dateText = new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
  let sent = 0;
  const skipped: string[] = [];
  const failed: { name: string; error: string }[] = [];

  for (const task of tasks ?? []) {
    // A reminder only goes out for work nobody has marked done yet.
    if (reminder && task.status !== "open") continue;
    // deno-lint-ignore no-explicit-any
    const members = (task.work_task_assignees ?? []).map((a: any) => ({
      id: a.player_id as string,
      firstName: (a.players?.first_name ?? "") as string,
      name: `${a.players?.first_name ?? ""} ${a.players?.last_name ?? ""}`.trim(),
      email: (a.players?.email ?? null) as string | null,
      userId: (a.players?.user_id ?? null) as string | null,
      role: (a.management_members?.role ?? null) as string | null,
    }));
    await sendPush(
      members.map((m) => m.userId),
      {
        title: reminder
          ? "Task reminder"
          : rework
            ? "Rework needed"
            : task.is_group
              ? "New group task"
              : "New task for you",
        body: task.title + (task.due_date ? ` · due ${task.due_date}` : ""),
        url: "/portal",
        tag: `task-${task.id}`,
      },
    );
    for (const person of members) {
      if (!person.email || !EMAIL.test(person.email)) {
        skipped.push(person.name);
        continue;
      }
      const others = members
        .filter((m) => m.id !== person.id)
        .map((m) => (m.role ? `${m.name} (${m.role})` : m.name));
      const values: Record<string, string> = {
        first_name: person.firstName || "there",
        task_title: task.title,
        task_description: task.description || "No description.",
        task_due_date: task.due_date
          ? dateText.format(new Date(`${task.due_date}T00:00:00Z`))
          : "No due date",
        task_type: task.is_group ? "Group task" : "Individual task",
        task_members: task.is_group
          ? others.join(", ") || "Only you"
          : "None. This task is just for you.",
        task_members_line: task.is_group
          ? `Group members: ${others.join(", ") || "only you"}\n`
          : "",
        portal_link: portal,
        rework_note: rework ? (reworkNote as string).trim().slice(0, 5000) : "",
      };
      const html = template.body_html
        ? fill(template.body_html, values, true)
        : `<div style="white-space:pre-wrap;font-family:Arial,Helvetica,sans-serif">${fill(escapeHtml(template.body), values, false)}</div>`;
      const text = template.body ? fill(template.body, values, false) : htmlToText(html);
      try {
        await sender({
          to: person.email,
          subject: fill(
            template.subject ??
              (reminder
                ? "Reminder: {{task_title}}"
                : rework
                  ? "Rework needed: {{task_title}}"
                  : "New task: {{task_title}}"),
            values,
            false,
          ),
          html,
          text,
        });
        sent++;
      } catch (e) {
        console.error(e);
        failed.push({ name: person.name, error: errorText(e) });
      }
    }
  }
  return json({ sent, skipped, failed });
}

// ---------------------------------------------------------------------------
// Push notifications (Web Push) to the apps and browsers people turned them on
// in. The key pair is created on first use and kept in private.app_secrets.
// ---------------------------------------------------------------------------

type PushMessage = { title: string; body: string; url?: string; tag?: string };

function base64Url(bytes: Uint8Array) {
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(value: string) {
  const padded = value.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(padded + "=".repeat((4 - (padded.length % 4)) % 4));
  return Uint8Array.from(binary, (c) => c.charCodeAt(0));
}

let pushKeys: { publicKey: string; privateKey: string } | null = null;

async function loadPushKeys() {
  if (pushKeys) return pushKeys;
  const read = async () => {
    const { data, error } = await admin.rpc("push_keys");
    if (error) throw error;
    const row = Array.isArray(data) ? data[0] : data;
    return row?.public_key && row?.private_key
      ? { publicKey: row.public_key as string, privateKey: row.private_key as string }
      : null;
  };
  let keys = await read();
  if (!keys) {
    const pair = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, [
      "sign",
      "verify",
    ]);
    const jwk = await crypto.subtle.exportKey("jwk", pair.privateKey);
    const publicKey = base64Url(
      new Uint8Array([4, ...fromBase64Url(jwk.x!), ...fromBase64Url(jwk.y!)]),
    );
    const { error } = await admin.rpc("save_push_keys", {
      p_public: publicKey,
      p_private: jwk.d!,
    });
    if (error) throw error;
    // Another request may have saved its pair first; use whatever is stored.
    keys = await read();
  }
  if (!keys) throw new Error("Push keys missing");
  pushKeys = keys;
  return keys;
}

/** Sends to every device the users turned notifications on in. Never throws. */
async function sendPush(userIds: (string | null | undefined)[], message: PushMessage) {
  const ids = [...new Set(userIds.filter((id): id is string => !!id))];
  if (!ids.length) return 0;
  try {
    const { data: subs, error } = await admin
      .from("push_subscriptions")
      .select("id, endpoint, p256dh, auth")
      .in("user_id", ids);
    if (error) throw error;
    if (!subs?.length) return 0;
    const keys = await loadPushKeys();
    const payload = JSON.stringify({ url: "/", ...message });
    let delivered = 0;
    await Promise.all(
      subs.map(async (sub) => {
        try {
          await webpush.sendNotification(
            { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
            payload,
            {
              TTL: 24 * 60 * 60,
              vapidDetails: {
                subject: "https://nordiccapitals.fi",
                publicKey: keys.publicKey,
                privateKey: keys.privateKey,
              },
            },
          );
          delivered++;
          await admin
            .from("push_subscriptions")
            .update({ last_success_at: new Date().toISOString() })
            .eq("id", sub.id);
        } catch (error) {
          const status = (error as { statusCode?: number }).statusCode;
          // The device unsubscribed or the app was removed.
          if (status === 404 || status === 410)
            await admin.from("push_subscriptions").delete().eq("id", sub.id);
          else console.error("push not sent", status, errorText(error));
        }
      }),
    );
    return delivered;
  } catch (error) {
    console.error("push failed", errorText(error));
    return 0;
  }
}

async function pushTest(userId: string) {
  const delivered = await sendPush([userId], {
    title: "Nordic Capitals",
    body: "Notifications are working on this device. 🏏",
    url: "/",
    tag: "test",
  });
  return json({ delivered });
}

/** Called by the database when a contact message arrives. */
async function contactPush(secret: string | null, messageId: unknown) {
  if (!secret) return json({ error: "Not allowed." }, 401);
  const { data: ok } = await admin.rpc("check_cron_secret", { p_secret: secret });
  if (ok !== true) return json({ error: "Not allowed." }, 401);
  if (typeof messageId !== "string" || !UUID.test(messageId))
    return json({ error: "That message was not found." }, 400);
  const { data: message } = await admin
    .from("contact_messages")
    .select("name, subject, message")
    .eq("id", messageId)
    .maybeSingle();
  if (!message) return json({ delivered: 0 });
  const { data: users } = await admin.rpc("users_with_module", { p_module: "inbox" });
  const delivered = await sendPush((users ?? []) as string[], {
    title: `New message from ${message.name}`,
    body: (message.subject ? `${message.subject}: ` : "") + message.message.slice(0, 140),
    url: "/admin/inbox",
    tag: `contact-${messageId}`,
  });
  return json({ delivered });
}

// ---------------------------------------------------------------------------
// Birthday reminders: the day before, every management member except the
// birthday person gets an email (and a push notification).
// ---------------------------------------------------------------------------

function helsinkiTomorrow() {
  const t = helsinkiToday();
  const d = new Date(Date.UTC(t.year, t.month - 1, t.day + 1));
  return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate() };
}

async function claimReminder(playerId: string, birthday: string, email: string, name: string) {
  const { error } = await admin.from("birthday_reminders").insert({
    player_id: playerId,
    birthday,
    recipient_email: email,
    recipient_name: name,
  });
  if (!error) return true;
  if (error.code !== "23505") throw error;
  const { data: row } = await admin
    .from("birthday_reminders")
    .select("id, status, attempts, created_at")
    .eq("player_id", playerId)
    .eq("birthday", birthday)
    .eq("recipient_email", email)
    .single();
  if (!row) return false;
  const stuck =
    row.status === "sending" && Date.now() - new Date(row.created_at).getTime() > STUCK_MS;
  const retry = row.status === "failed" && row.attempts < MAX_BIRTHDAY_ATTEMPTS;
  if (!stuck && !retry) return false;
  const { data: claimed } = await admin
    .from("birthday_reminders")
    .update({
      status: "sending",
      attempts: row.attempts + 1,
      error: null,
      created_at: new Date().toISOString(),
    })
    .eq("id", row.id)
    .eq("status", row.status)
    .select("id");
  return (claimed ?? []).length > 0;
}

async function sendBirthdayReminders() {
  const tomorrow = helsinkiTomorrow();
  const birthday = `${tomorrow.year}-${String(tomorrow.month).padStart(2, "0")}-${String(tomorrow.day).padStart(2, "0")}`;
  const [{ data: players, error }, { data: board, error: boardError }, { data: template }] =
    await Promise.all([
      admin
        .from("players")
        .select("id, first_name, last_name, email, date_of_birth")
        .eq("status", "approved")
        .eq("is_active", true)
        .not("date_of_birth", "is", null),
      admin
        .from("management_members")
        .select("name, email, player_id, players(first_name, email, user_id, is_active)"),
      admin
        .from("message_templates")
        .select("subject, body, body_html")
        .eq("channel", "email")
        .eq("purpose", "birthday_reminder")
        .maybeSingle(),
    ]);
  if (error) throw error;
  if (boardError) throw boardError;
  const due = (players ?? []).filter((p) => hasBirthdayOn(p.date_of_birth!, tomorrow));
  if (!due.length) return { reminders: 0 };
  if (!template?.subject)
    return { reminders: 0, error: "The Birthday reminder template is missing." };

  // One entry per person, even if they hold several board roles.
  type Member = {
    playerId: string | null;
    firstName: string;
    email: string;
    userId: string | null;
  };
  const members = new Map<string, Member>();
  for (const m of board ?? []) {
    // deno-lint-ignore no-explicit-any
    const player = (m as any).players as {
      first_name: string;
      email: string | null;
      user_id: string | null;
      is_active: boolean;
    } | null;
    if (player && !player.is_active) continue;
    const email = (m.email || player?.email || "").trim().toLowerCase();
    if (!EMAIL.test(email)) continue;
    const key = m.player_id ?? email;
    if (members.has(key)) continue;
    members.set(key, {
      playerId: m.player_id,
      firstName: player?.first_name || m.name.split(" ")[0] || "there",
      email,
      userId: player?.user_id ?? null,
    });
  }

  const sender = await loadSender();
  if (typeof sender === "string") return { reminders: 0, error: sender };
  const dateText = new Intl.DateTimeFormat("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  }).format(new Date(`${birthday}T00:00:00Z`));

  let reminders = 0;
  const failed: string[] = [];
  for (const p of due) {
    const playerName = `${p.first_name} ${p.last_name}`;
    const playerEmail = (p.email ?? "").trim().toLowerCase();
    const turning = String(tomorrow.year - Number(p.date_of_birth!.slice(0, 4)));
    const pushTo: (string | null)[] = [];
    for (const member of members.values()) {
      // The birthday person doesn't get a reminder about their own birthday.
      if (member.playerId === p.id || (playerEmail && member.email === playerEmail)) continue;
      if (!(await claimReminder(p.id, birthday, member.email, member.firstName))) continue;
      const values: Record<string, string> = {
        first_name: member.firstName,
        player_name: playerName,
        player_first_name: p.first_name,
        birthday_date: dateText,
        turning,
      };
      const html = template.body_html
        ? fill(template.body_html, values, true)
        : `<div style="white-space:pre-wrap;font-family:Arial,Helvetica,sans-serif">${fill(escapeHtml(template.body), values, false)}</div>`;
      const text = template.body ? fill(template.body, values, false) : htmlToText(html);
      try {
        await sender({
          to: member.email,
          subject: fill(template.subject, values, false),
          html,
          text,
        });
        await admin
          .from("birthday_reminders")
          .update({ status: "sent", sent_at: new Date().toISOString(), error: null })
          .eq("player_id", p.id)
          .eq("birthday", birthday)
          .eq("recipient_email", member.email);
        reminders++;
        pushTo.push(member.userId);
      } catch (error) {
        console.error(error);
        await admin
          .from("birthday_reminders")
          .update({ status: "failed", error: errorText(error).slice(0, 500) })
          .eq("player_id", p.id)
          .eq("birthday", birthday)
          .eq("recipient_email", member.email);
        failed.push(member.email);
      }
    }
    await sendPush(pushTo, {
      title: "Birthday tomorrow 🎂",
      body: `${playerName} turns ${turning} tomorrow. Don't forget to wish them!`,
      url: "/admin/birthdays",
      tag: `birthday-reminder-${p.id}-${birthday}`,
    });
  }
  return { reminders, failed };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  try {
    const body = await req.json().catch(() => ({}));
    if (body.action === "registration_received") return await registrationReceived(body.email);
    if (body.action === "password_reset") return await passwordReset(body.email, body.siteUrl);
    if (body.action === "birthday_run") return await birthdayRun(req.headers.get("x-cron-secret"));
    if (body.action === "contact_push")
      return await contactPush(req.headers.get("x-cron-secret"), body.messageId);

    const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
    const { data: caller, error: callerError } = await admin.auth.getUser(token);
    if (callerError || !caller.user) return json({ error: "Sign in again." }, 401);
    const userId = caller.user.id;
    if (body.action === "push_test") return await pushTest(userId);
    if (body.action === "push_key") return json({ publicKey: (await loadPushKeys()).publicKey });
    const allowed =
      body.action === "send_template"
        ? await callerMaySendTemplate(userId, body.templateId)
        : body.action === "birthday_send"
          ? await callerCan(userId, "birthdays")
          : body.action === "communication_people" || body.action === "communication_send"
            ? await callerCan(userId, "communication")
            : body.action === "contact_reply"
              ? await callerCan(userId, "inbox")
              : body.action === "task_assigned" ||
                  body.action === "task_rework" ||
                  body.action === "task_reminder"
                ? await callerCan(userId, "tasks")
                : await callerCan(userId, "notifications");
    if (!allowed) return json({ error: "You don't have permission to send email." }, 403);

    switch (body.action) {
      case "task_assigned":
        return await taskAssigned(body.taskIds, body.siteUrl);
      case "task_rework":
        return await taskAssigned(body.taskIds, body.siteUrl, body.note);
      case "task_reminder":
        return await taskAssigned(body.taskIds, body.siteUrl, undefined, true);
      case "contact_reply":
        return await contactReply(caller.user, body.messageId, body.body);
      case "communication_people":
        return json(await communicationPeople());
      case "communication_send":
        return await sendCommunication(caller.user, body);
      case "birthday_send":
        return await birthdaySend(body.playerIds);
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
