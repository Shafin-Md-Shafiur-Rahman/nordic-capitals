import { supabase } from "@/integrations/supabase/client";
import { callFunction } from "@/lib/admin";

/** What this browser can do with push notifications right now. */
export type PushSupport =
  | "unsupported"
  // iPhone / iPad: push only works once the site is added to the Home Screen.
  | "ios-install"
  | "denied"
  | "ready";

const swUrl = () => `${import.meta.env.BASE_URL}sw.js`;

export function isIos() {
  if (typeof navigator === "undefined") return false;
  return (
    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    // iPadOS reports itself as a Mac with touch.
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)
  );
}

export function isInstalledApp() {
  if (typeof window === "undefined") return false;
  return (
    window.matchMedia?.("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

export function pushSupport(): PushSupport {
  if (typeof window === "undefined") return "unsupported";
  const hasApi =
    "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
  if (isIos() && !isInstalledApp()) return "ios-install";
  if (!hasApi) return "unsupported";
  if (Notification.permission === "denied") return "denied";
  return "ready";
}

/** Registers the service worker (for the installed app and notifications). */
export function registerServiceWorker() {
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return;
  navigator.serviceWorker
    .register(swUrl(), { scope: import.meta.env.BASE_URL })
    .catch((error) => console.warn("Service worker not registered", error));
}

async function registration() {
  return (
    (await navigator.serviceWorker.getRegistration(import.meta.env.BASE_URL)) ??
    (await navigator.serviceWorker.register(swUrl(), { scope: import.meta.env.BASE_URL }))
  );
}

function keyBytes(base64Url: string) {
  const padded = base64Url.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(padded + "=".repeat((4 - (padded.length % 4)) % 4));
  return Uint8Array.from(binary, (c) => c.charCodeAt(0));
}

/** The subscription of this device, if notifications are on here. */
export async function currentSubscription() {
  if (pushSupport() !== "ready") return null;
  const reg = await navigator.serviceWorker.getRegistration(import.meta.env.BASE_URL);
  return (await reg?.pushManager.getSubscription()) ?? null;
}

/** Asks for permission and saves this device for the signed-in user. */
export async function enablePush() {
  const permission = await Notification.requestPermission();
  if (permission !== "granted")
    throw new Error(
      permission === "denied"
        ? "Notifications are blocked for this site. Allow them in your phone or browser settings."
        : "Notifications weren't allowed.",
    );
  const reg = await registration();
  await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (!sub) {
    const { publicKey } = await callFunction<{ publicKey: string }>("send-email", {
      action: "push_key",
    });
    sub = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: keyBytes(publicKey),
    });
  }
  const json = sub.toJSON();
  const { error } = await supabase.rpc("save_push_subscription", {
    p_endpoint: sub.endpoint,
    p_p256dh: json.keys?.p256dh ?? "",
    p_auth: json.keys?.auth ?? "",
    p_user_agent: navigator.userAgent,
  });
  if (error) throw new Error("This device couldn't be saved. Try again.");
  return sub;
}

export async function disablePush() {
  const sub = await currentSubscription();
  if (!sub) return;
  await supabase.from("push_subscriptions").delete().eq("endpoint", sub.endpoint);
  await sub.unsubscribe();
}

export async function sendTestPush() {
  return callFunction<{ delivered: number }>("send-email", { action: "push_test" });
}
