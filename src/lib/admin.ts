// Helpers shared by the super admin pages (src/routes/admin.*.tsx).

import type { PostgrestSingleResponse } from "@supabase/supabase-js";

import { supabase } from "@/integrations/supabase/client";

const euro = new Intl.NumberFormat("fi-FI", { style: "currency", currency: "EUR" });

export function formatMoney(value: number | null | undefined) {
  return euro.format(Number(value ?? 0));
}

const dateFormat = new Intl.DateTimeFormat("fi-FI", {
  day: "numeric",
  month: "numeric",
  year: "numeric",
});
const monthFormat = new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric" });

/** Formats a "YYYY-MM-DD" date column without timezone shifts. */
export function formatDate(value: string | null | undefined) {
  if (!value) return "";
  const [y, m, d] = value.split("-").map(Number);
  return dateFormat.format(new Date(y, m - 1, d));
}

export function formatMonth(value: string | null | undefined) {
  if (!value) return "";
  const [y, m] = value.split("-").map(Number);
  return monthFormat.format(new Date(y, m - 1, 1));
}

function pad(n: number) {
  return String(n).padStart(2, "0");
}

/** Today as "YYYY-MM-DD" in the browser's timezone. */
export function today() {
  const now = new Date();
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/** Current month as "YYYY-MM" (the value of an <input type="month">). */
export function thisMonth() {
  return today().slice(0, 7);
}

/** "YYYY-MM" -> "YYYY-MM-01" for the date columns that store a month. */
export function monthToDate(month: string) {
  return `${month}-01`;
}

/** First and last day of a month, both "YYYY-MM-DD". */
export function monthRange(month = thisMonth()) {
  const [y, m] = month.split("-").map(Number);
  const last = new Date(y, m, 0).getDate();
  return { from: `${month}-01`, to: `${month}-${pad(last)}` };
}

export function yearRange(year = new Date().getFullYear()) {
  return { from: `${year}-01-01`, to: `${year}-12-31` };
}

/** Parses "12,50" or "12.50" into 12.5. Returns null if it isn't a positive amount. */
export function parseAmount(value: string) {
  const normalised = value.replace(/\s/g, "").replace(",", ".");
  if (!/^\d+(\.\d{1,2})?$/.test(normalised)) return null;
  const amount = Number(normalised);
  return amount > 0 ? amount : null;
}

/** Empty form fields are stored as null. */
export function emptyToNull(value: FormDataEntryValue | null) {
  const text = typeof value === "string" ? value.trim() : "";
  return text === "" ? null : text;
}

/** Turns a Supabase / Postgres error into something a person can act on. */
export function describeError(error: { code?: string; message: string } | null | undefined) {
  if (!error) return "Something went wrong.";
  switch (error.code) {
    case "23505":
      return "That already exists.";
    case "23503":
      return "It's still in use, so it can't be removed.";
    case "23514":
      return "Some of the values aren't valid. Check the fields and try again.";
    case "42501":
      return "You don't have permission to do that.";
    default:
      return error.message;
  }
}

/** Throws a Supabase error so react-query shows it; returns the data otherwise. */
export function unwrap<T>(result: PostgrestSingleResponse<T>): T {
  if (result.error) throw new Error(describeError(result.error));
  return result.data;
}

/**
 * Finnish reference numbers are written in groups of five from the right,
 * e.g. 100 00003.
 */
export function formatReference(ref: string) {
  return ref.replace(/\B(?=(\d{5})+(?!\d))/g, " ");
}

export function formatIban(iban: string | null | undefined) {
  return (iban ?? "").replace(/(.{4})/g, "$1 ").trim();
}

export const transactionKindLabels = {
  monthly_payment: "Monthly payment",
  one_time_payment: "One-time payment",
  loan: "Loan to club",
  loan_repayment: "Loan repaid by club",
} as const;

export const subscriptionStatusLabels = {
  active: "Active",
  paused: "Paused",
  ended: "Ended",
} as const;

/**
 * Calls one of the club's Edge Functions. They return { error } with a 4xx
 * status when something is wrong; that message is thrown.
 */
export async function callFunction<T>(name: string, body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke(name, { body });
  if (error) {
    const context = (error as { context?: Response }).context;
    const payload = context ? await context.json().catch(() => null) : null;
    throw new Error(payload?.error ?? "The server didn't respond. Try again.");
  }
  return data as T;
}
