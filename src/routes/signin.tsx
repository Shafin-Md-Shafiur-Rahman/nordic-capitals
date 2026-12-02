import { createFileRoute, useHydrated, useNavigate } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { canUseDashboard, getAccount, isPlayer } from "@/lib/account";

const title = "Sign In — Nordic Capitals Cricket Club";
const description = "Sign in for Nordic Capitals Cricket Club administrators.";

export const Route = createFileRoute("/signin")({
  head: () => ({
    meta: [
      { title },
      { name: "description", content: description },
      { property: "og:title", content: title },
      { property: "og:description", content: description },
    ],
  }),
  component: SignInPage,
});

function signInErrorMessage(code: string | undefined) {
  switch (code) {
    case "invalid_credentials":
      return "The email or password is incorrect.";
    case "email_not_confirmed":
      return "Confirm your email address, then sign in again.";
    case "over_request_rate_limit":
      return "Too many attempts. Wait a few minutes, then try again.";
    default:
      return "Sign-in isn't available right now. Check your connection and try again.";
  }
}

function SignInPage() {
  const navigate = useNavigate();
  // Until React is ready, the browser would submit the form itself.
  const hydrated = useHydrated();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setPending(true);

    try {
      const { error: signInError } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (signInError) {
        setError(signInErrorMessage(signInError.code));
        return;
      }

      const account = await getAccount();
      if (account && isPlayer(account)) {
        setPassword("");
        await navigate({ to: "/portal" });
        return;
      }
      if (!account || !canUseDashboard(account)) {
        await supabase.auth.signOut({ scope: "local" });
        setError(
          account?.role && !account.isActive
            ? "This account has been switched off. Contact the club."
            : "This account doesn't have access yet.",
        );
        return;
      }

      setPassword("");
      await navigate({ to: "/admin" });
    } catch (cause) {
      console.error(cause);
      await supabase.auth.signOut({ scope: "local" });
      setError("Your account access couldn't be checked. Try again in a moment.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="mx-auto my-16 flex w-[calc(100%-2rem)] max-w-md flex-col rounded-2xl border border-border bg-card p-8 shadow-card sm:p-10">
      <h1 className="text-3xl text-navy">Sign in</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        For players and club administrators. New player? Register first and the club will send you a
        sign-in link.
      </p>

      <form method="post" className="mt-8 space-y-5" onSubmit={handleSubmit}>
        <div className="space-y-2">
          <Label htmlFor="email">Email</Label>
          <Input
            id="email"
            type="email"
            autoComplete="username"
            placeholder="name@example.com"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            className="h-11"
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="password">Password</Label>
          <Input
            id="password"
            type="password"
            autoComplete="current-password"
            placeholder="Your password"
            required
            value={password}
            onChange={(event) => setPassword(event.target.value)}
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

        <Button type="submit" disabled={!hydrated || pending} className="h-11 w-full font-semibold">
          {pending ? "Signing in…" : "Sign in"}
        </Button>
      </form>
    </div>
  );
}
