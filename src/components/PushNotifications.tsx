import { Bell, BellOff, BellRing, Download, Share, SquarePlus, X } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  currentSubscription,
  disablePush,
  enablePush,
  isIos,
  pushSupport,
  sendTestPush,
  type PushSupport,
} from "@/lib/push";
import { cn } from "@/lib/utils";

type InstallPrompt = Event & { prompt: () => Promise<void> };

/** Chrome/Android offers an "install app" prompt; keep it for the Install button. */
function useInstallPrompt() {
  const [prompt, setPrompt] = useState<InstallPrompt | null>(null);
  useEffect(() => {
    const onPrompt = (event: Event) => {
      event.preventDefault();
      setPrompt(event as InstallPrompt);
    };
    const onInstalled = () => setPrompt(null);
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);
  return prompt;
}

function usePushState() {
  const [support, setSupport] = useState<PushSupport | null>(null);
  const [enabled, setEnabled] = useState(false);
  const refresh = async () => {
    const s = pushSupport();
    setSupport(s);
    setEnabled(s === "ready" && !!(await currentSubscription().catch(() => null)));
  };
  useEffect(() => {
    void refresh();
  }, []);
  return { support, enabled, refresh };
}

function IosSteps() {
  return (
    <ol className="mt-3 space-y-2 text-sm">
      <li className="flex items-start gap-2">
        <span className="grid size-5 shrink-0 place-items-center rounded-full bg-navy text-xs font-bold text-white">
          1
        </span>
        <span>
          In Safari, tap <Share className="inline size-4 align-text-bottom" aria-label="Share" />{" "}
          <strong>Share</strong>.
        </span>
      </li>
      <li className="flex items-start gap-2">
        <span className="grid size-5 shrink-0 place-items-center rounded-full bg-navy text-xs font-bold text-white">
          2
        </span>
        <span>
          Choose <SquarePlus className="inline size-4 align-text-bottom" aria-hidden />{" "}
          <strong>Add to Home Screen</strong>, then <strong>Add</strong>.
        </span>
      </li>
      <li className="flex items-start gap-2">
        <span className="grid size-5 shrink-0 place-items-center rounded-full bg-navy text-xs font-bold text-white">
          3
        </span>
        <span>
          Open <strong>Nordic Capitals</strong> from your Home Screen, sign in and turn
          notifications on here.
        </span>
      </li>
    </ol>
  );
}

/** Full card for the account pages: install the app and turn notifications on or off. */
export function PushNotificationsCard({ className }: { className?: string }) {
  const { support, enabled, refresh } = usePushState();
  const install = useInstallPrompt();
  const [busy, setBusy] = useState(false);

  async function run(action: () => Promise<unknown>, done: string) {
    setBusy(true);
    try {
      await action();
      toast.success(done);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Something went wrong.");
    } finally {
      setBusy(false);
      await refresh();
    }
  }

  return (
    <section
      aria-labelledby="push-title"
      className={cn(
        "rounded-xl border border-t-4 border-border border-t-gold bg-card p-5 shadow-sm",
        className,
      )}
    >
      <h2
        id="push-title"
        className="flex items-center gap-2 font-display text-xl font-bold text-navy"
      >
        <BellRing className="size-5 text-amber-600" aria-hidden /> Notifications on this device
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Get a notification on your phone or computer for new tasks, birthday reminders and other
        club news. Turn it on on each device you use.
      </p>

      {install && (
        <Button
          variant="secondary"
          className="mt-4"
          onClick={() => void install.prompt().catch(() => undefined)}
        >
          <Download aria-hidden /> Install the Nordic Capitals app
        </Button>
      )}

      <div className="mt-4">
        {support === null ? null : support === "ios-install" ? (
          <div className="rounded-lg border border-border bg-secondary/50 p-4">
            <p className="font-semibold text-navy">
              On {isIos() ? "iPhone and iPad" : "this device"}, add the app to your Home Screen
              first
            </p>
            <IosSteps />
          </div>
        ) : support === "unsupported" ? (
          <p className="rounded-lg border border-border bg-secondary/50 p-4 text-sm">
            This browser can't show notifications. Use Chrome on Android, Safari on iPhone (from the
            Home Screen app), or Chrome, Edge or Firefox on a computer.
          </p>
        ) : support === "denied" ? (
          <p className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">
            Notifications are blocked for Nordic Capitals on this device. Allow them in your phone's
            or browser's settings for this site, then come back here.
          </p>
        ) : enabled ? (
          <div className="flex flex-wrap items-center gap-2">
            <span className="mr-2 inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-sm font-semibold text-emerald-700 ring-1 ring-emerald-200">
              <Bell className="size-4" aria-hidden /> On for this device
            </span>
            <Button
              variant="secondary"
              size="sm"
              disabled={busy}
              onClick={() =>
                run(async () => {
                  const { delivered } = await sendTestPush();
                  if (!delivered) throw new Error("The test notification wasn't delivered.");
                }, "Test notification sent.")
              }
            >
              Send a test
            </Button>
            <Button
              variant="ghost"
              size="sm"
              disabled={busy}
              onClick={() => run(disablePush, "Notifications turned off on this device.")}
            >
              <BellOff aria-hidden /> Turn off
            </Button>
          </div>
        ) : (
          <Button
            disabled={busy}
            onClick={() => run(enablePush, "Notifications are on for this device.")}
          >
            <Bell aria-hidden /> {busy ? "Turning on…" : "Turn on notifications"}
          </Button>
        )}
      </div>
    </section>
  );
}

const DISMISS_KEY = "nc-push-prompt-dismissed";

/** A small banner on the home pages until notifications are on (or it's dismissed). */
export function PushPrompt({ accountLink }: { accountLink: React.ReactNode }) {
  const { support, enabled, refresh } = usePushState();
  const [hidden, setHidden] = useState(true);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    try {
      setHidden(localStorage.getItem(DISMISS_KEY) === "1");
    } catch {
      setHidden(false);
    }
  }, []);
  if (hidden || enabled || support === null || support === "unsupported" || support === "denied")
    return null;

  return (
    <div className="mt-6 flex flex-wrap items-center gap-3 rounded-lg border border-gold/60 bg-gold/10 px-4 py-3 text-sm">
      <BellRing className="size-5 shrink-0 text-amber-700" aria-hidden />
      <p className="min-w-0 flex-1">
        {support === "ios-install" ? (
          <>
            Get club notifications on your iPhone: add Nordic Capitals to your Home Screen.{" "}
            {accountLink}
          </>
        ) : (
          "Get a notification for new tasks, birthday reminders and club news."
        )}
      </p>
      {support === "ready" && (
        <Button
          size="sm"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            try {
              await enablePush();
              toast.success("Notifications are on for this device.");
            } catch (e) {
              toast.error(e instanceof Error ? e.message : "Something went wrong.");
            } finally {
              setBusy(false);
              await refresh();
            }
          }}
        >
          <Bell aria-hidden /> Turn on
        </Button>
      )}
      <button
        type="button"
        aria-label="Hide"
        className="rounded p-1 text-muted-foreground hover:text-navy"
        onClick={() => {
          setHidden(true);
          try {
            localStorage.setItem(DISMISS_KEY, "1");
          } catch {
            // Hidden for this visit only.
          }
        }}
      >
        <X className="size-4" aria-hidden />
      </button>
    </div>
  );
}
