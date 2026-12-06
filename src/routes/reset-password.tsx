import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { KeyRound, TimerOff } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { canUseDashboard, getAccount, isPlayer } from "@/lib/account";

const MIN_PASSWORD_LENGTH = 12;

// The "Forgot password?" email links here. Supabase signs the person in from
// the link; they then choose a new password.
export const Route = createFileRoute("/reset-password")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Choose a new password — Nordic Capitals" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: ResetPasswordPage,
});

type State = { kind: "checking" } | { kind: "ready"; email: string } | { kind: "invalid" };

function ResetPasswordPage() {
  const [state, setState] = useState<State>({ kind: "checking" });

  useEffect(() => {
    // An expired or used link comes back with the error in the address.
    const hash = new URLSearchParams(window.location.hash.slice(1));
    const query = new URLSearchParams(window.location.search);
    if (hash.get("error") || query.get("error")) {
      setState({ kind: "invalid" });
      return;
    }

    let settled = false;
    const done = (email: string | undefined) => {
      settled = true;
      setState(email ? { kind: "ready", email } : { kind: "invalid" });
    };
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session?.user) done(session.user.email ?? "");
    });
    void supabase.auth.getSession().then(({ data: { session } }) => {
      if (session?.user) done(session.user.email ?? "");
      // Give the link's sign-in a moment to finish before giving up.
      else
        setTimeout(() => {
          if (!settled) done(undefined);
        }, 2500);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  return (
    <div className="mx-auto my-16 flex w-[calc(100%-2rem)] max-w-md flex-col rounded-2xl border border-border bg-card p-8 shadow-card sm:p-10">
      {state.kind === "checking" ? (
        <p role="status" className="text-muted-foreground">
          Checking your link…
        </p>
      ) : state.kind === "invalid" ? (
        <div>
          <div className="grid size-12 place-items-center rounded-full bg-amber-50 text-amber-700">
            <TimerOff className="size-6" aria-hidden />
          </div>
          <h1 className="mt-4 text-3xl text-navy">This link doesn't work any more</h1>
          <p className="mt-3 text-sm leading-6 text-muted-foreground">
            Reset links work once and expire after 24 hours. Ask for a new one on the sign-in page
            with “Forgot password?”.
          </p>
          <Button asChild className="mt-8 h-11 w-full font-semibold">
            <Link to="/signin">Go to sign in</Link>
          </Button>
        </div>
      ) : (
        <NewPasswordForm email={state.email} />
      )}
    </div>
  );
}

function NewPasswordForm({ email }: { email: string }) {
  const navigate = useNavigate();
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (password.length < MIN_PASSWORD_LENGTH)
      return setError(`Use at least ${MIN_PASSWORD_LENGTH} characters.`);
    if (password !== confirmation) return setError("The passwords don't match.");
    setError(null);
    setPending(true);
    const { error: updateError } = await supabase.auth.updateUser({ password });
    if (updateError) {
      setPending(false);
      setError(
        updateError.code === "same_password"
          ? "Choose a password that's different from your old one."
          : updateError.message,
      );
      return;
    }
    toast.success("Password changed. You're signed in.");
    const account = await getAccount().catch(() => null);
    if (account && isPlayer(account)) await navigate({ to: "/portal" });
    else if (account && canUseDashboard(account)) await navigate({ to: "/admin" });
    else await navigate({ to: "/signin" });
  }

  return (
    <div>
      <div className="grid size-12 place-items-center rounded-full bg-primary/10 text-primary">
        <KeyRound className="size-6" aria-hidden />
      </div>
      <h1 className="mt-4 text-3xl text-navy">Choose a new password</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        For <strong className="text-foreground">{email}</strong>
      </p>
      <form method="post" className="mt-8 space-y-5" onSubmit={handleSubmit}>
        <input type="hidden" autoComplete="username" value={email} readOnly />
        <div className="space-y-2">
          <Label htmlFor="new-password">New password</Label>
          <Input
            id="new-password"
            type="password"
            autoComplete="new-password"
            minLength={MIN_PASSWORD_LENGTH}
            required
            aria-describedby="password-help"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            className="h-11"
          />
          <p id="password-help" className="text-sm text-muted-foreground">
            Use at least {MIN_PASSWORD_LENGTH} characters.
          </p>
        </div>
        <div className="space-y-2">
          <Label htmlFor="confirm-password">Confirm new password</Label>
          <Input
            id="confirm-password"
            type="password"
            autoComplete="new-password"
            required
            value={confirmation}
            onChange={(event) => setConfirmation(event.target.value)}
            className="h-11"
          />
        </div>
        {error && (
          <p
            role="alert"
            className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm font-medium text-red-800"
          >
            {error}
          </p>
        )}
        <Button type="submit" disabled={pending} className="h-11 w-full font-semibold">
          {pending ? "Saving…" : "Save new password"}
        </Button>
      </form>
    </div>
  );
}
